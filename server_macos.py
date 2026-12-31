#!/usr/bin/env python3
"""
SysLens Local Telemetry Server for macOS (Zero-dependency Python 3 stdlib)
Run: python3 server_macos.py  (or double-click Start-macOS.command)
Provides live macOS stats, fast os.scandir treemap scanning, process monitoring,
safe Trash delete, /Applications inventory, Homebrew installer hooks, and clean shutdown.
"""
import http.server
import json
import mimetypes
import os
import platform
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
SESSION_TOKEN = secrets.token_hex(16)
SERVER_REF = {"httpd": None}

EXT_MAP = {
    "video": {".mp4", ".mkv", ".avi", ".mov", ".wmv", ".flv", ".webm", ".m4v"},
    "audio": {".mp3", ".wav", ".flac", ".aac", ".ogg", ".m4a", ".opus"},
    "image": {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".heic", ".raw", ".psd"},
    "archive": {".zip", ".rar", ".7z", ".tar", ".gz", ".xz", ".iso", ".img", ".dmg", ".pkg"},
    "app": {".app", ".dylib", ".so", ".bin", ".bundle", ".jar"},
    "system": {".log", ".tmp", ".cache", ".plist", ".kext", ".crash", ".ips"},
    "code": {".js", ".ts", ".py", ".swift", ".c", ".cpp", ".h", ".go", ".rs", ".html", ".css", ".json", ".md", ".sh"},
    "doc": {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".pages", ".numbers"},
}


def categorize(ext: str) -> str:
    ext = ext.lower()
    for k, s in EXT_MAP.items():
        if ext in s:
            return k
    return "other"


def run_cmd(args, timeout=4):
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        return r.stdout.strip()
    except Exception:
        return ""


def get_os_info():
    cpu = run_cmd(["sysctl", "-n", "machdep.cpu.brand_string"]) or platform.processor() or "Apple Silicon"
    cores = os.cpu_count() or 8
    mac_ver = platform.mac_ver()[0] or platform.release()
    has_brew = shutil.which("brew") is not None
    gpu_name = "Apple Integrated GPU"
    vram_bytes = 0
    if sys.platform == "darwin":
        sp = run_cmd(["system_profiler", "SPDisplaysDataType", "-json"], timeout=6)
        if sp:
            try:
                data = json.loads(sp)
                items = data.get("SPDisplaysDataType", [])
                if items:
                    gpu_name = items[0].get("sppci_model", gpu_name)
                    vram_str = items[0].get("spdisplays_vram", "")
                    m = re.search(r"(\d+)\s*(GB|MB)", vram_str)
                    if m:
                        vram_bytes = int(m.group(1)) * (1024**3 if m.group(2) == "GB" else 1024**2)
            except Exception:
                pass
    return {
        "platform": "macos" if sys.platform == "darwin" else "linux",
        "osName": f"macOS {mac_ver}" if sys.platform == "darwin" else platform.platform(),
        "build": platform.version()[:40],
        "arch": platform.machine(),
        "hostname": platform.node(),
        "user": os.environ.get("USER", "user"),
        "isAdmin": os.geteuid() == 0 if hasattr(os, "geteuid") else False,
        "cpuName": cpu,
        "cpuCores": cores,
        "cpuBaseMhz": 0,
        "gpus": [{"name": gpu_name, "driver": "Metal", "vramBytes": vram_bytes, "dedicatedMB": round(vram_bytes / (1024**2))}],
        "pagefiles": ["vm.swapfile* (Dynamic APFS Swap)"],
        "hasWinget": False,
        "hasBrew": has_brew,
        "uptimeSec": 0,
    }


