// SysLens Local Encrypted Account Vault (PBKDF2-SHA256 via Web Crypto, zero plaintext passwords)
// Accounts stay strictly on this device. Plug in Supabase/Firebase Auth later for cloud multi-device login.
import { CREATOR_CONFIG, el } from './data.js';

const USERS_KEY = 'syslens-users-v1';
const SESSION_KEY = 'syslens-session-v1';

function bufToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBuf(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBuf(saltHex), iterations: 100000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return bufToHex(bits);
}

function loadUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); } catch { return []; }
}

function saveUsers(list) {
  localStorage.setItem(USERS_KEY, JSON.stringify(list));
}

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function isOwnerBuild() {
  return Boolean(window.__SYSLENS_OWNER__);
}

export function getPlanLabel(user = getCurrentUser()) {
  if (isOwnerBuild()) return 'Owner Edition · Opal';
  if (user?.tier === 'pro') return 'Pro ($19 Lifetime)';
  return 'Community Free';
}

export function openAuthModal(ctx, initialMode = 'signin') {
  let mode = getCurrentUser() ? 'profile' : initialMode;
  const dlg = document.getElementById('detail-dialog');

  const draw = () => {
    const user = getCurrentUser();
    const wrap = el('div', { class: 'stack' });

    if (user && mode === 'profile') {
      wrap.appendChild(el('div', { class: 'perm-row' }, [
        el('div', { class: 'perm-meta' }, [
          el('div', { class: 'perm-title', text: user.name || 'SysLens User' }),
          el('div', { class: 'perm-desc mono', text: user.email }),
        ]),
        el('span', { class: 'badge badge-safe', text: getPlanLabel(user) }),
      ]));
      wrap.appendChild(el('div', { class: 'perm-note' }, [
        el('strong', { style: { color: 'var(--text-primary)' }, text: 'Local encrypted vault: ' }),
        'Your credentials are salted & hashed with PBKDF2-SHA256 (100,000 iterations) on this device only. No password ever leaves your computer.',
      ]));
      if (!isOwnerBuild()) {
        wrap.appendChild(el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
          el('div', {}, [
            el('strong', { text: 'SysLens Pro — $19 One-Time' }),
            el('div', { class: 'text-sm muted', text: 'Signed .EXE, automated restore points & multi-PC sync.' }),
          ]),
          el('button', { type: 'button', class: 'btn btn-sm btn-primary', onClick: () => { dlg.close(); ctx.navigate('plans'); } }, ['View Plans']),
        ]));
      }
      ctx.showDetailModal('Account & License', [wrap], [
        el('button', {
          type: 'button',
          class: 'btn btn-sm btn-danger',
          onClick: () => {
            localStorage.removeItem(SESSION_KEY);
            ctx.state.user = null;
            dlg.close();
            ctx.toast('Signed out cleanly.', 'info');
            ctx.updateAccountUi?.();
            ctx.render();
          },
        }, ['Sign Out']),
        el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => dlg.close() }, ['Close']),
      ]);
      return;
    }

    const tabs = el('div', { class: 'pill-bar' }, [
      el('button', { type: 'button', class: `pill${mode === 'signin' ? ' active' : ''}`, text: 'Sign In', onClick: () => { mode = 'signin'; draw(); } }),
      el('button', { type: 'button', class: `pill${mode === 'signup' ? ' active' : ''}`, text: 'Create Account', onClick: () => { mode = 'signup'; draw(); } }),
    ]);
    const nameInp = el('input', { class: 'input', type: 'text', placeholder: 'Display name (e.g. Alex)', style: { width: '100%' } });
    const emailInp = el('input', { class: 'input', type: 'email', placeholder: 'you@example.com', style: { width: '100%' }, autocomplete: 'email' });
    const passInp = el('input', { class: 'input', type: 'password', placeholder: 'Password (min 6 chars)', style: { width: '100%' }, autocomplete: mode === 'signup' ? 'new-password' : 'current-password' });
    const msgEl = el('div', { class: 'text-sm muted', style: { minHeight: '16px' } });

    const submit = async () => {
      const email = emailInp.value.trim().toLowerCase();
      const pass = passInp.value;
      if (!email || !email.includes('@')) { msgEl.textContent = 'Enter a valid email address.'; return; }
      if (pass.length < 6) { msgEl.textContent = 'Password must be at least 6 characters.'; return; }
      const users = loadUsers();
      try {
        if (mode === 'signup') {
          if (users.some((u) => u.email === email)) { msgEl.textContent = 'Account already exists — switch to Sign In.'; return; }
          const salt = bufToHex(crypto.getRandomValues(new Uint8Array(16)));
          const hash = await hashPassword(pass, salt);
          const rec = {
            id: crypto.randomUUID(),
            name: nameInp.value.trim() || email.split('@')[0],
            email,
            salt,
            hash,
            tier: isOwnerBuild() ? 'owner' : 'free',
            createdAt: new Date().toISOString(),
          };
          users.push(rec);
          saveUsers(users);
          const sess = { id: rec.id, name: rec.name, email: rec.email, tier: rec.tier };
          localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
          ctx.state.user = sess;
          dlg.close();
          ctx.toast(`Welcome to SysLens, ${sess.name}.`, 'ok');
          ctx.updateAccountUi?.();
          ctx.render();
        } else {
          const rec = users.find((u) => u.email === email);
          if (!rec) { msgEl.textContent = 'No account found with that email on this device.'; return; }
          const hash = await hashPassword(pass, rec.salt);
          if (hash !== rec.hash) { msgEl.textContent = 'Incorrect password.'; return; }
          const sess = { id: rec.id, name: rec.name, email: rec.email, tier: isOwnerBuild() ? 'owner' : rec.tier };
          localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
          ctx.state.user = sess;
          dlg.close();
          ctx.toast(`Signed in as ${sess.name}.`, 'ok');
          ctx.updateAccountUi?.();
          ctx.render();
        }
      } catch (e) {
        msgEl.textContent = `Security error: ${e.message}`;
      }
    };

    wrap.appendChild(tabs);
    wrap.appendChild(el('form', {
      class: 'stack',
      style: { gap: '8px' },
      onSubmit: (e) => { e.preventDefault(); submit(); },
    }, [
      mode === 'signup' ? el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Display Name' }), nameInp]) : null,
      el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Email' }), emailInp]),
      el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Password' }), passInp]),
      msgEl,
      el('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '4px' } }, [
        el('button', { type: 'submit', class: 'btn btn-sm btn-primary' }, [mode === 'signup' ? 'Create Local Account' : 'Sign In']),
      ]),
    ]));
    wrap.appendChild(el('div', { class: 'perm-note' }, [
      el('strong', { style: { color: 'var(--text-primary)' }, text: 'Privacy first: ' }),
      `Accounts are stored encrypted on this device via Web Crypto PBKDF2-SHA256 (100k rounds). Owner: ${CREATOR_CONFIG.creatorName}.`,
    ]));

    ctx.showDetailModal(mode === 'signup' ? 'Create SysLens Account' : 'Sign In to SysLens', [wrap], [
      el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => dlg.close() }, ['Close']),
    ]);
  };

  draw();
}
