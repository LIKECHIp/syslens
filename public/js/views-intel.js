// SysLens Intelligence Views: System Compatibility & AI API Directory (OpenRouter-style Table)
import { clearEl, el } from './data.js';
import {
  AI_API_PROVIDERS,
  GAMES_CATALOG,
  LOCAL_AI_MODELS,
  SOFTWARE_COMPAT_CATALOG,
  buildUpgradeRecommendations,
  evaluateHardwareSpecs,
} from './intel.js';
import { svgIcon } from './views.js';

function head(title, sub, actions = []) {
  return el('div', { class: 'page-head' }, [
    el('div', {}, [
      el('h1', { class: 'page-title', text: title }),
      el('p', { class: 'page-sub', text: sub }),
    ]),
    actions.length ? el('div', { class: 'head-actions' }, actions) : null,
  ]);
}

const TIER_RANK = { free: 0, credit: 1, cheap: 2, retired: 3 };

/* ========================= SYSTEM COMPATIBILITY & UPGRADES ========================= */
export function renderCompatibility(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const hw = evaluateHardwareSpecs(state);
  const info = state.info || {};
  const tab = state.compatTab || 'games';

  root.appendChild(head(
    'System Compatibility',
    `Hardware profile${hw.hasOverride ? ' (manual override)' : ''}: ${info.cpuName || 'CPU'} · ${hw.ramGB.toFixed(1)} GB RAM · ${hw.dedVramGB > 0 ? Math.round(hw.dedVramGB * 1024) + ' MB VRAM' : 'Shared GPU'} · ${hw.bestDiskFreeGB.toFixed(0)} GB free · ${hw.arch || '64-bit'}`,
    [
      el('button', { class: 'btn btn-ghost', onClick: () => ctx.openSpecOverrideModal() }, [
        hw.hasOverride ? 'Edit Specs (Custom)' : 'Edit Exact Specs',
      ]),
      el('button', { class: 'btn btn-primary', onClick: () => ctx.navigate('ai-radar') }, [
        'AI API Directory',
        svgIcon('arrow-right', 13),
      ]),
    ]
  ));
  if (!state.live && info.ramCapped && !hw.hasOverride) {
    root.appendChild(el('div', { class: 'perm-note', style: { marginTop: '0', marginBottom: '12px' }, text: 'Browsers cap automatic RAM detection at 8 GB for privacy. If your PC has 16 GB, 32 GB, or a dedicated GPU, click "Edit Exact Specs" above for accurate game and local AI scores.' }));
  }

  root.appendChild(el('div', { class: 'grid-4' }, [
    el('div', { class: 'kpi-card' }, [
      el('div', { class: 'kpi-label', text: 'Memory' }),
      el('div', { class: 'kpi-value num', style: { color: hw.ramGB >= 16 ? 'var(--text-primary)' : 'var(--mono-3)' }, text: `${hw.ramGB.toFixed(1)} GB` }),
      el('div', { class: 'kpi-foot', text: `${hw.freeRamGB.toFixed(1)} GB available` }),
    ]),
    el('div', { class: 'kpi-card' }, [
      el('div', { class: 'kpi-label', text: 'Graphics' }),
      el('div', { class: 'kpi-value num', style: { color: hw.dedVramGB >= 4 ? 'var(--text-primary)' : 'var(--mono-3)' }, text: hw.dedVramGB > 0 ? `${Math.round(hw.dedVramGB * 1024)} MB` : 'Unified' }),
      el('div', { class: 'kpi-foot', text: `Shared pool ~${hw.sharedPoolGB.toFixed(1)} GB` }),
    ]),
    el('div', { class: 'kpi-card' }, [
      el('div', { class: 'kpi-label', text: 'Free Storage' }),
      el('div', { class: 'kpi-value num', style: { color: hw.bestDiskFreeGB >= 80 ? 'var(--text-primary)' : 'var(--mono-3)' }, text: `${hw.bestDiskFreeGB.toFixed(0)} GB` }),
      el('div', { class: 'kpi-foot', text: 'Largest free volume' }),
    ]),
    el('div', { class: 'kpi-card' }, [
      el('div', { class: 'kpi-label', text: 'Architecture' }),
      el('div', { class: 'kpi-value num', style: { color: 'var(--text-primary)', fontSize: '20px' }, text: hw.isArm ? 'ARM64' : (info.arch || 'x64') }),
      el('div', { class: 'kpi-foot', text: hw.isArm ? 'Verify anti-cheat support' : 'Native x64 support' }),
    ]),
  ]));

  const tabs = [
    { id: 'games', label: `Games (${GAMES_CATALOG.length})` },
    { id: 'ai', label: `Local AI (${LOCAL_AI_MODELS.length})` },
    { id: 'software', label: `Software (${SOFTWARE_COMPAT_CATALOG.length})` },
    { id: 'upgrade', label: 'Upgrade Plan' },
  ];
  root.appendChild(el('div', { class: 'pill-bar' }, tabs.map((t) =>
    el('button', { class: `pill${tab === t.id ? ' active' : ''}`, text: t.label, onClick: () => { state.compatTab = t.id; ctx.render(); } })
  )));

  if (tab === 'games') {
    const cards = GAMES_CATALOG.map((g) => {
      let cls = 'compat-ok', badge = 'badge-safe', verdict = 'Playable';
      const reasons = [];
      if (hw.isArm && g.x86Only) {
        cls = 'compat-no'; badge = 'badge-advanced'; verdict = 'Anti-Cheat Block';
        reasons.push('Kernel anti-cheat requires x64 Windows.');
      } else {
        if (hw.ramGB < g.ramGB * 0.85) { cls = 'compat-no'; badge = 'badge-advanced'; verdict = 'Low RAM'; reasons.push(`Needs ${g.ramGB} GB RAM (${hw.ramGB.toFixed(1)} GB detected).`); }
        else if (hw.ramGB < g.ramGB) { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Low Settings'; reasons.push(`Prefers ${g.ramGB} GB RAM.`); }
        if (hw.effectiveVramGB < g.vramGB * 0.65) { cls = 'compat-no'; badge = 'badge-advanced'; verdict = 'Heavy GPU'; reasons.push(`Needs ~${g.vramGB} GB VRAM.`); }
        else if (hw.effectiveVramGB < g.vramGB) { if (cls !== 'compat-no') { cls = 'compat-mid'; badge = 'badge-caution'; verdict = '720p-1080p Low'; } reasons.push(`Prefers ${g.vramGB} GB VRAM.`); }
        if (hw.bestDiskFreeGB < g.diskGB) { if (cls === 'compat-ok') { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Low Disk'; } reasons.push(`Needs ${g.diskGB} GB free.`); }
      }
      return el('article', { class: `compat-card ${cls}` }, [
        el('div', { class: 'spread' }, [
          el('strong', { text: g.name }),
          el('span', { class: `badge ${badge}`, text: verdict }),
        ]),
        el('div', { class: 'text-sm muted num', text: `${g.genre} · ${g.ramGB} GB RAM · ${g.vramGB} GB VRAM · ${g.diskGB} GB` }),
        el('div', { class: 'text-sm', style: { color: 'var(--text-secondary)' }, text: reasons.length ? reasons.join(' ') : g.note }),
      ]);
    });
    root.appendChild(el('div', { class: 'compat-grid' }, cards));
  } else if (tab === 'ai') {
    const cards = LOCAL_AI_MODELS.map((m) => {
      const availForModel = hw.ramGB * 0.68;
      let cls = 'compat-ok', badge = 'badge-safe', verdict = 'Local Ready';
      if (m.memGB > hw.ramGB * 0.85) { cls = 'compat-no'; badge = 'badge-advanced'; verdict = 'Use Cloud API'; }
      else if (m.memGB > availForModel) { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Tight Memory'; }
      return el('article', { class: `compat-card ${cls}` }, [
        el('div', { class: 'spread' }, [
          el('strong', { text: m.name }),
          el('span', { class: `badge ${badge}`, text: verdict }),
        ]),
        el('div', { class: 'text-sm muted num', text: `${m.kind} · ~${m.memGB} GB memory · ${m.diskGB} GB download` }),
        el('div', { class: 'row', style: { marginTop: '4px', justifyContent: 'space-between' } }, [
          el('code', { class: 'text-sm muted', text: m.cmd }),
          cls === 'compat-no'
            ? el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.navigate('ai-radar') }, ['Cloud API'])
            : el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(m.cmd, `Copied: ${m.cmd}`) }, [svgIcon('copy', 12), 'Copy']),
        ]),
      ]);
    });
    root.appendChild(el('div', { class: 'compat-grid' }, cards));
  } else if (tab === 'software') {
    const cards = SOFTWARE_COMPAT_CATALOG.map((s) => {
      let cls = 'compat-ok', badge = 'badge-safe', verdict = 'Supported';
      const notes = [];
      if (hw.ramGB < s.ramGB * 0.75) { cls = 'compat-no'; badge = 'badge-advanced'; verdict = 'Underpowered'; notes.push(`Needs ${s.ramGB} GB RAM.`); }
      else if (hw.ramGB < s.ramGB) { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Tight RAM'; notes.push(`Prefers ${s.ramGB} GB RAM.`); }
      if (hw.isArm && !s.armNative) { if (cls === 'compat-ok') { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Emulated'; } notes.push('Runs under x64 emulation; verify plugins.'); }
      if (hw.bestDiskFreeGB < s.diskGB) { cls = 'compat-mid'; badge = 'badge-caution'; verdict = 'Low Disk'; notes.push(`Needs ${s.diskGB} GB free.`); }
      return el('article', { class: `compat-card ${cls}` }, [
        el('div', { class: 'spread' }, [
          el('strong', { text: s.name }),
          el('span', { class: `badge ${badge}`, text: verdict }),
        ]),
        el('div', { class: 'text-sm muted num', text: `${s.cat} · ${s.ramGB} GB RAM · ${s.vramGB} GB VRAM · ${s.diskGB} GB` }),
        el('div', { class: 'text-sm', style: { color: 'var(--text-secondary)' }, text: notes.length ? notes.join(' ') : 'Meets recommended hardware requirements.' }),
      ]);
    });
    root.appendChild(el('div', { class: 'compat-grid' }, cards));
  } else {
    const recs = buildUpgradeRecommendations(state);
    root.appendChild(el('section', { class: 'card stack' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Upgrade Recommendations' }),
        el('span', { class: 'badge badge-neutral', text: 'Based on detected specs' }),
      ]),
      el('div', { class: 'finding-list' }, recs.map((r) => {
        const col = r.priority === 'HIGH' ? 'var(--mono-1)' : r.priority === 'MED' ? 'var(--mono-2)' : r.priority === 'GOOD' ? 'var(--mono-3)' : 'var(--mono-4)';
        const bCls = r.priority === 'HIGH' ? 'badge-advanced' : r.priority === 'MED' ? 'badge-caution' : r.priority === 'GOOD' ? 'badge-safe' : 'badge-info';
        return el('div', { class: 'finding', style: { flexDirection: 'column', gap: '6px' } }, [
          el('div', { class: 'spread' }, [
            el('div', { class: 'row' }, [
              el('span', { class: 'finding-dot', style: { marginTop: '0', background: col } }),
              el('strong', { text: r.area }),
            ]),
            el('span', { class: `badge ${bCls}`, text: r.priority }),
          ]),
          el('div', { class: 'text-sm mono muted', text: `Current: ${r.current}  /  Target: ${r.target}` }),
          el('div', { class: 'finding-body', text: r.impact }),
        ]);
      })),
    ]));
  }
}

/* ========================= AI API DIRECTORY (OPENROUTER TABLE) ========================= */
export function renderAiRadar(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const filter = state.aiFilter || 'All';
  const cats = ['All', 'Free Tier', 'Free Credit', 'Ultra-Cheap', 'ASR / Speech', 'Coding', 'Reasoning', 'Vision'];

  root.appendChild(head(
    'AI API Directory',
    'Free developer tiers, promotional credits, and low-cost LLM and speech endpoints. Click any row to inspect its base URL and environment variable.',
    [
      el('a', { class: 'btn', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, ['Gemini Key', svgIcon('external', 12)]),
      el('a', { class: 'btn btn-primary', href: 'https://openrouter.ai/models?max_price=0', target: '_blank', rel: 'noopener noreferrer' }, ['Free Models', svgIcon('external', 12)]),
    ]
  ));

  const searchInput = el('input', {
    class: 'input input-search',
    type: 'search',
    placeholder: 'Search provider, model, or env var…',
    value: state.aiSearch || '',
    'aria-label': 'Search AI API providers',
  });

  const tbody = el('tbody');
  const countEl = el('span', { class: 'card-meta num' });

  const sortHeader = (key, label, right = false) => {
    const active = state.aiSort === key;
    return el('th', {
      class: `sortable${right ? ' right' : ''}`,
      onClick: () => {
        if (state.aiSort === key) state.aiSortDir *= -1;
        else { state.aiSort = key; state.aiSortDir = 1; }
        drawRows();
      },
    }, [
      el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: right ? 'flex-end' : 'flex-start' } }, [
        label,
        active ? svgIcon(state.aiSortDir > 0 ? 'chevron-up' : 'chevron-down', 11) : null,
      ]),
    ]);
  };

  const drawRows = () => {
    clearEl(tbody);
    const q = (state.aiSearch || '').trim().toLowerCase();
    const list = AI_API_PROVIDERS
      .filter((p) => {
        if (filter === 'Free Tier' && p.tierType !== 'free') return false;
        if (filter === 'Free Credit' && p.tierType !== 'credit') return false;
        if (filter === 'Ultra-Cheap' && p.tierType !== 'cheap') return false;
        if (!['All', 'Free Tier', 'Free Credit', 'Ultra-Cheap'].includes(filter) && !p.categories.includes(filter)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.bestModels || '').toLowerCase().includes(q) ||
          (p.pricing || '').toLowerCase().includes(q) ||
          (p.envVar || '').toLowerCase().includes(q) ||
          p.categories.some((c) => c.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const k = state.aiSort || 'tier';
        const dir = state.aiSortDir || 1;
        if (k === 'tier') {
          const d = (TIER_RANK[a.tierType] ?? 9) - (TIER_RANK[b.tierType] ?? 9);
          return d !== 0 ? d * dir : a.name.localeCompare(b.name);
        }
        if (k === 'name') return a.name.localeCompare(b.name) * dir;
        if (k === 'modalities') return (b.categories.length - a.categories.length) * dir;
        if (k === 'pricing') return (a.pricing || '').localeCompare(b.pricing || '') * dir;
        return 0;
      });

    countEl.textContent = `${list.length} of ${AI_API_PROVIDERS.length} providers`;

    if (!list.length) {
      tbody.appendChild(el('tr', {}, el('td', { colspan: '6', class: 'empty-state', text: 'No providers match the current filter.' })));
      return;
    }

    for (const p of list) {
      const bCls = p.tierType === 'free' ? 'badge-safe' : p.tierType === 'credit' ? 'badge-info' : p.tierType === 'retired' ? 'badge-advanced' : 'badge-neutral';
      const expanded = state.aiExpandedId === p.id;
      const mainRow = el('tr', {
        style: { cursor: 'pointer', background: expanded ? 'var(--bg-hover)' : '' },
        onClick: (e) => {
          if (e.target.closest('a, button')) return;
          state.aiExpandedId = expanded ? null : p.id;
          drawRows();
        },
      }, [
        el('td', {}, [
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '7px' } }, [
            svgIcon(expanded ? 'chevron-down' : 'chevron-right', 12),
            el('div', {}, [
              el('div', { class: 'cell-primary', text: p.name }),
              el('div', { class: 'cell-sub', text: p.cardRequired }),
            ]),
          ]),
        ]),
        el('td', {}, el('span', { class: `badge ${bCls}`, text: p.tier })),
        el('td', {}, el('div', { class: 'row', style: { gap: '4px' } }, p.categories.slice(0, 3).map((c) =>
          el('span', { class: 'badge badge-neutral', text: c })
        ))),
        el('td', { class: 'text-sm', style: { maxWidth: '220px', color: 'var(--text-secondary)' }, text: p.bestModels }),
        el('td', { class: 'text-sm mono', style: { maxWidth: '260px' } }, [
          el('div', { style: { color: 'var(--text-primary)' }, text: p.pricing }),
          el('div', { class: 'cell-sub', style: { fontFamily: 'var(--font-sans)' }, text: p.quota }),
        ]),
        el('td', { class: 'right' }, el('div', { class: 'row', style: { justifyContent: 'flex-end', gap: '4px', flexWrap: 'nowrap' } }, [
          el('a', { class: 'btn btn-sm btn-ghost', href: p.url, target: '_blank', rel: 'noopener noreferrer', title: `Open ${p.name}` }, ['Site', svgIcon('external', 11)]),
          el('a', { class: 'btn btn-sm btn-ghost', href: p.pricingUrl, target: '_blank', rel: 'noopener noreferrer', title: 'View pricing' }, ['Pricing']),
          p.endpoint && p.endpoint !== '—'
            ? el('button', { class: 'btn btn-sm btn-ghost', title: 'Copy base URL', onClick: () => ctx.copyText(p.endpoint, `Copied ${p.name} endpoint`) }, [svgIcon('copy', 12)])
            : null,
        ])),
      ]);
      tbody.appendChild(mainRow);

      if (expanded) {
        tbody.appendChild(el('tr', { style: { background: 'var(--bg-input)' } }, [
          el('td', { colspan: '6', style: { padding: '12px 16px 14px 34px' } }, [
            el('div', { class: 'stack', style: { gap: '8px' } }, [
              el('div', { class: 'text-sm', style: { color: 'var(--text-secondary)' }, text: p.note }),
              p.endpoint && p.endpoint !== '—'
                ? el('div', { class: 'row', style: { gap: '10px' } }, [
                  el('span', { class: 'badge badge-neutral mono', text: p.envVar }),
                  el('code', { class: 'text-sm muted', text: p.endpoint }),
                  el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(p.endpoint, `Copied ${p.name} endpoint`) }, [svgIcon('copy', 11), 'Copy URL']),
                  el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText(p.envVar, `Copied ${p.envVar}`) }, ['Copy Env']),
                ])
                : null,
            ]),
          ]),
        ]));
      }
    }
  };

  searchInput.addEventListener('input', () => {
    state.aiSearch = searchInput.value;
    drawRows();
  });

  root.appendChild(el('div', { class: 'spread', style: { flexWrap: 'wrap', gap: '10px' } }, [
    el('div', { class: 'pill-bar' }, cats.map((c) =>
      el('button', { class: `pill${filter === c ? ' active' : ''}`, text: c, onClick: () => { state.aiFilter = c; ctx.render(); } })
    )),
    searchInput,
  ]));

  drawRows();

  root.appendChild(el('section', { class: 'card', style: { padding: '0', overflow: 'hidden' } }, [
    el('div', { class: 'card-head', style: { padding: '14px 18px', marginBottom: '0', borderBottom: '1px solid var(--border-subtle)' } }, [
      el('h2', { class: 'card-title', text: 'Provider Comparison' }),
      countEl,
    ]),
    el('div', { class: 'table-wrap' }, el('table', { class: 'data-table' }, [
      el('thead', {}, el('tr', {}, [
        sortHeader('name', 'Provider'),
        sortHeader('tier', 'Tier'),
        sortHeader('modalities', 'Modalities'),
        el('th', { text: 'Models' }),
        sortHeader('pricing', 'Pricing & Quota'),
        el('th', { class: 'right', text: 'Actions' }),
      ])),
      tbody,
    ])),
  ]));

  root.appendChild(el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Quotas and token rates change frequently. Verify current limits on each provider pricing page before production use.' }));
}