def get_telemetry():
    total_phys = 0
    avail_phys = 0
    swap_total = 0
    swap_used = 0
    cpu_pct = 0.0
    if sys.platform == "darwin":
        mem_s = run_cmd(["sysctl", "-n", "hw.memsize"])
        total_phys = int(mem_s) if mem_s.isdigit() else 0
        vm = run_cmd(["vm_stat"])
        page_m = re.search(r"page size of (\d+) bytes", vm)
        psize = int(page_m.group(1)) if page_m else 16384
        def pages(label):
            m = re.search(rf"{label}:\s+(\d+)", vm)
            return int(m.group(1)) * psize if m else 0
        avail_phys = pages("Pages free") + pages("Pages inactive") + pages("Pages speculative")
        sw = run_cmd(["sysctl", "-n", "vm.swapusage"])
        mt = re.search(r"total = ([\d.]+)M", sw)
        mu = re.search(r"used = ([\d.]+)M", sw)
        if mt: swap_total = int(float(mt.group(1)) * 1024**2)
        if mu: swap_used = int(float(mu.group(1)) * 1024**2)
        top_out = run_cmd(["top", "-l", "1", "-n", "0"])
        cm = re.search(r"CPU usage:\s+([\d.]+)% user,\s+([\d.]+)% sys", top_out)
        if cm:
            cpu_pct = round(float(cm.group(1)) + float(cm.group(2)), 1)
    used_phys = max(0, total_phys - avail_phys)
    load_pct = round((used_phys / total_phys) * 100) if total_phys else 0
    du = shutil.disk_usage("/")
    drives = [{
        "id": "/",
        "label": "Macintosh HD",
        "fs": "APFS",
        "type": "Fixed",
        "totalBytes": du.total,
        "freeBytes": du.free,
        "usedBytes": du.used,
        "usedPct": round((du.used / du.total) * 100, 1) if du.total else 0,
    }]
    procs = get_processes()["processes"]
    return {
        "timestamp": int(time.time() * 1000),
        "uptimeSec": 0,
        "cpu": {"usagePct": cpu_pct, "cores": os.cpu_count() or 8},
        "memory": {
            "loadPct": load_pct,
            "totalBytes": total_phys,
            "usedBytes": used_phys,
            "availBytes": avail_phys,
            "commitTotalBytes": used_phys + swap_used,
            "commitLimitBytes": total_phys + swap_total,
            "commitPeakBytes": used_phys + swap_used,
            "virtualPagefileBytes": swap_total,
            "systemCacheBytes": 0,
            "kernelPagedBytes": 0,
            "kernelNonpagedBytes": 0,
        },
        "gpu": {"usagePct": None, "sharedAvailBytes": int(total_phys * 0.75)},
        "counts": {"processes": len(procs), "threads": 0, "handles": 0},
        "drives": drives,
        "network": {"iface": "en0", "type": "Wi-Fi", "linkMbps": 1000, "rxBps": 0, "txBps": 0, "rxTotalBytes": 0, "txTotalBytes": 0},
        "topPullers": [{"pid": p["pid"], "name": p["name"], "wsBytes": p["wsBytes"], "privateBytes": p["privateBytes"], "cpuSec": p["cpuSec"], "handles": 0, "threads": 0} for p in procs[:8]],
    }


def get_processes():
    out = run_cmd(["ps", "-axo", "pid,rss,vsz,time,comm"])
    procs = []
    for line in out.splitlines()[1:]:
        parts = line.strip().split(None, 4)
        if len(parts) < 5:
            continue
        pid, rss, vsz, _tm, comm = parts
        ws = int(rss) * 1024 if rss.isdigit() else 0
        virt = int(vsz) * 1024 if vsz.isdigit() else 0
        procs.append({
            "pid": int(pid), "name": os.path.basename(comm), "title": "", "desc": "", "path": comm,
            "wsBytes": ws, "privateBytes": ws, "virtualBytes": virt, "memPct": 0,
            "cpuSec": 0, "handles": 0, "threads": 0, "priority": "Normal",
            "responding": True, "startTime": "", "isSystem": int(pid) < 100,
        })
    procs.sort(key=lambda x: x["wsBytes"], reverse=True)
    return {"totalMemoryBytes": 0, "processes": procs[:120]}


def scan_dir(root_path: str, max_depth=4, max_children=36, max_files=40000):
    t0 = time.time()
    if not os.path.isdir(root_path):
        return {"error": "Directory not found"}
    top_files = []
    cats = {}
    stats = {"files": 0, "dirs": 0, "skipped": 0, "truncated": False}

    def walk(path, depth):
        stats["dirs"] += 1
        node = {"name": os.path.basename(path) or path, "path": path, "isDir": True, "size": 0, "fileCount": 0, "mtime": 0}
        children = [] if depth < max_depth else None
        try:
            with os.scandir(path) as it:
                for entry in it:
                    if stats["files"] >= max_files:
                        stats["truncated"] = True
                        break
                    try:
                        if entry.is_symlink():
                            continue
                        if entry.is_file(follow_symlinks=False):
                            st = entry.stat(follow_symlinks=False)
                            ext = os.path.splitext(entry.name)[1].lower()
                            cat = categorize(ext)
                            stats["files"] += 1
                            node["fileCount"] += 1
                            node["size"] += st.st_size
                            c = cats.setdefault(cat, {"bytes": 0, "count": 0})
                            c["bytes"] += st.st_size
                            c["count"] += 1
                            fn = {"name": entry.name, "path": entry.path, "size": st.st_size, "isDir": False, "fileCount": 1, "ext": ext, "category": cat, "mtime": int(st.st_mtime * 1000)}
                            if len(top_files) < 50 or st.st_size > top_files[-1]["size"]:
                                top_files.append(fn)
                                top_files.sort(key=lambda x: x["size"], reverse=True)
                                del top_files[50:]
                            if children is not None and st.st_size > 0:
                                children.append(fn)
                        elif entry.is_dir(follow_symlinks=False):
                            ch = walk(entry.path, depth + 1)
                            node["size"] += ch["size"]
                            node["fileCount"] += ch["fileCount"]
                            if children is not None and ch["size"] > 0:
                                children.append(ch)
                    except PermissionError:
                        stats["skipped"] += 1
                    except Exception:
                        stats["skipped"] += 1
        except Exception:
            stats["skipped"] += 1
        if children is not None:
            children.sort(key=lambda x: x["size"], reverse=True)
            if len(children) > max_children:
                rest = children[max_children:]
                children = children[:max_children]
                rsz = sum(r["size"] for r in rest)
                rfc = sum(r["fileCount"] for r in rest)
                children.append({"name": f"Other smaller items ({rfc} files)", "path": path, "size": rsz, "isDir": False, "fileCount": rfc, "ext": "", "category": "other", "mtime": 0})
            node["children"] = children
        return node

    tree = walk(root_path, 0)
    du = shutil.disk_usage(root_path)
    return {
        "rootPath": root_path,
        "scanMs": int((time.time() - t0) * 1000),
        "totalFiles": stats["files"],
        "totalDirs": stats["dirs"],
        "skipped": stats["skipped"],
        "truncated": stats["truncated"],
        "driveTotal": du.total,
        "driveFree": du.free,
        "categories": cats,
        "topFiles": top_files[:40],
        "tree": tree,
    }


