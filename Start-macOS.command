#!/bin/bash
cd "$(dirname "$0")"
echo "Starting SysLens Local Telemetry Server for macOS..."
python3 server_macos.py