def list_mac_apps():
    apps = []
    app_dir = Path("/Applications")
    if app_dir.exists():
        for item in sorted(app_dir.glob("*.app")):
            apps.append({
                "id": item.stem, "name": item.stem, "publisher": "macOS Application",
                "version": "", "installDate": "", "installLocation": str(item),
                "uninstallString": "", "sizeBytes": 0, "regPath": "", "scope": "/Applications",
            })
    return apps


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send_json(self, code, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _check_csrf(self):
        return self.headers.get("X-SysLens-Token") == SESSION_TOKEN

    def _read_body(self):
        ln = int(self.headers.get("Content-Length", "0"))
        if ln <= 0 or ln > 2_000_000:
            return {}
        try:
            return json.loads(self.rfile.read(ln).decode("utf-8"))
        except Exception:
            return {}

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(parsed.query)
        route = parsed.path
        if route == "/api/info":
            return self._send_json(200, get_os_info())
        if route == "/api/telemetry":
            return self._send_json(200, get_telemetry())
        if route == "/api/processes":
            return self._send_json(200, get_processes())
        if route == "/api/startup":
            return self._send_json(200, {"items": []})
        if route == "/api/tweaks":
            return self._send_json(200, {"isAdmin": False, "tweaks": [], "backups": []})
        if route == "/api/junk":
            return self._send_json(200, {"items": []})
        if route == "/api/apps":
            return self._send_json(200, {"apps": list_mac_apps()})
        if route == "/api/scan":
            p = q.get("path", [str(Path.home())])[0]
            depth = min(6, max(2, int(q.get("depth", ["4"])[0])))
            return self._send_json(200, scan_dir(p, max_depth=depth))

        rel = "index.html" if route in ("/", "") else route.lstrip("/")
        target = (PUBLIC_DIR / rel).resolve()
        if not str(target).startswith(str(PUBLIC_DIR.resolve())) or not target.is_file():
            target = PUBLIC_DIR / "index.html"
        mime = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        data = target.read_bytes()
        if target.name == "index.html":
            data = data.decode("utf-8").replace("__SYSLENS_TOKEN__", SESSION_TOKEN).encode("utf-8")
            mime = "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if not self._check_csrf():
            return self._send_json(403, {"error": "Invalid session token"})
        body = self._read_body()
        if self.path == "/api/shutdown":
            self._send_json(200, {"ok": True})
            threading.Thread(target=lambda: (time.sleep(0.2), SERVER_REF["httpd"].shutdown()), daemon=True).start()
            return
        if self.path == "/api/process/kill":
            pid = int(body.get("pid", -1))
            if pid <= 1:
                return self._send_json(400, {"ok": False, "error": "System PID protected"})
            try:
                os.kill(pid, 15)
                return self._send_json(200, {"ok": True, "pid": pid})
            except Exception as e:
                return self._send_json(400, {"ok": False, "error": str(e)})
        if self.path == "/api/delete":
            p = body.get("path", "")
            if not p or p in ("/", "/System", "/Applications", "/Users", "/Library"):
                return self._send_json(400, {"ok": False, "error": "Protected path"})
            try:
                if body.get("permanent"):
                    shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
                elif sys.platform == "darwin":
                    subprocess.run(["osascript", "-e", f'tell application "Finder" to delete POSIX file "{p}"'], check=True)
                return self._send_json(200, {"ok": True, "path": p})
            except Exception as e:
                return self._send_json(400, {"ok": False, "error": str(e)})
        return self._send_json(404, {"error": "Not found"})


if __name__ == "__main__":
    port = 47890
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    SERVER_REF["httpd"] = httpd
    url = f"http://127.0.0.1:{port}/"
    print(f"\n  SysLens macOS Server running at: {url}\n")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
