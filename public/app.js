'use strict';
/* سامانه جامع آمار بهداشت حرفه‌ای — رابط کاربری (بدون وابستگی خارجی، سازگار با CSP سخت‌گیرانه) */
const S = { cat: null, me: null, csrf: null, per: null, periods: [], tab: null, ctrlTab: null, units: [], inbox: {}, viewUnit: null, online: navigator.onLine };
try { const t = localStorage.getItem('amar.theme'); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; } catch (e) { }
const isMgrRole = (r) => r === 'responsible_ohs' || r === 'manager_ohs';
const $app = document.getElementById('app');
const FA = '۰۱۲۳۴۵۶۷۸۹', fa = (n) => String(n ?? '').replace(/\d/g, d => FA[d]);
const en = (s) => String(s ?? '').replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632);
const fmt = (n) => n === null || n === undefined || n === '' ? '' : fa(Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const when = (ts) => ts ? new Date(+ts).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' }) : '';

function h(tag, a, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
const svg = (tag, a, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(a || {})) el.setAttribute(k, v); for (const k of kids.flat()) if (k) el.append(k.nodeType ? k : document.createTextNode(k)); return el; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
let toastT; function toast(m, duration = 3200) { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), duration); }

async function api(method, path, body) {
  let r;
  try { r = await fetch(path, { method, credentials: 'same-origin', headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(S.csrf ? { 'x-csrf': S.csrf } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch (e) { return { s: 0, j: { error: 'اتصال به اینترنت برقرار نیست.' }, offline: true }; }
  let j = {}; try { j = await r.json(); } catch (e) { }
  if (r.status === 401 && S.me) { S.me = null; S.csrf = null; renderLogin('نشست شما پایان یافت؛ دوباره وارد شوید.'); }
  return { s: r.status, j };
}
async function download(path, fallback) {
  let r; try { r = await fetch(path, { credentials: 'same-origin' }); } catch (e) { return toast('اتصال برقرار نیست.'); }
  if (!r.ok) { let m = 'خطا در دریافت فایل'; try { m = (await r.json()).error || m; } catch (e) { } return toast(m); }
  const cd = r.headers.get('Content-Disposition') || '', m = cd.match(/filename\*=UTF-8''([^;]+)/), name = m ? decodeURIComponent(m[1]) : fallback;
  const url = URL.createObjectURL(await r.blob()); const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
// خروجی PDF از طریق چاپ مرورگر: متن فارسی و جداول همانند صفحه حفظ میشود.
function savePdf(title, subtitle) {
  const head = h('div', { class: 'report-print-head' },
    h('h1', {}, 'سامانه جامع آمار بهداشت حرفه‌ای'),
    h('h2', {}, title),
    h('p', {}, [subtitle, `تاریخ تهیه: ${new Date().toLocaleDateString('fa-IR')}`].filter(Boolean).join(' — ')));
  document.body.prepend(head);
  const done = () => { head.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
}
function pdfBtn(title, subtitle) {
  return h('button', { class: 'b sec sm', title: 'در پنجره چاپ، مقصد را «ذخیره به عنوان PDF» انتخاب کنید.', on: { click: () => savePdf(title, subtitle) } }, 'خروجی PDF');
}
const b64 = (file) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(file); });
const msg = (cls, t) => h('div', { class: 'msg ' + cls, role: cls === 'err' ? 'alert' : 'status' }, t);
const field = (label, input) => h('label', { class: 'f' }, h('span', {}, label), input);

// ---------- صف آفلاین (به شناسه‌ی کاربر وابسته است و پس از خروج پاک نمی‌شود)
const qKey = () => 'amar.q.' + (S.me ? S.me.id : 0);
const qGet = () => { try { return JSON.parse(localStorage.getItem(qKey()) || '[]'); } catch (e) { return []; } };
const qSet = (a) => { try { localStorage.setItem(qKey(), JSON.stringify(a)); } catch (e) { } };
function qAdd(it) { const a = qGet().filter(x => !(x.period === it.period && x.ind === it.ind)); a.push(it); qSet(a); updNet(); }
function qRemove(period, ind, unit) { qSet(qGet().filter(x => !(x.period === period && x.ind === ind && (x.unit || S.me.unit_id) === unit))); updNet(); }
async function qFlush() {
  const a = qGet(); if (!a.length || !S.me) return;
  const r = await api('POST', '/api/entries/batch', { items: a.slice(0, 500) });
  if (r.s !== 200) return;
  const bad = a.slice(0, 500).map((x, i) => r.j.results[i] ? { x, e: r.j.results[i] } : null).filter(Boolean);
  qSet(a.slice(500)); updNet();
  toast(bad.length ? `${fa(bad.length)} مورد آفلاین ثبت نشد: ${bad[0].e}` : 'داده‌های ذخیره‌شده‌ی آفلاین ارسال شد ✓');
}
function updNet() { const e = document.getElementById('net'); if (!e) return; const n = qGet().length; e.className = 'net' + (S.online ? '' : ' off'); e.textContent = S.online ? (n ? `${fa(n)} در صف` : 'آنلاین') : `آفلاین${n ? ' — ' + fa(n) + ' در صف' : ''}`; }
window.addEventListener('online', () => { S.online = true; updNet(); qFlush(); });
window.addEventListener('offline', () => { S.online = false; updNet(); });

// ---------- کاتالوگ
let IND = {}, BLOCKS = [], SUBOF = {};
function prepCatalog() {
  IND = Object.fromEntries(S.cat.indicators.map(i => [i.id, i])); BLOCKS = []; SUBOF = {};
  let b = null, sub = null;
  for (const it of S.cat.layout) {
    if (it.t === 'sec') { b = { blk: it.blk, title: it.title, subs: [] }; BLOCKS.push(b); sub = null; }
    else if (it.t === 'sub') { sub = { key: it.key, title: it.title, inds: [] }; b.subs.push(sub); }
    else { if (!sub) { sub = { key: b.blk + '|', title: 'عمومی', inds: [] }; b.subs.push(sub); } sub.inds.push(it.id); SUBOF[it.id] = sub.key; }
  }
  if (S.cat.tables && S.cat.tables.length) {
    S.cat.tables.forEach((t, i) => BLOCKS.push({
      blk: 'TX-' + t.key, title: `بخش ۸.${i + 1} — ${t.title}`, tables: true, tableKey: t.key,
      subs: [{ key: 'TX|' + t.key, title: t.title, inds: [] }]
    }));
  }
}
function warnings(V) {
  const v = (id) => Number(V[id]) || 0, out = [];
  for (const r of S.cat.rules) { const s = r.b.reduce((x, id) => x + v(id), 0); if (v(r.a) > s) out.push({ a: r.a, got: v(r.a), max: s, b: r.b }); }
  return out;
}
const warnText = (w) => `«${IND[w.a].title}» (${fmt(w.got)}) از جمع «${w.b.map(i => IND[i].title).join(' + ')}» (${fmt(w.max)}) بیشتر است.`;

// ---------- شروع
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js?v=37', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
  const c = await api('GET', '/api/catalog'); if (c.s !== 200) { $app.textContent = 'خطا در بارگذاری. صفحه را تازه کنید.'; return; }
  S.cat = c.j; prepCatalog();
  const m = await api('GET', '/api/me');
  if (m.s === 200) { S.me = m.j.user; S.csrf = m.j.csrf; await enter(); } else renderLogin();
}
async function enter() {
  const [p, u] = await Promise.all([api('GET', '/api/periods'), api('GET', '/api/units')]);
  S.periods = p.j || []; S.units = u.j || [];
  if (!S.per || !S.periods.some(x => x.id === S.per)) {
    const open = S.periods.filter(x => x.status === 'open');
    const preferred = open.find(x => /شش\s*ماهه|شش‌ماهه|نیمه/.test(x.label || '')) || open[0] || S.periods[0];
    S.per = preferred ? preferred.id : null;
  }
  if (!S.viewUnit || !S.units.some(u => u.id === S.viewUnit)) S.viewUnit = S.me ? S.me.unit_id : null;
  await qFlush(); renderShell();
}

// ---------- ورود و ثبت‌نام
function renderLogin(note) {
  clear($app); let mode = 'login';
  const box = h('div', { class: 'card' }), wrap = h('div', { class: 'login' }, h('h1', {}, 'سامانه جامع آمار بهداشت حرفه‌ای'), h('p', { class: 'mut' }, 'ویژه کارشناسان بهداشت حرفه‌ای. ورود با کد ملی ثبتشده و کد یکبارمصرف یا رمز عبور؛ کد احراز هویت در صورت فعال بودن لازم است.'), note ? msg('warn', note) : null, box);
  $app.append(wrap);
  const draw = () => {
    clear(box);
    box.append(h('div', { class: 'row' }, h('button', { class: 'b' + (mode === 'login' ? '' : ' sec'), on: { click: () => { mode = 'login'; draw(); } } }, 'ورود'), h('button', { class: 'b' + (mode === 'reg' ? '' : ' sec'), on: { click: () => { mode = 'reg'; draw(); } } }, 'ثبت‌نام (دعوت‌شده)')));
    if (mode === 'login') loginForm(box); else regForm(box);
  };
  draw();
}
// ورود با دو روش: کد یکبارمصرف یا رمز عبور. کد ملی از تنظیمات سرور پیشپر میشود.
function loginForm(box) {
  let method = 'otp';
  const cfg = S.cat.auth || {};
  const nid = h('input', { class: 'ltr', inputMode: 'numeric', autocomplete: 'username', maxLength: 10, value: cfg.root_nid || '' });
  const code = h('input', { class: 'ltr', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6 });
  const pw = h('input', { type: 'password', class: 'ltr', autocomplete: 'current-password' });
  const out = h('div');
  const otpBtn = h('button', { class: 'b sm', type: 'button' }, 'ورود با کد یکبارمصرف');
  const pwBtn = h('button', { class: 'b sec sm', type: 'button' }, 'ورود با رمز عبور');
  const sendBtn = h('button', { class: 'b sec', type: 'button' }, 'ارسال کد');
  const loginBtn = h('button', { class: 'b', type: 'submit' }, 'ورود');
  const codeField = field('کد ۶ رقمی', code);
  const pwField = field('رمز عبور', pw);
  const totpNeeded = !!cfg.root_totp;

  const draw = () => {
    clear(out);
    otpBtn.className = 'b sm' + (method === 'otp' ? '' : ' sec');
    pwBtn.className = 'b sm' + (method === 'pw' ? '' : ' sec');
    sendBtn.hidden = method !== 'otp';
    codeField.hidden = method === 'pw' && !totpNeeded;
    pwField.hidden = method !== 'pw';
    loginBtn.textContent = method === 'otp' ? 'ورود' : 'ورود با رمز عبور';
  };
  otpBtn.addEventListener('click', () => { method = 'otp'; draw(); });
  pwBtn.addEventListener('click', () => { method = 'pw'; draw(); });
  sendBtn.addEventListener('click', async () => { clear(out); sendBtn.disabled = true;
    const r = await api('POST', '/api/otp/send', { nid: en(nid.value) });
    sendBtn.disabled = false;
    if (r.s !== 200) { out.append(msg('err', r.j.error || 'خطا')); return; }
    out.append(msg('ok', r.j.message || 'کد ارسال شد.'));
    if (r.j.dev_code) out.append(msg('info', 'کد یکبارمصرف (حالت توسعه): ' + r.j.dev_code));
    code.focus();
  });
  const f = h('form', { on: { submit: async (e) => { e.preventDefault(); loginBtn.disabled = true; clear(out);
    const body = method === 'otp'
      ? { nid: en(nid.value), code: en(code.value) }
      : { nid: en(nid.value), password: pw.value, ...(code.value ? { code: en(code.value) } : {}) };
    const r = await api('POST', method === 'otp' ? '/api/otp/verify' : '/api/login', body);
    loginBtn.disabled = false; if (r.s !== 200) { out.append(msg('err', r.j.error || 'خطا')); return; }
    const m = await api('GET', '/api/me'); S.me = m.j.user; S.csrf = m.j.csrf; await enter(); } } },
    h('div', { class: 'row' }, otpBtn, pwBtn), field('کد ملی', nid), codeField, pwField, out,
    h('div', { class: 'row' }, sendBtn, loginBtn));
  box.append(f); draw();
}
function regForm(box) {
  const nid = h('input', { class: 'ltr', inputMode: 'numeric', maxLength: 10 }), name = h('input', { autocomplete: 'name' }), mail = h('input', { class: 'ltr', type: 'email' }), tel = h('input', { class: 'ltr', inputMode: 'tel' }), pw = h('input', { type: 'password', class: 'ltr', autocomplete: 'new-password' }), out = h('div'), btn = h('button', { class: 'b', type: 'submit' }, 'ثبت‌نام');
  box.append(msg('info', 'ثبت‌نام فقط برای کسانی ممکن است که مسئول بالادستی، کد ملی‌شان را در فهرست مجاز ثبت کرده باشد. ایمیل باید سازمانی (ac.ir / gov.ir) باشد.'),
    h('form', { on: { submit: async (e) => { e.preventDefault(); btn.disabled = true; clear(out);
      const r = await api('POST', '/api/register', { nid: en(nid.value), full_name: name.value, email: mail.value, phone: en(tel.value), password: pw.value });
      btn.disabled = false; if (r.s !== 200) return out.append(msg('err', r.j.error || 'خطا'));
      clear(box); const code = h('input', { class: 'ltr', inputMode: 'numeric', maxLength: 6 }), o2 = h('div'), b2 = h('button', { class: 'b', type: 'submit' }, 'تأیید و ارسال برای تأیید مسئول');
      box.append(h('h2', {}, 'مرحله‌ی ۲: فعال‌سازی احراز هویت دومرحله‌ای'), h('p', {}, 'یک برنامه‌ی احراز هویت (Google Authenticator، Microsoft Authenticator، FreeOTP یا مشابه) را باز کنید و «افزودن حساب با کلید» را بزنید؛ کلید زیر را وارد کنید (نوع: زمان‌محور):'), h('div', { class: 'secret' }, r.j.totp_secret), h('p', {}, h('a', { href: r.j.otpauth }, 'باز کردن مستقیم در برنامه (موبایل)')), msg('warn', 'این کلید فقط همین یک بار نمایش داده می‌شود. آن را جای دیگری ننویسید.'),
        h('form', { on: { submit: async (e2) => { e2.preventDefault(); b2.disabled = true; clear(o2); const v = await api('POST', '/api/register/verify', { nid: en(nid.value), password: pw.value, code: en(code.value) }); b2.disabled = false;
          if (v.s !== 200) return o2.append(msg('err', v.j.error || 'خطا')); clear(box); box.append(msg('ok', 'ثبت‌نام کامل شد. پس از تأیید مسئول بالادستی می‌توانید وارد شوید.')); } } }, field('کد ۶ رقمی نمایش‌داده‌شده در برنامه', code), o2, b2)); } } },
      field('کد ملی', nid), field('نام و نام خانوادگی', name), field('ایمیل سازمانی', mail), field('تلفن همراه', tel), field('رمز عبور (حداقل ۱۲ کاراکتر، حرف و عدد)', pw), out, btn));
}

// ---------- قالب اصلی
const TABS = () => {
  const mgr = isMgrRole(S.me.role), root = mgr && !S.me.unit.parent_id;
  return [['entry', 'ورود آمار', true], ['records', 'جدول‌ها و فهرست‌ها', true], ['dash', 'داشبورد', mgr], ['report', 'گزارش و جمع', mgr], ['analytics', 'تحلیل و شاخص‌ها', mgr], ['appr', 'تأیید ارسال‌ها', mgr, S.inbox.pendingActions], ['users', 'کاربران و دسترسی', root, S.inbox.pendingUsers], ['control', 'مدیریت جامع', root], ['admin', 'مدیریت ستاد', root]].filter(t => t[2]);
};
const TAB_ICONS = { entry: '✎', records: '☰', dash: '📊', report: '📈', analytics: '📉', appr: '✓', users: '👥', control: '🛡', admin: '⚙' };
const ICON_PATHS = {
  entry: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  records: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  dash: 'M3 3v18h18M7 16v-5M12 16V7M17 16v-8',
  report: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  analytics: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  appr: 'M20 6 9 17l-5-5',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  control: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10ZM9 12l2 2 4-4',
  admin: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1L14.7 3h-4l-.3 2.1a7 7 0 0 0-1.7 1l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.7 1l.3 2.1h4l.3-2.1a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5c.07-.33.1-.66.1-1Z'
};
const menuIcon = (key) => svg('svg', { class: 'ico', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICON_PATHS[key] || 'M12 12h.01' }));
const MENU_GROUPS = [
  { label: 'ورود و ثبت', keys: ['entry', 'records'] },
  { label: 'دیدگاه تحلیلی', keys: ['dash', 'report', 'analytics'] },
  { label: 'تأیید و دسترسی', keys: ['appr', 'users'] },
  { label: 'مدیریت ستاد', keys: ['control', 'admin'] }
];
let $view;
async function renderShell() {
  const ib = await api('GET', '/api/inbox'); S.inbox = ib.j || {};
  clear($app); const tabs = TABS(); if (!S.tab || !tabs.some(t => t[0] === S.tab)) S.tab = tabs[0][0];
  const byKey = Object.fromEntries(tabs.map(t => [t[0], t]));
  const closeSide = () => document.body.classList.remove('side-open');
  const side = h('aside', { class: 'side', id: 'side', 'aria-label': 'منوی اصلی' },
    h('div', { class: 'side-brand' }, h('span', { class: 'mark' }, 'آ'), h('span', {}, h('b', {}, 'سامانه جامع'), h('small', {}, 'آمار بهداشت حرفه‌ای'))),
    MENU_GROUPS.map(g => h('div', { class: 'side-group' }, h('div', { class: 'side-label' }, g.label),
      g.keys.filter(k => byKey[k]).map(k => h('button', { class: 'side-link' + (S.tab === k ? ' on' : ''), 'aria-current': S.tab === k ? 'page' : null, on: { click: () => { S.tab = k; closeSide(); renderShell(); } } },
        menuIcon(k), h('span', { class: 'side-txt' }, byKey[k][1]), byKey[k][3] ? h('span', { class: 'side-badge' }, fa(byKey[k][3])) : null)))),
    h('div', { class: 'side-foot' }, 'سامانه جامع آمار بهداشت حرفه\u200cای'));
  const initials = (S.me.full_name || ' ').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('‌');
  $view = h('main', { class: 'view-in' }, h('div', { class: 'crumb' }, h('span', {}, 'سامانه جامع'), h('span', { class: 'crumb-sep' }, '›'), h('span', { class: 'crumb-cur' }, byKey[S.tab][1])));
  $app.append(side, h('div', { class: 'side-backdrop', on: { click: closeSide } }),
    h('header', { class: 'top' },
      h('button', { class: 'burger', 'aria-label': 'باز کردن منو', title: 'منو', on: { click: () => document.body.classList.toggle('side-open') } }, '☰'),
      h('div', { class: 'top-main' },
        h('div', { class: 'brand' }, h('span', {}, 'آمار بهداشت حرفه‌ای'), h('span', { class: 'sep' }, '·'), h('span', { class: 'unit' }, S.me.unit.name)),
        h('div', { class: 'top-meta' },
          h('div', { class: 'who-txt' }, h('b', {}, S.me.full_name), h('span', {}, isMgrRole(S.me.role) ? 'مسئول' : 'کارشناس')),
          h('span', { class: 'sep' }, '·'),
          h('div', { class: 'who-txt' }, h('b', {}, (S.periods.find(p => p.id === S.per) || {}).label || ''), h('span', {}, 'دوره آماری')))),
      h('span', { id: 'net', class: 'net' }),
      h('div', { class: 'actions' },
        (() => { const dark = document.documentElement.dataset.theme === 'dark'; return h('button', { class: 'theme', 'aria-label': dark ? 'حالت روشن' : 'حالت تیره', title: dark ? 'حالت روشن' : 'حالت تیره', on: { click: () => { const next = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('amar.theme', next); } catch (e) { } renderShell(); } } }, dark ? '☀' : '☾'); })(),
        (() => { const n = isMgrRole(S.me.role) ? (S.inbox.scopeAlerts || 0) : (S.inbox.alerts || 0); return h('button', { class: 'alarm' + (n ? ' has' : ''), 'aria-label': 'هشدار\u200cهای آماری', title: 'هشدار\u200cهای آماری', on: { click: alertsDlg } }, '⚠', n ? h('span', { class: 'n' }, fa(n)) : null); })(),
        h('button', { class: 'who', 'aria-label': 'حساب من', title: 'حساب من', on: { click: accountDlg } }, h('span', { class: 'avatar' }, initials), h('span', { class: 'nm' }, S.me.full_name), h('span', { class: 'rl' }, isMgrRole(S.me.role) ? 'مسئول' : 'کارشناس')),
        h('button', { class: 'out', 'aria-label': 'خروج', title: 'خروج از حساب', on: { click: logout } }, 'خروج'))),
    $view);
  updNet(); refreshView();
}
function refreshView() {
  if (!$view || !S.me) return;
  const tabs = TABS(), byKey = Object.fromEntries(tabs.map(t => [t[0], t]));
  if (!S.tab || !byKey[S.tab]) S.tab = tabs[0][0];
  clear($view);
  $view.append(h('div', { class: 'crumb' }, h('span', {}, 'سامانه جامع'), h('span', { class: 'crumb-sep' }, '›'), h('span', { class: 'crumb-cur' }, byKey[S.tab][1])));
  const views = { entry: viewEntry, records: viewRecords, dash: viewDash, report: viewReport, analytics: viewAnalytics, appr: viewAppr, users: viewUsers, control: viewControl, admin: viewAdmin };
  if (views[S.tab]) views[S.tab]();
}
async function logout() { await api('POST', '/api/logout', {}); S.me = null; S.csrf = null; S.viewUnit = null; renderLogin(); }
function modal(title, body, wide) {
  const m = h('div', { class: 'modal', on: { click: (e) => { if (e.target === m) m.remove(); } } }, h('div', { class: 'card', role: 'dialog', 'aria-label': title }, h('div', { class: 'row sp' }, h('h2', {}, title), h('button', { class: 'b sec sm', on: { click: () => m.remove() } }, 'بستن')), body));
  document.body.append(m); return m;
}
function accountDlg() {
  const o = h('input', { type: 'password', class: 'ltr', autocomplete: 'current-password' }), n = h('input', { type: 'password', class: 'ltr', autocomplete: 'new-password' }), out = h('div');
  const m = modal('حساب من', h('div', {}, h('p', {}, S.me.full_name, ' — کد ملی: ••••••', S.me.nid_last4, h('br'), S.me.unit.name),
    h('form', { on: { submit: async (e) => { e.preventDefault(); clear(out); const r = await api('POST', '/api/password', { old_password: o.value, new_password: n.value }); out.append(r.s === 200 ? msg('ok', 'رمز تغییر کرد.') : msg('err', r.j.error)); } } }, field('رمز فعلی', o), field('رمز جدید (حداقل ۱۲ کاراکتر، حرف و عدد)', n), out, h('button', { class: 'b' }, 'تغییر رمز'))));
}
const ALERT_LABEL = { rule: 'خطای منطقی', returned: 'برگشت خورده', edit_request: 'درخواست اصلاح', confirm: 'نقص تأیید', empty: 'فاقد آمار' };
async function alertsDlg() {
  const body = h('div', { class: 'alerts' }, msg('ok', 'در حال بررسی هشدار\u200cها…'));
  const m = modal('هشدار\u200cهای آماری', body, true);
  const r = await api('GET', `/api/alerts?period=${S.per || ''}`);
  clear(body);
  if (r.s !== 200) { body.append(msg('err', r.j.error || 'دریافت هشدار\u200cها ممکن نشد.')); return; }
  const j = r.j;
  body.append(h('p', { class: 'hint' }, `جمع هشدار\u200cها: ${fa(j.counts.total)} — خطا: ${fa(j.counts.error)} — نقص: ${fa(j.counts.warn)}`));
  if (!j.alerts.length) { body.append(msg('ok', 'هیچ هشدار فعالی وجود ندارد.')); return; }
  for (const a of j.alerts) body.append(h('div', { class: 'alert-row ' + a.severity },
    h('b', {}, a.unit_name), h('span', {}, a.message),
    a.type === 'edit_request' && isMgrRole(S.me.role) ? h('button', { class: 'b sm sec', on: { click: () => { m.remove(); S.tab = 'appr'; renderShell(); } } }, 'بررسی درخواست') : null,
    h('span', { class: 'pillx' }, ALERT_LABEL[a.type] || a.type)));
}
const periodSel = (onch) => { const s = h('select', { on: { change: () => { S.per = +s.value; onch(); } } }, S.periods.map(p => h('option', { value: p.id, selected: p.id === S.per }, p.label + (p.status === 'closed' ? ' (بسته)' : '')))); return s; };
const unitSel = (cur, onch, filter) => { const s = h('select', { on: { change: () => onch(+s.value) } }, S.units.filter(filter || (() => true)).map(u => h('option', { value: u.id, selected: u.id === cur }, '— '.repeat(depth(u)) + u.name))); return s; };
function depth0(id) { let d = 0, x = S.units.find(y => y.id === id); while (x && x.parent_id && S.units.some(y => y.id === x.parent_id)) { x = S.units.find(y => y.id === x.parent_id); d++; } return d; }
const depth = (u) => depth0(u.id);
const CHAIN = [['university', 'دانشگاه'], ['county', 'شهرستان / شبکه'], ['center', 'مراکز خدمات جامع سلامت شهری/روستایی'], ['base', 'پایگاه سلامت'], ['house', 'خانه بهداشت']];
function ancestorsOf(id) {
  const out = []; let x = S.units.find(u => u.id === +id);
  while (x) { out.unshift(x.id); x = x.parent_id == null ? null : S.units.find(u => u.id === x.parent_id); }
  return out;
}
function subtreeLocal(id) {
  const out = []; const walk = (i) => { out.push(i); S.units.filter(u => u.parent_id === i).forEach(u => walk(u.id)); }; walk(id); return out;
}
// منوی کشویی آبشاری: ایران ← دانشگاه ← شهرستان ← مرکز ← پایگاه ← خانه بهداشت
function cascadeSel(cur, onch) {
  const wrap = h('div', { class: 'cascade' });
  const byId = (id) => S.units.find(u => u.id === +id);
  let selected = +cur;
  const rootOf = () => { let x = byId(selected); while (x && x.parent_id != null && byId(x.parent_id)) x = byId(x.parent_id); return x || { id: null, name: 'ایران' }; };
  function rebuild() {
    clear(wrap);
    let parent = rootOf();
    wrap.append(h('span', { class: 'cascade-root' }, parent.type === 'country' ? 'ایران' : parent.name));
    const onPath = new Set(ancestorsOf(selected));
    for (let ti = 0; ti < CHAIN.length; ti++) {
      const [type, label] = CHAIN[ti];
      const kids = S.units.filter(u => u.parent_id === parent.id && u.type === type);
      if (!kids.length) {
        // برخی مراکز خانه بهداشت مستقیم دارند و پایگاه میانی ندارند؛ از این سطح بگذریم.
        const later = CHAIN.slice(ti + 1).some(([laterType]) =>
          S.units.some(u => u.parent_id === parent.id && u.type === laterType));
        if (later) continue;
        break;
      }
      const onPathKid = kids.find(k => onPath.has(k.id));
      const sel = h('select', { title: label, 'aria-label': label });
      if (parent.type !== 'country') sel.append(h('option', { value: parent.id, selected: selected === parent.id }, parent.name));
      if (!onPathKid) {
        if (selected === parent.id) {
          if (parent.type === 'country') sel.append(h('option', { value: String(parent.id), selected: true }, 'انتخاب ' + label + '...'));
        } else {
          sel.append(h('option', { value: '', selected: true, disabled: true }, 'انتخاب...'));
        }
      }
      kids.forEach(k => sel.append(h('option', { value: k.id, selected: k.id === (onPathKid || {}).id }, k.name)));
      sel.addEventListener('change', () => { const v = +sel.value; if (!v) return; selected = v; rebuild(); onch(selected); });
      wrap.append(h('div', { class: 'cascade-step' }, h('small', {}, label), sel));
      if (selected === parent.id || !onPathKid) break; // سطح بعدی پس از انتخاب این مرحله باز میشود
      parent = onPathKid;
    }
    const search = h('input', { class: 'cascade-search', placeholder: 'جست وجو...' });
    const final = h('select', { title: 'واحد مورد نظر', 'aria-label': 'واحد مورد نظر' });
    const ids = subtreeLocal(parent.id);
    const fill = (q) => {
      clear(final);
      ids.filter(id => !q || byId(id).name.includes(q)).forEach(id => {
        const u = byId(id); final.append(h('option', { value: id, selected: id === selected }, '— '.repeat(depth0(id)) + u.name));
      });
    };
    fill('');
    search.addEventListener('input', () => fill(search.value.trim()));
    final.addEventListener('change', () => { selected = +final.value; rebuild(); onch(selected); });
    wrap.append(search, final);
  }
  rebuild();
  return wrap;
}
// انتخابگر واحد برای فرمها: همان آبشار کامل تا خانه بهداشت، با مقدار قابل خواندن هنگام ثبت.
function unitPicker(cur) {
  let value = +cur;
  const el = cascadeSel(cur, v => { value = v; });
  return { el, get: () => value };
}

// ================= ورود آمار =================
async function viewEntry() {
  const parseConf = (c) => { try { return JSON.parse(c || '{}') || {}; } catch { return {}; } };
  const st = { unit: S.viewUnit || S.me.unit_id, blk: sessionStorageGet('blk') || BLOCKS[0].blk, V: {}, sub: {}, conf: {}, hidden: new Set(), warnEl: null, aggregate: false };
  let locked = false;
  const loadUnit = async (u, allowPeriodFallback = true) => {
    st.unit = u; st.aggregate = false;
    const loadDirect = async (per) => {
      const [en_, pf] = await Promise.all([api('GET', `/api/entries?period=${per}&unit=${u}`), api('GET', '/api/profile')]);
      if (en_.s !== 200) return { err: en_.j.error || 'خطا' };
      return { V: en_.j.values || {}, sub: en_.j.submission || {}, hidden: new Set(pf.j.hidden || []) };
    };
    const loadAggregate = async (per) => {
      const r = await api('GET', `/api/rollup?period=${per}&unit=${u}`);
      if (r.s !== 200) return null;
      const sums = (r.j.sums && r.j.sums[0]) || {};
      const has = Object.keys(sums).some(k => Number(sums[k]) !== 0);
      return has ? sums : null;
    };
    let cur = await loadDirect(S.per);
    if (cur.err) { $view.append(msg('err', cur.err)); return false; }
    st.V = cur.V; st.sub = cur.sub; st.conf = parseConf(st.sub.confirmations); st.hidden = cur.hidden;
    let hasVals = Object.keys(st.V).length > 0;
    if (!hasVals && allowPeriodFallback) {
      const candidates = S.periods.filter(p => p.id !== S.per).sort((a, b) => {
        const score = (p) => (/شش\s*ماهه|شش‌ماهه|نیمه/.test(p.label || '') ? 2 : 0) + (p.status === 'open' ? 1 : 0);
        return score(b) - score(a);
      });
      for (const p of candidates) {
        const alt = await loadDirect(p.id);
        if (alt && !alt.err && Object.keys(alt.V).length > 0) { S.per = p.id; cur = alt; st.V = alt.V; st.sub = alt.sub; st.conf = parseConf(st.sub.confirmations); st.hidden = alt.hidden; hasVals = true; toast(`دوره با داده پیدا شد: ${p.label}`); break; }
      }
      if (!hasVals) {
        for (const p of [S.per, ...candidates.map(x => x.id)]) {
          const agg = await loadAggregate(p);
          if (agg) { if (p !== S.per) { S.per = p; cur = await loadDirect(p); if (!cur.err) { st.sub = cur.sub; st.conf = parseConf(st.sub.confirmations); st.hidden = cur.hidden; } } st.V = agg; st.aggregate = true; hasVals = true; break; }
        }
      }
    }
    if (!hasVals) {
      const agg = await loadAggregate(S.per);
      if (agg) { st.V = agg; st.aggregate = true; }
    }
    return true;
  };
  if (!(await loadUnit(st.unit))) return;
  const curPer = () => S.periods.find(p => p.id === S.per) || { status: 'closed', label: '' };
  syncLock();
  // اعمال صف آفلاین روی نمایش
  for (const q of qGet()) if (q.period === S.per && (q.unit || S.me.unit_id) === st.unit) st.V[q.ind] = q.value;
  const head = h('div'), pills = h('div', { class: 'pills' }), body = h('div'), warn = h('div', { class: 'warnbox' });
  $view.append(head, pills, body, warn);
  function syncLock() { const per = curPer(); const rootMgr = isMgrRole(S.me.role) && !S.me.unit.parent_id; locked = !!st.aggregate || per.status !== 'open' || (!rootMgr && ['submitted', 'county_approved', 'approved'].includes(st.sub.status)); }
  function redraw() { drawHead(); drawPills(); drawBody(); drawWarn(); }
  async function refresh() { await loadUnit(st.unit); syncLock(); redraw(); }
  function jumpToBlock(blk) { st.blk = blk; sessionStorageSet('blk', blk); redraw(); }
  function focusWarn(w, m) {
    if (m) m.remove();
    const b = BLOCKS.find(bb => bb.subs.some(s => s.inds.includes(w.a)));
    if (b) { st.blk = b.blk; sessionStorageSet('blk', b.blk); drawPills(); drawBody(); drawWarn(); }
    const el = document.getElementById('r-' + w.a);
    if (el) {
      const dt = el.closest('details'); if (dt) dt.open = true;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const inp = el.querySelector('input'); if (inp && !inp.disabled) setTimeout(() => inp.focus({ preventScroll: true }), 60);
    }
  }
  const visibleInds = (b) => b.subs.filter(s => !st.hidden.has(s.key)).flatMap(s => s.inds).filter(i => IND[i].kind === 'num');
  const prog = (b) => { const l = visibleInds(b); return l.length ? Math.round(100 * l.filter(i => st.V[i] !== undefined && st.V[i] !== '').length / l.length) : 0; };
  async function doWithdraw() {
    const r = await api('POST', '/api/submit/withdraw', { period: S.per, unit: st.unit });
    if (r.s !== 200) return toast(r.j.error || 'پسگیری ارسال ممکن نشد.');
    toast('ارسال پس گرفته شد؛ اکنون هر بخش قابل ویرایش است ✓');
    await refresh();
  }
  function editRequestDlg() {
    const note = h('textarea', { rows: 3, placeholder: 'مثلاً: تعداد کارگاه\u200cهای بازرسی\u200cشده اشتباه ثبت شد.' }), out = h('div');
    const send = h('button', { class: 'b', on: { click: async () => {
      send.disabled = true; clear(out);
      const r = await api('POST', '/api/submit/request-edit', { period: S.per, unit: st.unit, note: note.value });
      send.disabled = false;
      if (r.s !== 200) return out.append(msg('err', r.j.error || 'درخواست ثبت نشد.'));
      m.remove(); toast('درخواست اصلاح ثبت شد؛ منتظر برگشت مسئول باشید ✓'); await refresh();
    } } }, 'ثبت درخواست');
    const m = modal('درخواست برگشت و اصلاح آمار', h('div', {},
      msg('info', 'وضعیت تأیید تغییر نمیکند؛ فقط مسئول بالادستی مطلع میشود تا ارسال را برگشت دهد. پس از برگشت، هر بخش جداگانه قابل ویرایش و دوباره قابل ارسال است.'),
      field('علت اصلاح (برای مسئول، اختیاری ولی مفید)', note), out, h('div', { class: 'row' }, send, h('button', { class: 'b sec', on: { click: () => m.remove() } }, 'انصراف'))));
  }
  async function doCancelRequest() {
    const r = await api('POST', '/api/submit/cancel-edit-request', { period: S.per, unit: st.unit });
    if (r.s !== 200) return toast(r.j.error || 'لغو درخواست ممکن نشد.');
    toast('درخواست اصلاح لغو شد.'); await refresh();
  }
  function mgrReturnDlg(prefill = '') {
    const note = h('textarea', { rows: 3, placeholder: 'علت برگشت (الزامی)' }, prefill), out = h('div');
    const m = modal('برگشت برای اصلاح — ' + ((S.units.find(u => u.id === st.unit) || {}).name || ''), h('div', {},
      msg('info', 'با ثبت برگشت، وضعیت ارسال به «برگشت‌خورده برای اصلاح» تغییر می‌کند و همه شاخص‌ها و بخش‌ها برای ویرایش فعال می‌شوند. پس از اصلاح، واحد باید دوباره ارسال شود.'),
      field('علت برگشت', note), out,
      h('button', { class: 'b red', on: { click: async () => {
        clear(out);
        const r = await api('POST', '/api/approvals/decide', { period: S.per, unit: st.unit, action: 'return', note: note.value });
        if (r.s === 200) { m.remove(); toast('ارسال برگشت داده شد؛ اکنون ویرایش فعال است ✓'); await refresh(); }
        else out.append(msg('err', r.j.error || 'برگشت انجام نشد'));
      } } }, 'برگشت دادن')));
  }
  function correctionCard(s, per) {
    if (s === 'draft') return null;
    const pending = !!st.sub.edit_requested, canAct = per.status === 'open';
    const mgr = isMgrRole(S.me.role);
    const reason = (pending ? st.sub.edit_note : s === 'returned' ? st.sub.note : '') || '';
    let title, desc, tone, actions = [];
    if (s === 'returned') {
      tone = 'returned';
      title = 'آمار برگشت خورده؛ اصلاح آزاد است';
      desc = 'مسئول، ارسال شما را برای اصلاح برگشت داده است. مقدار\u200cها و ردیف\u200cهای جدول را در هر بخش ویرایش کنید، تیک تأیید بخش\u200cها را تازه بزنید و دوباره ارسال نمایید.';
      actions.push(h('button', { class: 'b', on: { click: () => jumpToBlock(reqBlocks()[0] || BLOCKS[0].blk) } }, 'شروع اصلاح'));
    } else if (s === 'submitted') {
      tone = 'submitted';
      title = pending ? 'درخواست اصلاح شما ثبت شد' : 'ارسال شد، ولی هنوز قابل اصلاح است';
      desc = pending
        ? 'درخواست شما نزد مسئول بالادستی ثبت شده است. تا زمان برگشت، داده\u200cها قفل میمانند؛ پس از برگشت میتوانید هر بخش را جداگانه ویرایش کنید.'
        : 'اگر عدد\u200cها یا ردیف\u200cهای جدول را اشتباه وارد کردهاید، ارسال را پس بگیرید تا ویرایش هر بخش آزاد شود. هیچ سابقه\u200cای پاک نمیشود.';
      if (!pending && canAct) actions.push(h('button', { class: 'b', on: { click: doWithdraw } }, 'بازگشت به ویرایش'));
      if (mgr && canAct) actions.push(h('button', { class: 'b sec', on: { click: () => mgrReturnDlg(pending ? (st.sub.edit_note || '') : '') } }, 'برگشت برای اصلاح'));
      if (pending && canAct) actions.push(h('button', { class: 'b sec', on: { click: doCancelRequest } }, 'لغو درخواست'));
    } else {
      tone = 'approved';
      title = pending ? 'درخواست اصلاح در انتظار مسئول است' : (mgr ? 'آمار تأییدشده است؛ برای اصلاح برگشت دهید' : 'آمار تأییدشده است؛ درخواست اصلاح بدهید');
      desc = pending
        ? (mgr ? 'درخواست اصلاح ثبت شده است. می‌توانید ارسال را برای اصلاح برگشت دهید تا هر بخش جداگانه قابل ویرایش شود.' : 'مسئول بالادستی درخواست شما را دید. تا زمان برگشت، داده\u200cها به منظور حفظ سابقه تأیید قفل میمانند.')
        : (mgr ? 'برای اصلاح، ارسال را برگشت دهید؛ پس از برگشت، همه بخش‌ها و شاخص‌ها برای این واحد قابل ویرایش می‌شوند و پس از اصلاح دوباره ارسال می‌شود.' : 'برای حفظ سابقه تأییدها، ویرایش مستقیم قفل است. علت اشتباه را ثبت کنید تا مسئول، ارسال را برگشت دهد و سپس هر بخش جداگانه قابل اصلاح شود.');
      if (mgr && canAct) actions.push(h('button', { class: 'b', on: { click: () => mgrReturnDlg(pending ? (st.sub.edit_note || '') : '') } }, 'برگشت برای اصلاح'));
      if (!mgr && !pending && canAct) actions.push(h('button', { class: 'b', on: { click: editRequestDlg } }, 'درخواست برگشت و اصلاح'));
      if (pending && canAct) actions.push(h('button', { class: 'b sec', on: { click: doCancelRequest } }, 'لغو درخواست'));
    }
    const jumps = reqBlocks().map(k => {
      const b = BLOCKS.find(x => x.blk === k), label = b ? b.title.replace(/^بخش\s*\S+\s*—\s*/, '') : k;
      return h('button', { class: 'jump' + (k === st.blk ? ' on' : ''), title: 'رفتن به ' + label, on: { click: () => jumpToBlock(k) } }, label, h('small', {}, st.conf[k] ? '✓ تأیید' : 'ویرایش'));
    });
    return h('section', { class: 'correction tone-' + tone, 'aria-label': 'اصلاح آمار' },
      h('div', { class: 'correction-ic' }, menuIcon(s === 'returned' ? 'appr' : 'entry')),
      h('div', { class: 'correction-main' },
        h('div', { class: 'correction-top' }, h('b', {}, title), h('span', { class: 'correction-badge' }, S.cat.statusFa[s] || s)),
        h('p', {}, desc),
        reason ? h('div', { class: 'correction-note' }, h('b', {}, pending ? 'علت درخواست شما: ' : 'علت برگشت مسئول: '), reason) : null,
        h('div', { class: 'sec-jump' }, h('small', {}, 'دسترسی سریع به بخش\u200cها:'), jumps),
        h('div', { class: 'row correction-acts' }, actions),
        !canAct ? h('div', { class: 'correction-note' }, 'دوره بسته است؛ تا زمانی که مسئول آن را باز نکند، اصلاح یا درخواست اصلاح ممکن نیست.') : null));
  }
  const drawHead = () => {
    clear(head); const s = st.sub.status || 'draft';
    const unitName = (S.units.find(u=>u.id===st.unit)||{}).name || S.me.unit.name;
    head.append(h('div', { class: 'card' }, h('div', { class: 'row sp' }, h('div', {}, h('h1', {}, st.aggregate ? 'جمع زیرمجموعه‌ها — ' : 'ورود آمار — ', unitName), h('div', {}, st.aggregate ? 'نمای جمع زیرمجموعه‌ها' : h('span', {}, 'وضعیت: ', h('span', { class: 'st ' + s }, S.cat.statusFa[s])))), h('div', { class: 'row' }, isMgrRole(S.me.role) ? cascadeSel(st.unit, (v) => { S.viewUnit = v; loadUnit(v).then(() => { syncLock(); redraw(); }); }) : null, h('span', {}, 'دوره: '), periodSel(refreshView))),
      st.aggregate ? msg('info', 'این صفحه جمع داده‌های زیرمجموعه‌های این واحد را نمایش می‌دهد و برای جلوگیری از دوباره‌شماری قابل ویرایش مستقیم نیست. برای ویرایش، وارد واحد پایگاه/خانه مربوطه شوید.') : correctionCard(s, curPer()),
      (!locked && !st.aggregate ? (() => { const miss = reqBlocks().filter(k => !st.conf[k]).length; const ws = warnings(Object.fromEntries(Object.entries(st.V).map(([k, v]) => [k, Number(en(v)) || 0]))).length; if (!miss && !ws) return msg('ok', 'همه بخش‌ها تأیید شده‌اند و خطای منطقی فعالی دیده نشد.'); return msg(miss || ws ? 'warn' : 'ok', `وضعیت ارسال: ${fa(reqBlocks().length - miss)} از ${fa(reqBlocks().length)} بخش تأیید شده، ${fa(ws)} خطای منطقی.`); })() : null),
      curPer().status !== 'open' ? (S.periods.length
        ? msg('warn', (curPer().label ? `دوره‌ی «${curPer().label}» بسته است.` : 'این دوره بسته است.') + (isMgrRole(S.me.role) ? ' برای ورود آمار، از بخش «مدیریت ستاد» آن را باز کنید.' : ' برای ورود آمار باید دوره باز شود.'))
        : msg('warn', 'هنوز هیچ دوره‌ی آماری تعریف نشده است؛ به همین دلیل ورود آمار غیرفعال است.' + (isMgrRole(S.me.role) ? ' از بخش «مدیریت ستاد» یک دوره بسازید.' : ''))) : null,
      h('div', { class: 'row' }, h('button', { class: 'b sec sm', on: { click: () => download(`/api/export.xlsx?period=${S.per}&unit=${st.unit}`, 'آمار.xlsx') } }, 'خروجی اکسل'), locked ? null : h('button', { class: 'b sec sm', on: { click: () => importDlg(st.unit) } }, 'درون‌ریزی از اکسل'),
        locked ? null : h('button', { class: 'b' + (allConfirmed() ? '' : ' sec'), on: { click: submitDlg }, title: allConfirmed() ? 'ارسال برای تأیید' : 'ابتدا همه بخش‌ها را تیک تأیید کنید' }, allConfirmed() ? 'ارسال برای تأیید' : `ارسال (${fa(reqBlocks().filter(k => st.conf[k]).length)}/${fa(reqBlocks().length)} بخش تأیید)`))));
  };
  const reqBlocks = () => BLOCKS.filter(b => b.tables || visibleInds(b).length || !b.subs.every(s => st.hidden.has(s.key))).map(b => b.blk);
  const allConfirmed = () => reqBlocks().every(k => st.conf[k]);
  const saveConf = async () => { if (locked) return; const r = await api('POST', '/api/submit/confirmations', { period: S.per, unit: st.unit, confirmations: st.conf }); if (r.s === 200) st.conf = r.j.confirmations || st.conf; else toast(r.j.error || 'ذخیره تأیید بخش انجام نشد'); };
  const drawPills = () => { clear(pills); for (const b of BLOCKS) { const p = prog(b); if (!b.tables && !visibleInds(b).length && b.subs.every(s => st.hidden.has(s.key))) continue; const ok = !!st.conf[b.blk]; const pill = h('button', { class: 'pill' + (b.blk === st.blk ? ' on' : '') + (ok ? ' ok' : ''), on: { click: () => jumpToBlock(b.blk) } }, ok ? '✓ ' : '', b.title.replace(/^بخش\s*\S+\s*—\s*/, ''), h('span', { class: 'pr' }, b.tables ? (ok ? 'تأیید شد' : 'جدول تکمیلی') : fa(p) + '٪ تکمیل')); pill.style.setProperty('--p', p + '%'); pills.append(pill); } };
  const rowEls = {};
  const drawBody = () => {
    clear(body); const b = BLOCKS.find(x => x.blk === st.blk); body.append(h('h2', {}, b.title));
    const confBox = h('label', { class: 'chk confirm' }, h('input', { type: 'checkbox', checked: !!st.conf[b.blk], disabled: locked, on: { change: async (e) => { st.conf[b.blk] = e.target.checked; await saveConf(); drawPills(); drawHead(); drawBody(); } } }), h('span', {}, st.conf[b.blk] ? 'این بخش بررسی و تأیید شد ✓' : 'این بخش را بررسی کردم و تأیید میکنم'));
    if (b.tables) {
      body.append(h('div', { class: 'msg info' }, 'این جدول تکمیلی فایل ۲، دادهی پایهی واحد است و برخلاف شاخص\u200cها به دورهی آماری وابسته نیست. ویرایش و ذخیره بلافاصله اعمال میشود و در گزارش حسابرسی ثبت میگردد.'));
      body.append(confBox);
      const wrap = h('div'); body.append(wrap);
      recordEditor({ t: b.tableKey || (S.cat.tables[0] || {}).key, unit: st.unit, q: '', off: 0, single: true }, wrap);
      return;
    }
    body.append(confBox);
    let first = true;
    for (const sub of b.subs) {
      if (st.hidden.has(sub.key)) continue;
      const nums = sub.inds.filter(i => IND[i].kind === 'num'), done = nums.filter(i => st.V[i] !== undefined && st.V[i] !== '').length;
      const d = h('details', { class: 'sub', open: first || b.subs.length <= 3 || done > 0 }, h('summary', {}, h('span', {}, sub.title), h('small', {}, `${fa(done)} از ${fa(nums.length)}`)));
      // ردیف‌ها فقط هنگام باز شدن ساخته می‌شوند (سرعت روی موبایل)
      let built = false; const build = () => { if (built) return; built = true; for (const id of sub.inds) d.append(indRow(id)); };
      d.addEventListener('toggle', () => { if (d.open) build(); }); if (d.open) build();
      body.append(d); first = false;
    }
  };
  function indRow(id) {
    const I = IND[id], isNum = I.kind === 'num', v = st.V[id] ?? '';
    const inp = h('input', { value: v, inputMode: isNum ? 'decimal' : 'text', class: isNum ? '' : 'txt', disabled: locked, title: locked ? 'غیرفعال: دوره بسته است یا آمار ارسال/تأیید شده است.' : 'برای ذخیره، بیرون کلیک کنید یا Enter را بزنید', 'aria-label': I.title, enterKeyHint: 'next', autocomplete: 'off' });
    const del = locked ? null : h('button', { class: 'h', title: 'حذف مقدار', 'aria-label': 'حذف مقدار ' + I.title, on: { click: async () => {
      if (!confirm(`مقدار «${I.title}» حذف شود؟ (در تاریخچه ثبت می‌شود)`)) return;
      qRemove(S.per, id, st.unit); inp.value = ''; st.V[id] = ''; inp.classList.remove('sv', 'bad'); if (del) del.style.display = 'none';
      if (!S.online) { qAdd({ period: S.per, unit: st.unit, ind: id, value: '' }); drawPills(); drawWarn(); return; }
      const r = await api('DELETE', '/api/entries', { period: S.per, unit: st.unit, ind: id });
      if (r.s !== 200) { toast(r.j.error || 'حذف نشد'); return; }
      drawPills(); drawWarn();
    } } }, '✕');
    if (del) del.style.display = inp.value === '' ? 'none' : '';
    const row = h('div', { class: 'ind', id: 'r-' + id }, h('div', { class: 't' }, I.title, h('small', {}, id)), inp, del, h('button', { class: 'h', title: 'تاریخچه', 'aria-label': 'تاریخچه', on: { click: () => histDlg(id) } }, '⟲'));
    rowEls[id] = row;
    inp.addEventListener('input', () => { st.V[id] = isNum ? en(inp.value) : inp.value; inp.classList.remove('sv'); inp.classList.toggle('bad', isNum && inp.value !== '' && !/^\d{1,12}([.٫]\d{1,4})?$/.test(en(inp.value))); if (del) del.style.display = inp.value === '' ? 'none' : ''; drawWarn(); });
    inp.addEventListener('change', async () => {
      const val = isNum ? en(inp.value).replace('٫', '.') : inp.value.trim(); if (isNum) inp.value = fa(val);
      if (inp.classList.contains('bad')) return;
      const r = await api('PUT', '/api/entries', { period: S.per, unit: st.unit, ind: id, value: val });
      if (r.offline) { qAdd({ period: S.per, unit: st.unit, ind: id, value: val }); inp.classList.add('sv'); return; }
      if (r.s !== 200) { inp.classList.add('bad'); toast(r.j.error || 'ذخیره نشد'); return; }
      inp.classList.add('sv'); if (del) del.style.display = inp.value === '' ? 'none' : ''; drawPills();
      const sm = row.closest('details.sub'); if (sm) { const sub = BLOCKS.flatMap(x => x.subs).find(x => x.key === SUBOF[id]); if (sub) { const nums = sub.inds.filter(i => IND[i].kind === 'num'); sm.querySelector('small').textContent = `${fa(nums.filter(i => st.V[i] !== undefined && st.V[i] !== '').length)} از ${fa(nums.length)}`; } }
    });
    if (isNum) inp.value = v === '' ? '' : fa(v);
    return row;
  }
  function drawWarn() {
    const w = warnings(Object.fromEntries(Object.entries(st.V).map(([k, v]) => [k, Number(en(v)) || 0])));
    for (const el of document.querySelectorAll('.ind.w')) el.classList.remove('w');
    clear(warn); if (!w.length) return;
    for (const x of w) for (const id of [x.a]) if (rowEls[id]) rowEls[id].classList.add('w');
    warn.append(h('div', { class: 'msg err' }, h('b', {}, `${fa(w.length)} خطای منطقی: `), 'با کلیک بر هر خطا مستقیماً به همان شاخص در بخش مربوط میروید. ', h('details', { open: true }, h('summary', {}, 'نمایش خطا\u200cها'), h('ul', {}, w.map(x => h('li', {}, h('a', { href: '#', on: { click: (e) => { e.preventDefault(); focusWarn(x); } } }, warnText(x)))))))); }
  async function histDlg(id) {
    const r = await api('GET', `/api/history?period=${S.per}&ind=${encodeURIComponent(id)}&unit=${st.unit}`);
    modal('تاریخچه‌ی تغییرات', h('div', {}, h('p', { class: 'mut' }, IND[id].title), r.j.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'زمان'), h('th', {}, 'کاربر'), h('th', {}, 'قبلی'), h('th', {}, 'جدید')), r.j.map(x => h('tr', {}, h('td', {}, when(x.ts)), h('td', {}, x.full_name), h('td', {}, fa(x.old ?? '—')), h('td', {}, fa(x.new || '(پاک شد)'))))) : 'تغییری ثبت نشده.'));
  }
  async function submitDlg() {
    await qFlush();
    if (!allConfirmed()) { toast('ابتدا همه بخش‌ها را بررسی و تیک تأیید کنید.'); return; }
    const r = await api('POST', '/api/submit', { period: S.per, unit: st.unit });
    if (r.s === 200) { toast('ارسال شد ✓'); return renderShell(); }
    if (r.s === 409) {
      const ws = r.j.warnings || warnings(Object.fromEntries(Object.entries(st.V).map(([k, v]) => [k, Number(en(v)) || 0])));
      const m = modal('خطا\u200cهای منطقی — قبل از ارسال برطرف کنید', h('div', {}, msg('err', 'این موارد باید اصلاح شوند؛ ارسال تا رفع خطا ممکن نیست. با کلیک بر هر مورد، مستقیماً به شاخص مربوط میروید.'), h('ul', {}, ws.map(w => h('li', {}, h('a', { href: '#', on: { click: (e) => { e.preventDefault(); focusWarn(w, m); } } }, warnText(w)))))));
      return;
    }
    if (r.s === 400 && r.j.missing) { toast('بخش‌های تأییدنشده باقی مانده است.'); drawPills(); drawBody(); return; }
    toast(r.j.error || 'ارسال نشد');
  }
  drawHead(); drawPills(); drawBody(); drawWarn();
}
function sessionStorageGet(k) { try { return sessionStorage.getItem('amar.' + k); } catch (e) { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem('amar.' + k, v); } catch (e) { } }

// ---------- درون‌ریزی از اکسل (پیش‌نمایش ← اعمال)
function importDlg(unitId) {
  const f = h('input', { type: 'file', accept: '.xlsx' }), out = h('div'), apply = h('button', { class: 'b', disabled: true }, 'اعمال'); let data = null;
  const m = modal('درون‌ریزی آمار از اکسل', h('div', {}, h('p', { class: 'mut' }, 'از «خروجی اکسل» همین سامانه استفاده کنید: عدد\u200cها را در ستون واحد خودتان پر کنید و بارگذاری کنید. ابتدا پیش‌نمایش نشان داده می‌شود و تا تأیید شما چیزی ذخیره نمی‌شود.'), field('فایل اکسل (xlsx)', f), out, apply));
  f.addEventListener('change', async () => { clear(out); apply.disabled = true; if (!f.files[0]) return; data = await b64(f.files[0]); const r = await api('POST', '/api/import/entries', { period: S.per, data, dry: true });
    if (r.s !== 200) return out.append(msg('err', r.j.error)); const n = Object.values(r.j.units).reduce((a, b) => a + b, 0);
    out.append(msg(n ? 'info' : 'warn', `${fa(n)} مقدار برای ${fa(Object.keys(r.j.units).length)} واحد آماده‌ی ثبت است.`), ...r.j.errors.map(e => msg('warn', e))); apply.disabled = !n; });
  apply.addEventListener('click', async () => { apply.disabled = true; const r = await api('POST', '/api/import/entries', { period: S.per, data }); if (r.s !== 200) return out.append(msg('err', r.j.error)); m.remove(); toast(`${fa(r.j.applied)} مقدار ثبت شد`); renderShell(); });
}

// ================= جدول‌ها و فهرست‌ها (فایل ۲) =================
function recordEditor(st, host) {
  const mgr = isMgrRole(S.me.role), ctl = h('div', { class: 'card' }), list = h('div', { class: 'card' });
  const storeKey = st.storeKey || 'tab';
  clear(host); host.append(ctl, list);
  const T = () => S.cat.tables.find(x => x.key === st.t);
  const draw = () => {
    clear(ctl);
    const quick = st.single ? null : h('div', { class: 'pills' }, S.cat.tables.map(t => h('button', {
      class: 'pill' + (t.key === st.t ? ' on' : ''), title: t.title,
      on: { click: () => { st.t = t.key; st.off = 0; sessionStorageSet(storeKey, st.t); draw(); load(); } }
    }, t.title)));
    const q = h('input', { placeholder: 'جست وجو در ردیف\u200cها…', value: st.q, on: { change: () => { st.q = q.value; st.off = 0; load(); } } });
    const unitField = mgr ? field('واحد (شامل زیرمجموعه)', cascadeSel(st.unit, (v) => { S.viewUnit = v; st.unit = v; st.off = 0; load(); })) : field('واحد', h('div', {}, (S.units.find(u => u.id === st.unit) || {}).name || '—'));
    const kids = [h('h1', {}, st.single ? (T() ? T().title : 'جدول تکمیلی') : (st.title || 'جدول\u200cها و فهرست\u200cها'))];
    if (quick) kids.push(quick);
    kids.push(h('div', { class: 'grid2' }, unitField, field('جستجو', q)),
      h('div', { class: 'row' }, h('button', { class: 'b', on: { click: () => recDlg(null) } }, '＋ ردیف جدید'), h('button', { class: 'b sec', on: { click: () => download(`/api/records.xlsx?table=${st.t}&unit=${st.unit}`, 'جدول.xlsx') } }, 'خروجی اکسل')));
    ctl.append(...kids);
  };
  async function load() {
    const r = await api('GET', `/api/records?table=${st.t}&unit=${st.unit}&q=${encodeURIComponent(st.q)}&offset=${st.off}`); clear(list);
    if (r.s !== 200) return list.append(msg('err', r.j.error));
    const t = T(), cols = t.cols.slice(0, 6);
    list.append(h('div', { class: 'mut' }, `${fa(r.j.total)} ردیف`),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'واحد'), cols.map(c => h('th', {}, c.label)), h('th', {}, '')), r.j.rows.map(x => h('tr', {}, h('td', {}, x.unit_name), cols.map(c => h('td', {}, show(c, x.data[c.k]))), h('td', {}, h('button', { class: 'b sm sec', on: { click: () => recDlg(x) } }, 'ویرایش')))))),
      h('div', { class: 'row' }, st.off > 0 ? h('button', { class: 'b sec sm', on: { click: () => { st.off = Math.max(0, st.off - 100); load(); } } }, 'قبلی') : null, st.off + 100 < r.j.total ? h('button', { class: 'b sec sm', on: { click: () => { st.off += 100; load(); } } }, 'بعدی') : null));
  }
  const show = (c, v) => v === undefined ? '' : c.type === 'list' ? ((c.options.find(o => o[0] === v) || [])[1] ?? v) : c.type === 'mark' ? '✓' : c.type === 'num' ? fmt(v) : v;
  function recDlg(rec) {
    const t = T(), inputs = {}, out = h('div'), groups = [...new Set(t.cols.map(c => c.group))];
    const unitPick = !rec && mgr ? unitSel(st.unit, () => { }) : null;
    const form = h('form');
    for (const g of groups) {
      const cs = t.cols.filter(c => c.group === g);
      const grid = h('div', { class: 'grid2' });
      for (const c of cs) {
        const v = rec ? rec.data[c.k] : undefined; let el;
        if (c.type === 'list') el = h('select', {}, h('option', { value: '' }, '—'), c.options.map(o => h('option', { value: o[0], selected: v === o[0] }, o[1])));
        else if (c.type === 'mark') { el = h('input', { type: 'checkbox', checked: v === '*' }); inputs[c.k] = el; grid.append(h('label', { class: 'chk' }, el, c.label)); continue; }
        else el = h('input', { value: v ?? '', inputMode: c.type === 'num' ? 'decimal' : 'text' });
        inputs[c.k] = el; grid.append(field(c.label, el));
      }
      form.append(g ? h('details', { class: 'sub', open: groups.length <= 3 || (rec ? cs.some(c => rec.data[c.k]) : groups.indexOf(g) < 2) }, h('summary', {}, g), h('div', { class: 'ind' }, grid)) : grid);
    }
    const body = () => { const d = {}; for (const c of t.cols) { const e = inputs[c.k]; const v = c.type === 'mark' ? (e.checked ? '*' : '') : en(e.value).trim(); if (v !== '') d[c.k] = v; } return d; };
    const save = h('button', { class: 'b', type: 'submit' }, 'ذخیره');
    form.append(out, h('div', { class: 'row' }, save, rec ? h('button', { class: 'b red', type: 'button', on: { click: async () => { if (!confirm('این ردیف حذف شود؟ (در گزارش حسابرسی ثبت می‌شود)')) return; const r = await api('DELETE', '/api/records/' + rec.id); if (r.s === 200) { m.remove(); load(); } else toast(r.j.error); } } }, 'حذف') : null));
    form.addEventListener('submit', async (e) => { e.preventDefault(); clear(out); save.disabled = true; const d = body();
      const r = rec ? await api('PUT', '/api/records/' + rec.id, { data: d }) : await api('POST', '/api/records', { table: t.key, unit_id: unitPick ? +unitPick.value : st.unit, data: d });
      save.disabled = false; if (r.s !== 200) return out.append(msg('err', r.j.error)); m.remove(); toast('ذخیره شد ✓'); load(); });
    const m = modal(t.title + (rec ? ' — ویرایش' : ' — ردیف جدید'), h('div', {}, unitPick ? field('واحد', unitPick) : null, form), true);
  }
  draw(); load();
}
async function viewRecords() {
  const st = { unit: S.viewUnit || S.me.unit_id }, wrap = h('div');
  const head = h('div', { class: 'card' });
  const drawHead = () => { clear(head); head.append(h('div', { class: 'row sp' }, h('h1', {}, 'جدول‌ها و فهرست‌ها — ', (S.units.find(u => u.id === st.unit) || S.me.unit || {}).name || ''), h('div', { class: 'row' }, isMgrRole(S.me.role) ? cascadeSel(st.unit, v => { S.viewUnit = v; st.unit = v; drawHead(); drawBody(); }) : null))); };
  const body = h('div');
  const drawBody = () => { clear(body); recordEditor({ t: sessionStorageGet('tab') || S.cat.tables[0].key, unit: st.unit, q: '', off: 0, storeKey: 'tab' }, body); };
  drawHead(); drawBody();
  $view.append(head, wrap); wrap.append(body);
}

// ================= داشبورد =================
async function viewDash() {
  const st = { unit: S.viewUnit || S.me.unit_id, kpi: (S.cat.kpis[0] && S.cat.kpis[0].code) || S.cat.kpis[0], only: false }, box = h('div');
  $view.append(box);
  const ST = S.cat.statusFa;
  async function load() {
    clear(box); box.append(h('div', { class: 'card' }, h('p', { class: 'mut' }, 'در حال بارگذاری داشبورد...')));
    const r = await api('GET', `/api/dashboard?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`); clear(box);
    if (r.s !== 200) return box.append(msg('err', r.j.error));
    const d = r.j, kpis = d.kpis || [], kt = Object.fromEntries(kpis.map(k => [k.code, k.title]));
    if (!kpis.some(k => k.code === st.kpi)) st.kpi = kpis[0] ? kpis[0].code : st.kpi;
    const rows = d.rows.map(x => ({ ...x, v: x.kpi[st.kpi] })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
    const good = rows.filter(x => x.v != null && x.v >= 80).length, mid = rows.filter(x => x.v != null && x.v >= 50 && x.v < 80).length, weak = rows.filter(x => x.v != null && x.v < 50).length;
    const back = d.unit.parent_id && S.units.some(u => u.id === d.unit.parent_id) ? h('button', { class: 'b sec sm', on: { click: () => { st.unit = d.unit.parent_id; load(); } } }, '↑ بالاتر') : null;
    box.append(h('div', { class: 'card' },
      h('div', { class: 'row sp' }, h('h1', {}, 'داشبورد عملکرد — ', d.unit.name), h('div', { class: 'row no-print' }, isMgrRole(S.me.role) ? cascadeSel(st.unit, v => { S.viewUnit = v; st.unit = v; load(); }) : back, periodSel(refreshView), pdfBtn('داشبورد عملکرد', `${d.unit.name} — ${(S.periods.find(p => p.id === S.per) || {}).label || ''}`), h('button', { class: 'b sec sm', on: { click: () => download(`/api/export.xlsx?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`, 'داشبورد.xlsx') } }, 'خروجی اکسل'))),
      h('p', { class: 'section-note' }, 'نمای کلی وضعیت شاخص‌ها و عملکرد واحدهای زیرمجموعه در دوره انتخابی.'),
      h('div', { class: 'row no-print' }, h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.only, on: { change: e => { st.only = e.target.checked; load(); } } }), 'فقط واحدهای تأییدشده محاسبه شود')),
      h('div', { class: 'analytics-hero' },
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(rows.length)), h('span', {}, 'واحد زیرمجموعه')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(good)), h('span', {}, 'قوی (۸۰٪ به بالا)')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(mid)), h('span', {}, 'متوسط (۵۰ تا ۷۹٪)')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(weak)), h('span', {}, 'نیازمند مداخله (زیر ۵۰٪)'))),
      h('div', { class: 'row', style: 'margin-top:.75rem' }, ['approved', 'county_approved', 'submitted', 'returned', 'draft'].map(k => h('span', { class: 'st ' + k }, `${(ST[k] || k).split('—')[0]}: ${fa(d.status[k] || 0)}`)))));
    box.append(h('div', { class: 'card' }, h('h2', {}, 'شاخص‌های کل واحد'), h('p', { class: 'section-note' }, 'روی هر شاخص کلیک کنید تا نمودار و جدول زیر بر اساس آن به‌روزرسانی شود.'),
      h('div', { class: 'kpi-grid' }, kpis.map(k => {
        const v = d.total[k.code], pv = d.prev ? d.prev.kpi[k.code] : null, df = (pv != null && v != null) ? Math.round((v - pv) * 100) / 100 : null;
        const tone = v == null || v > 100 ? 'high' : v >= 80 ? 'ok' : v >= 50 ? 'mid' : 'high';
        return h('div', { class: 'kpi-card' + (k.code === st.kpi ? ' on' : ''), tabindex: 0, role: 'button', on: { click: () => { st.kpi = k.code; load(); }, keydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.kpi = k.code; load(); } } } },
          h('div', { class: 'row sp' }, h('div', { class: 'val' }, v == null ? '—' : fa(v) + '٪'), h('span', { class: 'priority-badge ' + tone }, v == null || v > 100 ? 'نیاز به بازنگری' : v >= 80 ? 'قوی' : v >= 50 ? 'متوسط' : 'نیازمند مداخله')),
          h('div', { class: 'name' }, k.title),
          df !== null ? h('div', { class: 'delta ' + (df >= 0 ? 'up' : 'dn') }, (df >= 0 ? '▲ ' : '▼ ') + fa(Math.abs(df)) + ' درصد نسبت به دوره قبل') : h('div', { class: 'delta' }, 'مقایسه دوره قبل موجود نیست'),
          h('div', { class: 'bar' }, h('i', { style: `--v:${v == null ? 0 : Math.max(0, Math.min(100, Number(v) || 0))}%` })));
      }))));
    if (rows.length) {
      const W = 560, BH = 28, H = Math.max(70, rows.length * BH + 14);
      const svgEl = svg('svg', { class: 'bars', direction: 'ltr', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': kt[st.kpi] });
      const mx = Math.max(100, ...rows.map(r => Number(r.v) || 0));
      rows.forEach((r, i) => { const y = 8 + i * BH, w = r.v == null ? 0 : (Number(r.v) / mx) * 280; const col = r.v == null || r.v > 100 ? '#b91c1c' : r.v >= 80 ? '#0f8a79' : r.v >= 50 ? '#d97706' : '#dc2626';
        svgEl.append(svg('text', { x: W - 4, y: y + 16, 'text-anchor': 'end', 'font-size': 11, fill: '#17302c' }, r.name.slice(0, 28)));
        svgEl.append(svg('rect', { x: W - 110 - w, y: y + 2, width: Math.max(w, r.v == null ? 0 : 1), height: 18, rx: 4, fill: col, opacity: '0.9' }));
        svgEl.append(svg('text', { x: W - 114 - w, y: y + 16, 'text-anchor': 'end', 'font-size': 11, fill: '#5d7570' }, r.v == null ? '—' : fa(r.v) + '٪')); });
      box.append(h('div', { class: 'card' }, h('h2', {}, 'نمودار مقایسه‌ای — ' + (kt[st.kpi] || '')),
        h('div', { class: 'legend' }, h('span', {}, h('i', { style: 'background:#0f8a79' }), 'قوی (۸۰٪ به بالا)'), h('span', {}, h('i', { style: 'background:#d97706' }), 'متوسط (۵۰ تا ۷۹٪)'), h('span', {}, h('i', { style: 'background:#dc2626' }), 'نیازمند مداخله (زیر ۵۰٪)'), h('span', {}, h('i', { style: 'background:#9ca3af' }), 'بدون داده')),
        h('div', { class: 'chart-wrap' }, svgEl)));
    }
    box.append(h('div', { class: 'card' }, h('h2', {}, 'جزئیات واحدهای زیرمجموعه'), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'واحد'), h('th', {}, 'وضعیت'), h('th', {}, 'شاخص‌های پرشده'), kpis.map(k => h('th', {}, k.title))),
      d.rows.map(x => h('tr', {}, h('td', { class: 'l' }, S.units.some(u => u.parent_id === x.id) ? h('a', { href: '#', on: { click: e => { e.preventDefault(); st.unit = x.id; load(); } } }, x.name) : x.name), h('td', {}, h('span', { class: 'st ' + x.status }, (ST[x.status] || x.status).split('—')[0])), h('td', {}, fa(x.filled)), kpis.map(k => { const v = x.kpi[k.code]; const cls = v == null ? '' : v >= 80 ? ' style="color:#166534;font-weight:700"' : v < 50 ? ' style="color:#b91c1c;font-weight:700"' : ' style="color:#92400e;font-weight:700"'; const td = h('td', {}, v == null ? '—' : fa(v)); if (v != null) { td.style.color = v > 100 ? '#b91c1c' : v >= 80 ? '#166534' : v < 50 ? '#b91c1c' : '#92400e'; td.style.fontWeight = '700'; } return td; })))))));
  }
  load();
}

// ================= گزارش و جمع =================
async function viewReport() {
  const st = { unit: S.viewUnit || S.me.unit_id, mode: 'ind', only: false, hide: true, q: '' }, box = h('div');
  $view.append(box);
  async function load() {
    clear(box); box.append(h('div', { class: 'card' }, h('p', { class: 'mut' }, 'در حال بارگذاری گزارش...')));
    const r = await api('GET', `/api/rollup?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`); clear(box);
    if (r.s !== 200) return box.append(msg('err', r.j.error));
    const d = r.j, ST = S.cat.statusFa, ctl = h('div', { class: 'card' });
    const q = h('input', { placeholder: 'جست‌وجو در عنوان…', value: st.q, on: { input: () => { st.q = q.value; drawT(); } } });
    const filledCols = (d.cols || []).filter(c => c.status && c.status !== 'draft').length;
    ctl.append(h('h1', {}, 'گزارش و جمع زیرمجموعه‌ها'), h('p', { class: 'section-note' }, 'گزارش تجمیعی برای مقایسه، کنترل و خروجی رسمی. واحد و دوره را انتخاب کنید؛ جمع زیرمجموعه‌ها به‌صورت خودکار محاسبه می‌شود.'),
      h('div', { class: 'analytics-hero' },
        h('div', { class: 'analytics-stat' }, h('b', {}, fa((d.cols || []).length)), h('span', {}, 'ستون/واحد در گزارش')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(filledCols)), h('span', {}, 'واحد با وضعیت ارسال/تأیید')),
        h('div', { class: 'analytics-stat' }, h('b', {}, st.mode === 'ind' ? 'شاخصی' : 'محاسباتی'), h('span', {}, 'نوع نمایش فعال'))),
      h('div', { class: 'grid2 no-print' }, field('واحد', cascadeSel(st.unit, (v) => { S.viewUnit = v; st.unit = v; load(); })), field('دوره', periodSel(load)), field('نمایش', h('select', { on: { change: (e) => { st.mode = e.target.value; drawT(); } } }, h('option', { value: 'ind', selected: st.mode === 'ind' }, 'جمع شاخص‌ها'), h('option', { value: 'rep', selected: st.mode === 'rep' }, 'گزارش محاسباتی و درصدی'))), field('جست‌وجو', q)),
      h('label', { class: 'chk no-print' }, h('input', { type: 'checkbox', checked: st.only, on: { change: (e) => { st.only = e.target.checked; load(); } } }), 'فقط واحد\u200cهای تأییدشده'), h('label', { class: 'chk no-print' }, h('input', { type: 'checkbox', checked: st.hide, on: { change: (e) => { st.hide = e.target.checked; drawT(); } } }), 'پنهان کردن ردیف‌های خالی'),
      h('div', { class: 'row no-print' }, h('button', { class: 'b', on: { click: () => download(`/api/export.xlsx?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`, 'گزارش.xlsx') } }, 'خروجی اکسل (همه‌ی شیت‌ها)'), pdfBtn('گزارش و جمع زیرمجموعهها', `${(S.units.find(u => u.id === st.unit) || {}).name || ''} — ${(S.periods.find(p => p.id === S.per) || {}).label || ''}`), h('button', { class: 'b sec', on: { click: () => importDlg(st.unit) } }, 'درون‌ریزی از اکسل')));
    const tb = h('div', { class: 'card' }); box.append(ctl, tb);
    function drawT() {
      clear(tb); const head = h('tr', {}, h('th', {}, 'کد'), h('th', {}, 'شاخص'), d.cols.map(c => h('th', {}, c.name, c.status ? h('div', {}, h('span', { class: 'st ' + c.status }, ST[c.status].split('—')[0])) : null)));
      const t = h('table', { class: 'tbl matrix' }, head), qq = st.q.trim(); let n = 0;
      if (st.mode === 'ind') {
        for (const b of BLOCKS) { const rows = [];
          for (const sub of b.subs) for (const id of sub.inds) { const I = IND[id]; if (I.kind !== 'num') continue; const vals = d.sums.map(s => s[id]); if (st.hide && !vals.some(v => v)) continue; if (qq && !I.title.includes(qq) && id !== qq) continue; rows.push(h('tr', {}, h('td', {}, id), h('td', { class: 'l' }, I.title), vals.map(v => h('td', {}, fmt(v))))); }
          if (rows.length) { t.append(h('tr', {}, h('th', { colSpan: d.cols.length + 2, class: 'l' }, b.title)), rows); n += rows.length; } }
      } else for (const x of S.cat.report) { if (qq && !x.title.includes(qq) && x.code !== qq) continue; const vals = d.report.map(rp => rp[x.code]); if (st.hide && vals.every(v => v === null || v === undefined || v === 0)) continue; t.append(h('tr', {}, h('td', {}, x.code), h('td', { class: 'l' }, x.title), vals.map(v => h('td', {}, v === null || v === undefined ? '—' : fmt(v) + (x.pct ? '٪' : ''))))); n++; }
      tb.append(n ? h('div', { class: 'scroll' }, t) : h('p', { class: 'mut' }, 'ردیفی برای نمایش نیست (هنوز آماری ثبت نشده یا فیلتر فعال است).'));
    }
    drawT();
  }
  load();
}

// ================= تأیید ارسال‌ها =================
async function viewAppr() {
  const r = await api('GET', `/api/approvals?period=${S.per}`), box = h('div', { class: 'card' }); $view.append(box);
  if (r.s !== 200) return box.append(msg('err', r.j.error));
  const ST = S.cat.statusFa, per = S.periods.find(p => p.id === S.per);
  const counts = { draft: 0, submitted: 0, county_approved: 0, approved: 0, returned: 0 }; r.j.forEach(x => { counts[x.status] = (counts[x.status] || 0) + 1; });
  box.append(h('div', { class: 'row sp' }, h('div', {}, h('h1', {}, 'تأیید ارسال‌ها'), h('p', { class: 'section-note' }, 'بررسی، تأیید مرحله‌ای، برگشت برای اصلاح و کنترل وضعیت ارسال واحدها.')), periodSel(refreshView)),
    h('div', { class: 'analytics-hero' },
      h('div', { class: 'analytics-stat' }, h('b', {}, fa(r.j.length)), h('span', {}, 'کل واحدها')),
      h('div', { class: 'analytics-stat' }, h('b', {}, fa(counts.submitted || 0)), h('span', {}, 'منتظر تأیید')),
      h('div', { class: 'analytics-stat' }, h('b', {}, fa(counts.returned || 0)), h('span', {}, 'برگشتی')),
      h('div', { class: 'analytics-stat' }, h('b', {}, fa((counts.approved || 0) + (counts.county_approved || 0))), h('span', {}, 'تأییدشده'))),
    h('div', {}, r.j.length ? null : h('p', { class: 'mut' }, 'واحدی برای تأیید در محدوده‌ی شما نیست.')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['واحد', 'وضعیت', 'خانه‌های پرشده', 'هشدار', 'زمان ارسال', ''].map(x => h('th', {}, x))),
      r.j.map(x => h('tr', {}, h('td', { class: 'l' }, x.name), h('td', {}, h('span', { class: 'st ' + x.status }, ST[x.status].split('—')[0]), x.edit_requested ? h('span', { class: 'req-tag', title: x.edit_note || x.edit_requested_by_name || '' }, 'درخواست اصلاح') : null), h('td', {}, fa(x.filled)), h('td', {}, x.warnings ? fa(x.warnings) : '—'), h('td', {}, when(x.submitted_at)),
        h('td', {}, h('div', { class: 'row' }, x.filled ? h('button', { class: 'b sm sec', on: { click: () => viewUnit(x) } }, 'مشاهده') : null, x.canDecide && per.status === 'open' ? h('button', { class: 'b sm', on: { click: () => decide(x, 'approve') } }, 'تأیید مرحله') : null, ['submitted', 'county_approved', 'approved'].includes(x.status) && per.status === 'open' && isMgrRole(S.me.role) ? h('button', { class: 'b sm red', on: { click: () => decide(x, 'return') } }, x.edit_requested ? 'برگشت و اصلاح' : 'برگشت') : null, x.status !== 'draft' && per.status === 'open' && isMgrRole(S.me.role) ? h('button', { class: 'b sm red', title: 'حذف وضعیت ارسال و بازگشت به پیشنویس', on: { click: async () => { if (!confirm(`ارسال واحد «${x.name}» حذف شود و دوباره پیشنویس گردد؟`)) return; const r2 = await api('DELETE', '/api/submissions', { period: S.per, unit: x.unit_id }); if (r2.s === 200) renderShell(); else toast(r2.j.error); } } }, 'حذف ارسال') : null)))))));
  async function decide(x, act) {
    if (act === 'approve') { if (x.warnings) { toast('ابتدا خطا\u200cهای منطقی این واحد باید برطرف شود.'); return; } const r2 = await api('POST', '/api/approvals/decide', { period: S.per, unit: x.unit_id, action: 'approve' }); if (r2.s === 200) { toast(r2.j.status === 'approved' ? 'تأیید نهایی شد ✓' : 'تأیید مرحله ثبت شد ✓'); renderShell(); } else toast(r2.j.error || 'خطا'); return; }
    const note = h('textarea', { rows: 3, placeholder: 'علت برگشت (الزامی)' }, x.edit_requested ? (x.edit_note || '') : ''), out = h('div');
    const m = modal('برگشت برای اصلاح — ' + x.name, h('div', {},
      x.edit_requested ? msg('info', 'درخواست اصلاح کارشناس ثبت شده است. علت پیشنهادی او در کادر زیر آورده شد؛ میتوانید آن را ویرایش کنید.') : null,
      note, out, h('button', { class: 'b red', on: { click: async () => { const r2 = await api('POST', '/api/approvals/decide', { period: S.per, unit: x.unit_id, action: 'return', note: note.value }); if (r2.s === 200) { m.remove(); renderShell(); } else out.append(msg('err', r2.j.error)); } } }, 'برگشت دادن')));
  }
  async function viewUnit(x) {
    const e = await api('GET', `/api/entries?period=${S.per}&unit=${x.unit_id}`); if (e.s !== 200) return toast(e.j.error);
    const V = e.j.values, w = warnings(Object.fromEntries(Object.entries(V).map(([k, v]) => [k, Number(v) || 0])));
    const rows = Object.entries(V).filter(([k]) => IND[k]).sort((a, b) => S.cat.indicators.findIndex(i => i.id === a[0]) - S.cat.indicators.findIndex(i => i.id === b[0]));
    modal(x.name, h('div', {}, w.length ? msg('warn', h('div', {}, h('b', {}, 'هشدار\u200cها:'), h('ul', {}, w.map(i => h('li', {}, warnText(i)))))) : msg('ok', 'هشدار منطقی ندارد.'), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { class: 'l' }, IND[k].title), h('td', {}, IND[k].kind === 'num' ? fmt(v) : v))))), h('button', { class: 'b sec sm', on: { click: () => download(`/api/export.xlsx?period=${S.per}&unit=${x.unit_id}`, 'آمار.xlsx') } }, 'خروجی اکسل'), pdfBtn('آمار شاخصهای واحد', `${x.name} — ${(S.periods.find(p => p.id === S.per) || {}).label || ''}`)), true);
  }
}

// ================= کاربران و دسترسی =================
async function viewUsers() {
  const box = h('div'); $view.append(box);
  // انتخاب کارشناسان واردشده (بین بازسازی‌های DOM و دیالوگ ساخت کاربر حفظ می‌شود)
  const expertSel = new Map();
  const newUserBtn = h('button', { class: 'b', on: { click: () => expertSel.size ? newUserFromExperts() : userDlg(null) } }, '＋ کاربر جدید');
  async function load() {
    const [us, al, sx] = await Promise.all([api('GET', '/api/users'), api('GET', '/api/allow'), api('GET', '/api/imported-experts')]); clear(box);
    if (us.s !== 200) return box.append(msg('err', us.j.error));
    const pend = us.j.filter(u => u.status === 'pending' && u.totp_ok), SF = { pending: 'در انتظار', active: 'فعال', rejected: 'ردشده', suspended: 'معلق' };
    const setSt = async (u, st) => { const r = await api('POST', `/api/users/${u.id}/status`, { status: st }); if (r.s === 200) { toast('انجام شد'); load(); renderBadges(); } else toast(r.j.error); };
    box.append(h('div', { class: 'card' }, h('h1', {}, 'درخواست‌های در انتظار تأیید شما'),
      pend.length ? h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['نام', 'واحد', 'کد ملی', 'ایمیل', 'تلفن', ''].map(x => h('th', {}, x))), pend.map(u => h('tr', {}, h('td', {}, u.full_name), h('td', {}, u.unit_name), h('td', { class: 'ltr' }, u.nid), h('td', { class: 'ltr' }, u.email), h('td', { class: 'ltr' }, u.phone), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'b sm', on: { click: () => { if (confirm(`دسترسی ${u.full_name} (کد ملی ${u.nid}) تأیید شود؟\nبا تأیید، این فرد به آمار واحد «${u.unit_name}» دسترسی می‌یابد.`)) setSt(u, 'active'); } } }, 'تأیید'), h('button', { class: 'b sm red', on: { click: () => setSt(u, 'rejected') } }, 'رد'))))))) : h('p', { class: 'mut' }, 'درخواستی نیست. (کسانی که هنوز برنامه‌ی احراز هویت را تأیید نکرده‌اند اینجا نمی‌آیند.)')));
    // کارشناسان واردشده — جدای از حساب\u200cهای ثبتشده
    const seQ = h('input', { placeholder: 'جستجو بر اساس نام، تلفن یا چهار رقم آخر کد ملی…', style: 'width:100%' }), seBox = h('div');
    const selBar = h('div', { class: 'selbar' });
    let seTimer = null, lastRows = [];
    const drawSelBar = () => {
      newUserBtn.textContent = expertSel.size ? `＋ کاربر جدید (${fa(expertSel.size)} انتخاب‌شده)` : '＋ کاربر جدید';
      clear(selBar);
      if (!expertSel.size) return;
      selBar.append(h('div', { class: 'selbar-head' },
        h('b', {}, `${fa(expertSel.size)} کارشناس انتخاب‌شده`),
        h('button', { class: 'b sm', on: { click: () => newUserFromExperts() } }, '＋ ساخت کاربر برای انتخاب‌شده'),
        h('button', { class: 'b sec sm', on: { click: () => { expertSel.clear(); drawSelBar(); drawExperts(lastRows); } } }, 'پاک کردن انتخاب')),
        h('div', { class: 'chips' }, [...expertSel.values()].map(x => h('span', { class: 'chip' }, x.full_name))));
    };
    const toggleExpert = (x, on, tr, cb) => {
      if (on) expertSel.set(x.id, x); else expertSel.delete(x.id);
      cb.checked = on; tr.classList.toggle('sel', on); drawSelBar();
    };
    const drawExperts = (rows) => {
      lastRows = rows || [];
      lastRows.forEach(x => { if (expertSel.has(x.id)) expertSel.set(x.id, x); });
      clear(seBox);
      if (!lastRows.length) { drawSelBar(); return seBox.append(msg('info', 'کارشناسی با این مشخصات یافت نشد.')); }
      const allowBy4 = new Map((al.j || []).map(a => [a.nid_last4, a]));
      const accBy4 = new Map((us.j || []).filter(u => u.nid_last4).map(u => [u.nid_last4, u]));
      seBox.append(h('p', { class: 'mut' }, `${fa(lastRows.length)} کارشناس در فهرست واردشده.`),
        h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['انتخاب', 'نام', 'تلفن', 'نقش', 'واحد', 'کد ملی', 'وضعیت', ''].map(x => h('th', {}, x))),
          lastRows.map(x => {
            const a = allowBy4.get(x.nid_last4), acc = accBy4.get(x.nid_last4);
            const st = acc ? 'حساب کاربری دارد' : a ? (a.used ? 'ثبت‌نام کرده' : 'مجاز — منتظر ثبت‌نام') : 'فقط در فهرست نمایشی';
            const cb = h('input', { type: 'checkbox', checked: expertSel.has(x.id), 'aria-label': 'انتخاب ' + x.full_name, style: 'width:20px;height:20px;cursor:pointer' });
            const tr = h('tr', { class: expertSel.has(x.id) ? 'sel' : '' }, h('td', { class: 'l' }, cb), h('td', { class: 'l' }, x.full_name), h('td', { class: 'ltr' }, x.phone || '—'),
              h('td', {}, (S.cat.roleFa || {})[x.role] || x.role), h('td', {}, (S.units.find(u => u.id === x.unit_id) || {}).name || '—'),
              h('td', { class: 'ltr' }, '••••••' + x.nid_last4), h('td', {}, st),
              h('td', {}, h('div', { class: 'row' }, h('button', { class: 'b sm sec', on: { click: () => expertDlg(x) } }, 'ویرایش'), h('button', { class: 'b sm red', on: { click: async () => { if (!confirm('این کارشناس از فهرست حذف شود؟')) return; const r = await api('DELETE', '/api/imported-experts/' + x.id); if (r.s === 200) { expertSel.delete(x.id); load(); } else toast(r.j.error); } } }, 'حذف'))));
            tr.style.cursor = 'pointer';
            tr.addEventListener('click', (e) => { if (e.target.closest('button') || e.target === cb) return; toggleExpert(x, !cb.checked, tr, cb); });
            cb.addEventListener('change', () => toggleExpert(x, cb.checked, tr, cb));
            return tr;
          }))));
      drawSelBar();
    };
    const loadExperts = async () => {
      const r = await api('GET', '/api/imported-experts?q=' + encodeURIComponent(seQ.value.trim()));
      if (r.s !== 200) return seBox.append(msg('err', r.j.error || 'خطا در خواندن فهرست کارشناسان'));
      drawExperts(r.j);
    };
    seQ.addEventListener('input', () => { clearTimeout(seTimer); seTimer = setTimeout(loadExperts, 250); });
    box.append(h('div', { class: 'card' }, h('h1', {}, 'کارشناسان واردشده'),
      h('p', { class: 'mut' }, 'این افراد از فهرست واردشده در سامانه ثبت شده‌اند. رمز عبوری برای آنان ذخیره نشده است؛ ورود با کد ملی و تأیید پیامکی انجام میشود.'),
      field('جستجو', seQ), h('div', { class: 'row' }, h('button', { class: 'b', on: { click: () => expertDlg(null) } }, '＋ افزودن کارشناس'), h('button', { class: 'b sec', on: { click: () => importExpertsFromUsersDlg() } }, 'افزودن از کاربران موجود')), selBar, seBox));
    if (sx.s === 200) drawExperts(sx.j); else seBox.append(msg('err', sx.j.error || 'خطا در خواندن فهرست کارشناسان'));
    // فهرست مجاز
    const nid = h('input', { class: 'ltr', inputMode: 'numeric', maxLength: 10 }), note = h('input', { placeholder: 'نام (اختیاری)' }), role = h('select', {}, (S.cat.roleFa?Object.entries(S.cat.roleFa):[]).map(([k,v])=>h('option',{value:k},v))), uPick = unitPicker(S.me.unit_id), out = h('div');
    box.append(h('div', { class: 'card' }, h('h1', {}, 'فهرست مجاز (دعوت)'), h('p', { class: 'mut' }, 'ثبت‌نام فقط برای کد ملی‌هایی ممکن است که شما اینجا ثبت کنید. پس از ثبت‌نامِ فرد، باید همین‌جا دسترسی‌اش را تأیید کنید.'),
      h('form', { on: { submit: async (e) => { e.preventDefault(); clear(out); const r = await api('POST', '/api/allow', { nid: en(nid.value), unit_id: uPick.get(), role: role.value, note: note.value }); if (r.s === 200) { toast('افزوده شد'); load(); } else out.append(msg('err', r.j.error)); } } },
        h('div', { class: 'grid2' }, field('کد ملی', nid), field('نام', note), field('واحد', uPick.el), field('نقش', role)), out, h('div', { class: 'row' }, h('button', { class: 'b' }, 'افزودن'), h('button', { type: 'button', class: 'b sec', on: { click: bulkDlg } }, 'بارگذاری گروهی (اکسل / متن)'), h('button', { type: 'button', class: 'b sec', on: { click: () => download('/api/allow/template.xlsx', 'قالب.xlsx') } }, 'دانلود قالب اکسل'))),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['کد ملی', 'نام', 'واحد', 'نقش', 'وضعیت', ''].map(x => h('th', {}, x))), (al.j || []).map(a => h('tr', {}, h('td', { class: 'ltr' }, '••••••' + a.nid_last4), h('td', {}, a.note), h('td', {}, (S.units.find(u => u.id === a.unit_id) || {}).name), h('td', {}, (S.cat.roleFa || {})[a.role] || a.role), h('td', {}, a.used ? 'ثبت‌نام کرده' : 'منتظر ثبت‌نام'), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'b sm sec', on: { click: () => allowDlg(a) } }, 'ویرایش'), a.used ? null : h('button', { class: 'b sm red', on: { click: async () => { if (confirm('حذف شود؟')) { const r = await api('DELETE', '/api/allow/' + a.id); if (r.s === 200) load(); else toast(r.j.error); } } } }, 'حذف')))))))));
    box.append(h('div', { class: 'card' }, h('div', { class: 'row sp' }, h('h1', {}, 'همه‌ی کاربران'), newUserBtn), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['نام', 'واحد', 'نقش', 'کد ملی', 'وضعیت', 'آخرین ورود', ''].map(x => h('th', {}, x))),
      us.j.map(u => h('tr', {}, h('td', {}, u.full_name), h('td', {}, u.unit_name), h('td', {}, (S.cat.roleFa || {})[u.role] || u.role), h('td', { class: 'ltr' }, '••••••' + u.nid_last4), h('td', {}, SF[u.status] || u.status), h('td', {}, when(u.last_login)),
        h('td', {}, h('div', { class: 'row' }, u.status === 'active' ? h('button', { class: 'b sm red', on: { click: () => { if (confirm('دسترسی معلق شود؟')) setSt(u, 'suspended'); } } }, 'تعلیق') : null, ['suspended', 'rejected'].includes(u.status) && u.totp_ok ? h('button', { class: 'b sm', on: { click: () => setSt(u, 'active') } }, 'فعال‌سازی') : null,
          h('button', { class: 'b sm sec', on: { click: () => userDlg(u) } }, 'ویرایش'), h('button', { class: 'b sm sec', on: { click: async () => { if (!confirm('حساب پاک و کد ملی دوباره برای ثبت‌نام آزاد می‌شود (مثلاً برای گم‌شدن گوشی). ادامه؟')) return; const r = await api('POST', `/api/users/${u.id}/reset`, {}); if (r.s === 200) load(); else toast(r.j.error); } } }, 'بازنشانی'), h('button', { class: 'b sm red', on: { click: async () => { if (!confirm(`حساب «${u.full_name}» کاملاً حذف شود؟ کد ملی دوباره قابل دعوت میشود.`)) return; const r = await api('DELETE', `/api/users/${u.id}`); if (r.s === 200) load(); else toast(r.j.error); } } }, 'حذف')))))))));
  }
  async function renderBadges() { const ib = await api('GET', '/api/inbox'); S.inbox = ib.j; }
  const roleOpts = (cur) => h('select', {}, (S.cat.roleFa ? Object.entries(S.cat.roleFa) : []).map(([k, v]) => h('option', { value: k, selected: k === cur }, v)));
  function allowDlg(a) {
    const nid = h('input', { class: 'ltr', inputMode: 'numeric', maxLength: 10, disabled: !!a, value: a ? '••••••' + a.nid_last4 : '' });
    const unitPick = unitPicker(a ? a.unit_id : S.me.unit_id);
    const unitField = a && a.used ? h('span', { class: 'mut' }, (S.units.find(u => u.id === a.unit_id) || {}).name || '—') : unitPick.el;
    const role = roleOpts(a ? a.role : 'expert_ohs'), note = h('input', { value: a ? a.note || '' : '' });
    if (a && a.used) role.disabled = true;
    const out = h('div');
    const m = modal('ویرایش دعوت' + (a ? '' : ' — جدید'), h('div', {}, a ? msg('info', 'کد ملی و نقش کاربرانی که ثبت‌نام کردهاند تغییر نمیکند.') : null,
      h('form', { on: { submit: async (e) => { e.preventDefault(); clear(out);
        const b = { nid: a ? undefined : en(nid.value), unit_id: a && a.used ? a.unit_id : unitPick.get(), role: role.value, note: note.value };
        const r = await api(a ? 'PUT' : 'POST', a ? '/api/allow/' + a.id : '/api/allow', b);
        if (r.s !== 200) return out.append(msg('err', r.j.error || 'خطا'));
        m.remove(); toast('ذخیره شد ✓'); load();
      } } }, h('div', { class: 'grid2' }, field('کد ملی', nid), field('نام / یادداشت', note), field('واحد', unitField), field('نقش', role)), out, h('button', { class: 'b' }, 'ذخیره'))));
  }
  function expertDlg(x) {
    const f = (v, max = 100) => h('input', { value: x ? (x[v] ?? '') : '', maxLength: max });
    const name = f('full_name'), last4 = f('nid_last4', 4), phone = f('phone', 20), username = f('username', 60), src = f('source_id', 80);
    const role = roleOpts(x ? x.role : 'expert_ohs'), unitPick = unitPicker(x ? x.unit_id : S.me.unit_id), out = h('div');
    const m = modal('کارشناس واردشده' + (x ? ' — ویرایش' : ' — جدید'), h('div', {},
      h('form', { on: { submit: async (e) => { e.preventDefault(); clear(out);
        const b = { full_name: name.value, nid_last4: en(last4.value), phone: en(phone.value), username: username.value, source_id: src.value || undefined, role: role.value, unit_id: unitPick.get() };
        const r = await api(x ? 'PUT' : 'POST', x ? '/api/imported-experts/' + x.id : '/api/imported-experts', b);
        if (r.s !== 200) return out.append(msg('err', r.j.error || 'خطا'));
        m.remove(); toast('ذخیره شد ✓'); load();
      } } }, h('div', { class: 'grid2' }, field('نام و نام خانوادگی', name), field('چهار رقم آخر کد ملی', last4), field('تلفن', phone), field('نام کاربری', username), field('شناسه منبع (اختیاری)', src), field('واحد', unitPick.el), field('نقش', role)), out, h('button', { class: 'b' }, 'ذخیره'))), true);
  }
  async function importExpertsFromUsersDlg() {
    const us = await api('GET', '/api/users');
    if (us.s !== 200) return toast(us.j.error || 'خطا');
    const al = await api('GET', '/api/imported-experts');
    const existing = new Set((al.j || []).map(x => x.source_id));
    const picks = new Map(), rowOf = new Map();
    const rows = (us.j || []).map(u => {
      const dup = existing.has('user-' + u.id);
      const cb = h('input', { type: 'checkbox', disabled: dup, style: 'width:20px;height:20px;cursor:pointer' });
      const tr = h('tr', { class: dup ? 'sel' : '' }, h('td', {}, cb), h('td', { class: 'l' }, u.full_name), h('td', {}, u.unit_name),
        h('td', {}, (S.cat.roleFa || {})[u.role] || u.role), h('td', { class: 'ltr' }, u.phone || '—'), h('td', { class: 'mut' }, dup ? 'قبلاً افزوده شده' : ({ pending: 'در انتظار', active: 'فعال', rejected: 'ردشده', suspended: 'معلق' })[u.status] || u.status));
      if (!dup) {
        tr.style.cursor = 'pointer';
        tr.addEventListener('click', (e) => { if (e.target === cb) return; cb.checked = !cb.checked; tr.classList.toggle('sel', cb.checked); });
        cb.addEventListener('change', () => tr.classList.toggle('sel', cb.checked));
      }
      picks.set(cb, u); rowOf.set(cb, tr);
      return tr;
    });
    const body = h('div');
    const selAll = h('input', { type: 'checkbox', style: 'width:20px;height:20px;cursor:pointer' });
    selAll.addEventListener('change', () => { for (const [cb] of picks) { if (cb.disabled) continue; cb.checked = selAll.checked; rowOf.get(cb).classList.toggle('sel', selAll.checked); } });
    body.append(h('p', { class: 'mut' }, 'کاربران را انتخاب کنید تا به فهرست کارشناسان واردشده اضافه شوند. ردیف‌هایی که قبلاً افزوده شده‌اند غیرفعال‌اند.'),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, [selAll, 'نام', 'واحد', 'نقش', 'تلفن', 'وضعیت'].map(x => h('th', {}, x))), rows)));
    const out = h('div');
    const m = modal('افزودن از کاربران موجود', h('div', {}, body, out, h('button', { class: 'b', on: { click: async () => {
      clear(out); let added = 0, dup = 0, failed = 0;
      for (const [cb, u] of picks) {
        if (!cb.checked || cb.disabled) continue;
        const sid = 'user-' + u.id;
        if (existing.has(sid)) { dup++; continue; }
        const r = await api('POST', '/api/imported-experts', { full_name: u.full_name, nid_last4: u.nid_last4, phone: u.phone, role: u.role, unit_id: u.unit_id, source_id: sid, source: 'user' });
        if (r.s === 200) { added++; existing.add(sid); cb.checked = false; cb.disabled = true; rowOf.get(cb).classList.remove('sel'); }
        else { failed++; out.append(msg('warn', u.full_name + ': ' + (r.j.error || 'خطا'))); }
      }
      if (!added && !failed && !dup) { out.append(msg('warn', 'هیچ کاربری انتخاب نشده است.')); return; }
      if (failed) {
        out.append(msg('err', `${fa(added)} افزوده شد، ${fa(dup)} تکراری، ${fa(failed)} ناموفق. پیام‌های بالا را بررسی کنید.`));
        toast(`${fa(failed)} مورد ناموفق بود`);
        load();
      } else {
        m.remove(); toast(`${fa(added)} کارشناس اضافه شد` + (dup ? ` (${fa(dup)} مورد قبلاً وجود داشت)` : '')); load();
      }
    } } }, 'افزودن انتخاب‌شده‌ها')));
  }
  function newUserFromExperts() {
    const list = [...expertSel.values()];
    if (!list.length) return toast('ابتدا از فهرست کارشناسان واردشده، یک یا چند نفر را انتخاب کنید');
    if (list.length === 1) return userDlg(null, list[0]);
    const body = h('div', {}, h('p', { class: 'mut' }, 'برای ساخت حساب کاربری، یکی از کارشناسان انتخاب‌شده را برگزینید.'),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['نام', 'کد ملی', 'واحد', ''].map(x => h('th', {}, x))),
        list.map(x => h('tr', {}, h('td', {}, x.full_name), h('td', { class: 'ltr' }, '••••••' + x.nid_last4),
          h('td', {}, (S.units.find(u => u.id === x.unit_id) || {}).name || '—'),
          h('td', {}, h('button', { class: 'b sm', on: { click: () => { m.remove(); userDlg(null, x); } } }, 'ساخت کاربر')))))));
    const m = modal('انتخاب کارشناس برای ساخت کاربر', body, true);
  }
  function userDlg(u, src) {
    const nid = h('input', { class: 'ltr', inputMode: 'numeric', maxLength: 10, disabled: !!u, value: u ? '••••••' + u.nid_last4 : '' });
    const name = h('input', { value: u ? u.full_name : (src ? src.full_name : '') }), mail = h('input', { class: 'ltr', type: 'email', value: u ? u.email || '' : '' }), tel = h('input', { class: 'ltr', value: u ? u.phone || '' : (src && src.phone ? src.phone : '') });
    const unitPick = unitPicker(u ? u.unit_id : (src ? src.unit_id : S.me.unit_id)), role = roleOpts(u ? u.role : (src ? src.role : 'expert_ohs'));
    const status = h('select', {}, [['pending', 'در انتظار تأیید'], ['active', 'فعال'], ['rejected', 'ردشده'], ['suspended', 'معلق']].map(([k, v]) => h('option', { value: k, selected: k === (u ? u.status : 'pending') }, v)));
    const pw = h('input', { type: 'password', class: 'ltr', autocomplete: 'new-password', placeholder: u ? 'برای تغییر رمز، پر کنید' : 'حداقل ۱۲ کاراکتر، حرف و عدد' });
    const reset = u ? h('input', { type: 'checkbox' }) : null, out = h('div');
    const srcNote = (!u && src) ? msg('info', `این حساب از کارشناس انتخاب‌شده «${src.full_name}» ساخته می‌شود. کد ملی را کامل وارد کنید؛ چهار رقم آخر آن باید ${src.nid_last4} باشد.`) : null;
    const m = modal('کاربر' + (u ? ' — ویرایش' : ' — جدید'), h('div', {},
      srcNote ? h('div', { class: 'picked-note' }, srcNote) : null,
      h('form', { on: { submit: async (e) => { e.preventDefault(); clear(out);
        const nidFull = en(nid.value);
        if (!u && src && src.nid_last4 && nidFull && !nidFull.endsWith(String(src.nid_last4))
          && !confirm(`چهار رقم آخر کد ملی با کارشناس «${src.full_name}» (••••••${src.nid_last4}) هم‌خوانی ندارد. با همین کد ملی ذخیره شود؟`)) return;
        const b = u ? { full_name: name.value, email: mail.value, phone: en(tel.value), unit_id: unitPick.get(), role: role.value, status: status.value, password: pw.value || undefined, reset_totp: reset.checked } : { nid: nidFull, full_name: name.value, email: mail.value, phone: en(tel.value), unit_id: unitPick.get(), role: role.value, status: status.value, password: pw.value };
        const r = await api(u ? 'PUT' : 'POST', u ? '/api/users/' + u.id : '/api/users', b);
        if (r.s !== 200) return out.append(msg('err', r.j.error || 'خطا'));
        m.remove();
        if (!u && src) expertSel.delete(src.id);
        if (r.j.totp_secret) modal('کلید احراز هویت — نمایش یکبار', h('div', {}, msg('warn', 'این کلید را فقط همین بار می‌بینید؛ آن را به کاربر بدهید تا در برنامه احراز هویت وارد کند.'), h('div', { class: 'secret' }, r.j.totp_secret), h('p', {}, h('a', { href: r.j.otpauth }, 'لینک otpauth'))), true);
        toast('ذخیره شد ✓'); load(); renderBadges();
      } } }, h('div', { class: 'grid2' }, field('کد ملی', nid), field('نام و نام خانوادگی', name), field('ایمیل سازمانی', mail), field('تلفن', tel), field('واحد', unitPick.el), field('نقش', role), field('وضعیت', status), field('رمز عبور', pw), reset ? h('label', { class: 'chk' }, reset, 'ساخت کلید احراز هویت تازه') : null), out, h('button', { class: 'b' }, 'ذخیره'))), true);
  }
  function bulkDlg() {
    const f = h('input', { type: 'file', accept: '.xlsx' }), ta = h('textarea', { rows: 6, class: 'ltr', placeholder: 'هر خط: کدملی، نام، واحد، نقش\n0012345678, علی احمدی, مهاباد, کارشناس' }), out = h('div'), go = h('button', { class: 'b', disabled: true }, 'ثبت نهایی'); let payload = null;
    const preview = async () => { clear(out); go.disabled = true; payload = f.files[0] ? { data: await b64(f.files[0]) } : { csv: ta.value }; if (!f.files[0] && !ta.value.trim()) return;
      const r = await api('POST', '/api/allow/bulk', { ...payload, dry: true }); if (r.s !== 200) return out.append(msg('err', r.j.error));
      out.append(msg(r.j.valid ? 'info' : 'warn', `${fa(r.j.valid)} ردیف معتبر`), ...r.j.errors.slice(0, 30).map(e => msg('warn', (e.row ? `ردیف ${fa(e.row)}: ` : '') + e.msg))); go.disabled = !r.j.valid; };
    const m = modal('بارگذاری گروهی کد ملی', h('div', {}, h('p', { class: 'mut' }, 'ستون‌ها: کد ملی، نام، واحد (دقیقاً مطابق فهرست واحد\u200cها)، نقش. می‌توانید قالب اکسل را دانلود کنید.'), field('فایل اکسل', f), field('یا متن (هر خط یک نفر)', ta), h('button', { class: 'b sec', on: { click: preview } }, 'پیش‌نمایش و بررسی'), out, go), true);
    go.addEventListener('click', async () => { const r = await api('POST', '/api/allow/bulk', payload); if (r.s !== 200) return toast(r.j.error); m.remove(); toast(`${fa(r.j.added)} کد ملی ثبت شد`); load(); });
  }
  load();
}

// ================= تحلیل و شاخص‌ها =================
async function viewAnalytics() {
  const st = { unit: S.viewUnit || S.me.unit_id, kpi: S.cat.kpis[0].code || S.cat.kpis[0], only: false }, box = h('div');
  $view.append(box);
  const ST = S.cat.statusFa;
  const kpiCode = () => typeof st.kpi === 'string' ? st.kpi : (st.kpi && st.kpi.code) || '';
  async function load() {
    clear(box); box.append(h('div', { class: 'card' }, h('p', { class: 'mut' }, 'در حال بارگذاری اطلاعات تحلیلی...')));
    const [r, insp] = await Promise.all([
      api('GET', `/api/dashboard?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`),
      api('GET', `/api/inspector-stats?period=${S.per}`)
    ]);
    clear(box);
    if (r.s !== 200) return box.append(msg('err', r.j.error));
    const d = r.j, unitName = (S.units.find(u => u.id === st.unit) || {}).name || d.unit.name;
    const kpis = (d.kpis && d.kpis.length ? d.kpis : S.cat.kpis.map(k => typeof k === 'string' ? { code: k, title: ((S.cat.report || []).find(r => r.code === k) || {}).title || k } : k));
    if (!kpis.some(k => k.code === kpiCode())) st.kpi = kpis[0] ? kpis[0].code : st.kpi;
    const kt = Object.fromEntries(kpis.map(k => [k.code, k.title]));
    const rows = d.rows.map(x => ({ ...x, v: x.kpi[kpiCode()] })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
    const good = rows.filter(x => x.v !== null && x.v >= 80).length;
    const mid = rows.filter(x => x.v !== null && x.v >= 50 && x.v < 80).length;
    const weak = rows.filter(x => x.v !== null && x.v < 50).length;

    box.append(h('div', { class: 'card' },
      h('div', { class: 'row sp' }, h('h1', {}, 'تحلیل، شاخص‌ها و اولویت مداخله — ', unitName),
        h('div', { class: 'row no-print' }, isMgrRole(S.me.role) ? cascadeSel(st.unit, v => { S.viewUnit = v; st.unit = v; load(); }) : null, periodSel(refreshView), pdfBtn('تحلیل، شاخصها و اولویت مداخله', `${unitName} — ${(S.periods.find(p => p.id === S.per) || {}).label || ''}`), h('button', { class: 'b sec sm', on: { click: () => download(`/api/export.xlsx?period=${S.per}&unit=${st.unit}${st.only ? '&approved=1' : ''}`, 'تحلیل.xlsx') } }, 'خروجی اکسل'))),
      h('p', { class: 'section-note' }, 'نمای تحلیلی برای مقایسه عملکرد واحدها، شناسایی شکاف تا هدف و تعیین اولویت مداخله بر اساس داده‌های همین دوره.'),
      h('div', { class: 'row no-print' }, h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.only, on: { change: e => { st.only = e.target.checked; load(); } } }), 'فقط واحدهای تأییدشده در محاسبه لحاظ شوند')),
      h('div', { class: 'analytics-hero' },
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(rows.length)), h('span', {}, 'واحد زیرمجموعه')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(good)), h('span', {}, 'وضعیت قوی (۸۰٪ به بالا)')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(mid)), h('span', {}, 'وضعیت متوسط (۵۰ تا ۷۹٪)')),
        h('div', { class: 'analytics-stat' }, h('b', {}, fa(weak)), h('span', {}, 'نیازمند مداخله (زیر ۵۰٪)')))));

    box.append(h('div', { class: 'card' }, h('h2', {}, 'شاخص‌های کل واحد'),
      h('p', { class: 'section-note' }, 'برای مشاهده جزئیات مقایسه‌ای، روی هر شاخص کلیک کنید.'),
      h('div', { class: 'kpi-grid' }, kpis.map(k => {
        const v = d.total[k.code], pv = d.prev ? d.prev.kpi[k.code] : null;
        const df = (pv !== null && v !== null && pv !== undefined) ? Math.round((v - pv) * 100) / 100 : null;
        const tone = v == null || v > 100 ? 'high' : v >= 80 ? 'ok' : v >= 50 ? 'mid' : 'high';
        const el = h('div', { class: 'kpi-card' + (k.code === kpiCode() ? ' on' : ''), tabindex: 0, role: 'button',
          on: { click: () => { st.kpi = k.code; load(); }, keydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.kpi = k.code; load(); } } } },
          h('div', { class: 'row sp' }, h('div', { class: 'val' }, v == null ? '—' : fa(v) + '٪'), h('span', { class: 'priority-badge ' + tone }, v == null || v > 100 ? 'نیاز به بازنگری' : v >= 80 ? 'قوی' : v >= 50 ? 'متوسط' : 'نیازمند مداخله')),
          h('div', { class: 'name' }, k.title),
          df !== null ? h('div', { class: 'delta ' + (df >= 0 ? 'up' : 'dn') }, (df >= 0 ? '▲ ' : '▼ ') + fa(Math.abs(df)) + ' درصد نسبت به دوره قبل') : h('div', { class: 'delta' }, 'داده دوره قبل برای مقایسه موجود نیست'),
          h('div', { class: 'bar' }, h('i', { style: `--v:${v == null ? 0 : Math.max(0, Math.min(100, Number(v) || 0))}%` })));
        return el;
      }))));

    if (rows.length) {
      const W = 560, BH = 28, H = Math.max(70, rows.length * BH + 14);
      const svgEl = svg('svg', { class: 'bars', direction: 'ltr', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': kt[kpiCode()] });
      const mx = Math.max(100, ...rows.map(r => Number(r.v) || 0));
      rows.forEach((r, i) => {
        const y = 8 + i * BH, w = r.v == null ? 0 : (Number(r.v) / mx) * 280;
        const col = r.v == null || r.v > 100 ? '#b91c1c' : r.v >= 80 ? '#0f8a79' : r.v >= 50 ? '#d97706' : '#dc2626';
        svgEl.append(svg('text', { x: W - 4, y: y + 16, 'text-anchor': 'end', 'font-size': 11, fill: '#17302c' }, r.name.slice(0, 28)));
        svgEl.append(svg('rect', { x: W - 110 - w, y: y + 2, width: Math.max(w, r.v == null ? 0 : 1), height: 18, rx: 4, fill: col, opacity: '0.9' }));
        svgEl.append(svg('text', { x: W - 114 - w, y: y + 16, 'text-anchor': 'end', 'font-size': 11, fill: '#5d7570' }, r.v == null ? '—' : fa(r.v) + '٪'));
      });
      box.append(h('div', { class: 'card' }, h('h2', {}, 'نمودار مقایسه‌ای — ' + (kt[kpiCode()] || '')),
        h('div', { class: 'legend' },
          h('span', {}, h('i', { style: 'background:#0f8a79' }), 'قوی (۸۰٪ به بالا)'),
          h('span', {}, h('i', { style: 'background:#d97706' }), 'متوسط (۵۰ تا ۷۹٪)'),
          h('span', {}, h('i', { style: 'background:#dc2626' }), 'نیازمند مداخله (زیر ۵۰٪)'),
          h('span', {}, h('i', { style: 'background:#9ca3af' }), 'بدون داده')),
        h('div', { class: 'chart-wrap' }, svgEl)));

      const rankTbl = h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'رتبه'), h('th', {}, 'واحد'), h('th', {}, 'وضعیت'), h('th', {}, kt[kpiCode()] || 'شاخص'), h('th', {}, 'تفسیر')));
      rows.forEach((x, i) => {
        const status = x.v == null || x.v > 100 ? 'نیاز به بازنگری' : x.v >= 80 ? 'قوی' : x.v >= 50 ? 'متوسط' : 'نیازمند مداخله';
        rankTbl.append(h('tr', {}, h('td', {}, fa(i + 1)), h('td', { class: 'l' }, x.name), h('td', {}, h('span', { class: 'st ' + x.status }, (ST[x.status] || x.status).split('—')[0])), h('td', {}, x.v == null ? '—' : fa(x.v) + '٪'), h('td', {}, status)));
      });
      box.append(h('div', { class: 'card' }, h('h2', {}, 'رتبه‌بندی واحدها'), h('p', { class: 'section-note' }, 'رتبه‌بندی بر اساس شاخص انتخاب‌شده انجام شده است؛ برای مقایسه شاخص دیگر روی کارت همان شاخص کلیک کنید.'), h('div', { class: 'scroll' }, rankTbl)));

      const cmpHead = h('tr', {}, h('th', {}, 'واحد'), kpis.map(k => h('th', {}, k.title)));
      const cmpTbl = h('table', { class: 'tbl matrix' }, cmpHead);
      d.rows.forEach(x => {
        cmpTbl.append(h('tr', {}, h('td', { class: 'l' }, x.name), kpis.map(k => {
          const v = x.kpi[k.code];
          const cls = v == null ? 'na' : v >= 80 ? 'ok' : v >= 50 ? 'mid' : 'high';
          return h('td', {}, v == null ? '—' : h('span', { class: 'priority-badge ' + cls }, fa(v) + '٪'));
        })));
      });
      box.append(h('div', { class: 'card' }, h('h2', {}, 'مقایسه همه شاخص‌ها در واحدهای زیرمجموعه'), h('p', { class: 'section-note' }, 'این جدول برای مقایسه سریع عملکرد هر واحد در تمام شاخص‌هاست.'), h('div', { class: 'scroll' }, cmpTbl)));
    } else {
      box.append(msg('info', 'برای این واحد زیرمجموعه قابل مقایسه وجود ندارد؛ شاخص‌های کل واحد و اولویت مداخله در ادامه نمایش داده شده‌اند.'));
    }

    const priorities = [];
    for (const k of kpis) {
      let val = d.total[k.code];
      let approx = false;
      if (val === null || val === undefined) {
        const vs = d.rows.map(r => r.kpi[k.code]).filter(v => v !== null && v !== undefined && !Number.isNaN(Number(v)));
        if (vs.length) { val = Math.round(vs.reduce((a, b) => a + Number(b), 0) / vs.length * 100) / 100; approx = true; }
      }
      if (val === null || val === undefined) {
        priorities.push({ code: k.code, title: k.title, val: null, gap: 100, level: 'بدون داده', action: 'داده این شاخص تکمیل نشده است؛ ابتدا ورود داده و اعتبارسنجی انجام شود.' });
      } else if (val < 80) {
        const gap = Math.round((80 - val) * 100) / 100;
        const level = val < 50 ? 'فوری' : 'مهم';
        const action = val < 50
          ? 'بازرسی هدفمند، آموزش بازرس/کارشناس، پایش هفتگی و ثبت اقدامات اصلاحی.'
          : 'پایش ماهانه، رفع موانع اجرایی و بازبینی واحدهای کم‌عملکرد.';
        priorities.push({ code: k.code, title: k.title, val, gap, level, approx, action });
      } else {
        priorities.push({ code: k.code, title: k.title, val, gap: 0, level: 'مطلوب', approx, action: 'عملکرد در وضعیت مطلوب است؛ تداوم پایش و ثبت مستند کافی است.' });
      }
    }
    priorities.sort((a, b) => (b.gap - a.gap) || ((a.val ?? -1) - (b.val ?? -1)));
    const pTbl = h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'اولویت'), h('th', {}, 'شاخص'), h('th', {}, 'وضعیت'), h('th', {}, 'مقدار فعلی'), h('th', {}, 'فاصله تا هدف ۸۰٪'), h('th', {}, 'مداخله پیشنهادی')));
    priorities.forEach((p, i) => {
      const cls = p.val == null ? 'na' : p.val >= 80 ? 'ok' : p.val < 50 ? 'high' : 'mid';
      const valTxt = p.val == null ? '—' : fa(p.val) + '٪' + (p.approx ? ' (میانگین زیرمجموعه)' : '');
      pTbl.append(h('tr', {}, h('td', {}, fa(i + 1)), h('td', { class: 'l' }, p.title), h('td', {}, h('span', { class: 'priority-badge ' + cls }, p.level)), h('td', {}, valTxt), h('td', {}, p.val == null ? '—' : fa(p.gap) + '٪'), h('td', { class: 'l' }, p.action)));
    });
    box.append(h('div', { class: 'card' }, h('h2', {}, 'اولویت مداخله و تحلیل اجرایی'),
      h('p', { class: 'section-note' }, 'اولویتها بر اساس فاصله تا هدف ۸۰ درصد مرتب شده‌اند. مقدار «میانگین زیرمجموعه» زمانی نمایش داده می‌شود که جمع کل مستقیم قابل محاسبه نباشد.'),
      h('div', { class: 'scroll' }, pTbl)));

    const weakUnits = rows.filter(x => x.v !== null && x.v < 50);
    const strongUnits = rows.filter(x => x.v !== null && x.v >= 80);
    const swCard = (title, items, tone, empty) => h('div', { style: `border:1px solid ${tone.bd};background:${tone.bg};border-radius:14px;padding:1rem;` },
      h('div', { class: 'row sp' }, h('b', { style: `color:${tone.fg}` }, title), h('span', { class: 'priority-badge ' + tone.badge }, fa(items.length) + ' واحد')),
      items.length ? h('div', { style: 'display:grid;gap:.45rem;margin-top:.75rem' }, items.map(x => h('div', { style: `display:flex;justify-content:space-between;gap:.5rem;padding:.55rem .7rem;background:#fff;border-radius:10px;border:1px solid ${tone.bd}` }, h('span', {}, x.name), h('b', { style: `color:${tone.fg}` }, fa(x.v) + '٪')))) : h('p', { class: 'mut', style: 'margin:.75rem 0 0' }, empty));
    box.append(h('div', { class: 'card' }, h('h2', {}, 'جمع‌بندی نقاط قوت و ضعف'),
      h('p', { class: 'section-note' }, 'این بخش بر اساس شاخص انتخاب‌شده تهیه شده است و برای اولویت‌بندی بازدید، آموزش و پایش استفاده می‌شود.'),
      h('div', { class: 'grid2' },
        swCard('نیازمند مداخله / نقاط ضعف', weakUnits, { bg: '#fff5f5', bd: '#fecaca', fg: '#b91c1c', badge: 'high' }, 'واحد زیر ۵۰٪ در این شاخص وجود ندارد.'),
        swCard('نقاط قوت / واحدهای الگو', strongUnits, { bg: '#f0fdf4', bd: '#bbf7d0', fg: '#166534', badge: 'ok' }, 'واحد ۸۰٪ به بالا در این شاخص وجود ندارد.'))));

    if (insp.s === 200 && insp.j.length) {
      const itbl = h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'رتبه'), h('th', {}, 'بازرس/کارشناس'), h('th', {}, 'نقش'), h('th', {}, 'تعداد خانه‌های ثبت‌شده'), h('th', {}, 'آخرین فعالیت')));
      insp.j.forEach((x, i) => itbl.append(h('tr', {}, h('td', {}, fa(i + 1)), h('td', { class: 'l' }, x.name), h('td', {}, (S.cat.roleFa || {})[x.role] || x.role), h('td', {}, fa(x.n)), h('td', {}, when(x.last)))));
      box.append(h('div', { class: 'card' }, h('h2', {}, 'عملکرد کارشناسان/بازرسان'), h('div', { class: 'scroll' }, itbl)));
    }
  }
  load();
}
// ================= مدیریت کاتالوگ (شاخص\u200cها، فرمول\u200cها، جدول\u200cها، قواعد) =================
function catalogManager(host, ct) {
  const kinds = [['indicators', 'شاخص\u200cها'], ['layout', 'چیدمان فرم'], ['report', 'گزارش\u200cها و فرمول\u200cها'], ['tables', 'جدول\u200cها و فهرست\u200cها'], ['rules', 'قواعد هشدار']];
  const st = { k: 'indicators', q: '', off: 0 }, ctl = h('div', { class: 'card' }), list = h('div', { class: 'card' });
  clear(host); host.append(ctl, list);
  const arr = () => ct[st.k] || [];
  const keyOf = (x, i) => st.k === 'layout' || st.k === 'rules' ? i : st.k === 'indicators' ? x.id : st.k === 'report' ? x.code : x.key;
  const titleOf = (x, i) => st.k === 'indicators' ? `${x.id} — ${x.title}` : st.k === 'layout' ? `${i + 1}. ${x.t === 'sec' ? 'بخش' : x.t === 'sub' ? 'زیربخش' : 'شاخص'} ${x.title || x.key || x.id || ''}` : st.k === 'report' ? `${x.code} — ${x.title}` : st.k === 'tables' ? `${x.key} — ${x.title}` : `${x.a} ← ${(x.b || []).join(' + ')}`;
  const descOf = (x) => st.k === 'indicators' ? `${x.kind === 'num' ? 'عددی' : 'متنی'} — بخش ${x.blk || '—'}` : st.k === 'layout' ? (x.blk || x.key || x.id || '') : st.k === 'report' ? (x.formula || '').slice(0, 120) : st.k === 'tables' ? `${(x.cols || []).length} ستون — ${x.sheet || 'بدون شیت'}` : 'هشدار اگر مقدار سمت چپ از جمع سمت راست بیشتر شود';
  async function reload() { const r = await api('GET', '/api/catalog/manage'); if (r.s === 200) { Object.assign(ct, r.j); draw(); } else toast(r.j.error || 'خطا'); }
  function draw() {
    clear(ctl);
    ctl.append(h('h1', {}, 'کاتالوگ و فرمول\u200cها'), h('p', { class: 'mut' }, 'اینجا تعریف شاخص\u200cها، چیدمان فرم، فرمول\u200cهای محاسباتی، جدول\u200cهای فایل ۲ و قواعد هشدار قابل ویرایش است. «بازنشانی» همه را به حالت پیش فرض سامانه برمیگرداند.'),
      h('div', { class: 'pills' }, kinds.map(([k, t]) => h('button', { class: 'pill' + (k === st.k ? ' on' : ''), on: { click: () => { st.k = k; st.off = 0; st.q = ''; draw(); } } }, `${t} (${fa((ct[k] || []).length)})`))));
    const q = h('input', { placeholder: 'جستوجو…', value: st.q, on: { change: () => { st.q = q.value; st.off = 0; draw(); } } });
    ctl.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, q), h('button', { class: 'b', on: { click: () => dlg(null) } }, '＋ ردیف جدید'),
      h('button', { class: 'b red sm', on: { click: async () => { if (!confirm('همه‌ی تغییرات کاتالوگ حذف و به حالت پیش فرض سامانه برگردد؟')) return; const r = await api('POST', '/api/catalog/reset', {}); if (r.s === 200) { toast('بازنشانی شد'); reload(); } else toast(r.j.error); } } }, 'بازنشانی کاتالوگ')));
    const all = arr(), qq = st.q.trim(), filtered = qq ? all.filter(x => titleOf(x, all.indexOf(x)).includes(qq) || JSON.stringify(x).includes(qq)) : all;
    const page = filtered.slice(st.off, st.off + 100);
    clear(list);
    list.append(h('div', { class: 'mut' }, `${fa(filtered.length)} ردیف`), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'مورد'), h('th', {}, 'توضیح'), h('th', {}, '')),
      page.map(x => {
        const i = all.indexOf(x), key = keyOf(x, i);
        return h('tr', {}, h('td', { class: 'l' }, titleOf(x, i)), h('td', { class: 'l mut' }, descOf(x)), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'b sm sec', on: { click: () => dlg(x, key) } }, 'ویرایش'), h('button', { class: 'b sm red', on: { click: async () => { if (!confirm('این ردیف حذف شود؟')) return; const r = await api('DELETE', `/api/catalog/${st.k}/${encodeURIComponent(key)}`, {}); if (r.s === 200) { toast('حذف شد'); reload(); } else toast(r.j.error); } } }, 'حذف'))));
      }))), h('div', { class: 'row' }, st.off > 0 ? h('button', { class: 'b sec sm', on: { click: () => { st.off = Math.max(0, st.off - 100); draw(); } } }, 'قبلی') : null, st.off + 100 < filtered.length ? h('button', { class: 'b sec sm', on: { click: () => { st.off += 100; draw(); } } }, 'بعدی') : null));
  }
  function dlg(item, key) {
    const inp = (v, extra = {}) => h('input', { value: item ? (v(item) ?? '') : '', ...extra }), f = {};
    const mk = (label, node) => { f[label] = node; return field(label, node); };
    const grid = h('div', { class: 'grid2' }), out = h('div');
    if (st.k === 'indicators') {
      grid.append(mk('کد', inp(x => x.id, { disabled: !!item, class: 'ltr' })), mk('عنوان', inp(x => x.title)),
        mk('نوع', h('select', {}, h('option', { value: 'num', selected: !item || item.kind === 'num' }, 'عددی'), h('option', { value: 'text', selected: item && item.kind === 'text' }, 'متنی'))),
        mk('بخش', inp(x => x.blk, { class: 'ltr' })), mk('منبع اکسل', inp(x => x.src, { class: 'ltr' })));
    } else if (st.k === 'layout') {
      grid.append(mk('نوع', h('select', {}, [['sec', 'بخش'], ['sub', 'زیربخش'], ['ind', 'شاخص']].map(([v, t]) => h('option', { value: v, selected: item && item.t === v }, t)))),
        mk('عنوان', inp(x => x.title)), mk('کد بخش', inp(x => x.blk, { class: 'ltr' })), mk('کلید زیربخش', inp(x => x.key)), mk('کد شاخص', inp(x => x.id, { class: 'ltr' })));
    } else if (st.k === 'report') {
      grid.append(mk('کد', inp(x => x.code, { disabled: !!item, class: 'ltr' })), mk('عنوان', inp(x => x.title)), mk('بخش', inp(x => x.section)),
        h('label', { class: 'chk' }, f.pct = h('input', { type: 'checkbox', checked: item && item.pct }), 'درصدی'));
      grid.append(h('div', { class: 'grow' }, field('فرمول (مثال: SUM(B1-I,B1-J)/SUM(B1-C)*100 یا R:PCT-B)', f.formula = h('textarea', { rows: 5, class: 'ltr', value: item ? item.formula || '' : '' }))));
    } else if (st.k === 'tables') {
      grid.append(mk('کلید', inp(x => x.key, { disabled: !!item, class: 'ltr' })), mk('عنوان', inp(x => x.title)), mk('نام شیت', inp(x => x.sheet)),
        h('div', { class: 'grow' }, field('ستون\u200cها (JSON)', f.cols = h('textarea', { rows: 8, class: 'ltr', value: item ? JSON.stringify(item.cols, null, 2) : '[]' }))),
        h('div', { class: 'grow' }, field('تنظیمات درونریزی (JSON)', f.import = h('textarea', { rows: 5, class: 'ltr', value: item ? JSON.stringify(item.import || {}, null, 2) : '{}' }))));
    } else {
      grid.append(h('div', { class: 'grow' }, field('شاخص هدف', f.a = h('select', {}, (ct.indicators || []).map(x => h('option', { value: x.id, selected: item && item.a === x.id }, `${x.id} — ${x.title}`))))),
        h('div', { class: 'grow' }, field('جمع شاخص\u200cها (با کاما جدا کنید)', f.b = inp(x => (x.b || []).join(', '), { class: 'ltr' }))));
    }
    const form = h('form', {}, grid, out, h('div', { class: 'row' }, h('button', { class: 'b' }, 'ذخیره')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); clear(out); let data;
      try {
        if (st.k === 'indicators') data = { id: f['کد'].value, title: f['عنوان'].value, kind: f['نوع'].value, blk: f['بخش'].value, src: f['منبع اکسل'].value };
        else if (st.k === 'layout') data = { t: f['نوع'].value, title: f['عنوان'].value, blk: f['کد بخش'].value, key: f['کلید زیربخش'].value, id: f['کد شاخص'].value };
        else if (st.k === 'report') data = { code: f['کد'].value, title: f['عنوان'].value, section: f['بخش'].value, pct: f.pct.checked, formula: f.formula.value };
        else if (st.k === 'tables') data = { key: f['کلید'].value, title: f['عنوان'].value, sheet: f['نام شیت'].value, cols: f.cols.value, import: f.import.value };
        else data = { a: f.a.value, b: f.b.value };
        const r = await api(item ? 'PUT' : 'POST', item ? `/api/catalog/${st.k}/${encodeURIComponent(key)}` : `/api/catalog/${st.k}`, { item: data });
        if (r.s !== 200) return out.append(msg('err', r.j.error || 'خطا'));
        m.remove(); toast('ذخیره شد ✓'); reload();
      } catch (err) { out.append(msg('err', err.message)); }
    });
    const m = modal('کاتالوگ — ' + (item ? 'ویرایش' : 'جدید'), h('div', {}, form), true);
  }
  draw();
}

// ================= مدیریت جامع — منوی ویژه‌ی مدیریت ستاد =================
const CTRL_SECTIONS = [
  { key: 'users', label: 'کاربران و دسترسی', icon: 'users' },
  { key: 'approvals', label: 'تأیید ارسال\u200cها', icon: 'appr' },
  { key: 'facilities', label: 'اماکن و کارگاه\u200cها', icon: 'admin' },
  { key: 'tables', label: 'جدول\u200cهای فایل ۲', icon: 'records' },
  { key: 'entries', label: 'داده\u200cهای ورود آمار', icon: 'entry' }
];
async function viewControl() {
  const box = h('div'); $view.append(box);
  if (!CTRL_SECTIONS.some(s => s.key === S.ctrlTab)) S.ctrlTab = 'users';
  const menu = h('div', { class: 'ctrl-menu' }), host = h('div');
  box.append(h('div', { class: 'card ctrl-intro' },
    h('div', { class: 'ctrl-mark' }, menuIcon('control')),
    h('div', { class: 'grow' }, h('h1', {}, 'مدیریت جامع'), menu)),
    host);
  const draw = () => {
    clear(menu);
    CTRL_SECTIONS.forEach(s => menu.append(h('button', {
      class: 'ctrl-tile' + (S.ctrlTab === s.key ? ' on' : ''),
      'aria-pressed': S.ctrlTab === s.key ? 'true' : 'false',
      on: { click: () => { S.ctrlTab = s.key; draw(); mount(); } }
    }, menuIcon(s.icon), h('span', { class: 'ctrl-txt' }, h('b', {}, s.label)))));
  };
  const mount = async () => {
    clear(host);
    if (S.ctrlTab === 'users' || S.ctrlTab === 'approvals') {
      const before = $view; $view = host;
      if (S.ctrlTab === 'users') await viewUsers(); else await viewAppr();
      if ($view === host) $view = before;
    } else if (S.ctrlTab === 'tables') {
      recordEditor({ t: (S.cat.tables[0] || {}).key, unit: S.viewUnit || S.me.unit_id, q: '', off: 0, storeKey: 'ctrl-tab' }, host);
    } else if (S.ctrlTab === 'facilities') adminFacilities(host);
    else if (S.ctrlTab === 'entries') adminEntries(host);
  };
  draw(); await mount();
}
function adminFacilities(host) {
  const st = { unit: S.viewUnit || S.me.unit_id, q: '', off: 0 }, ctl = h('div', { class: 'card' }), list = h('div', { class: 'card' });
  clear(host); host.append(ctl, list);
  const T = () => S.cat.tables.find(t => t.key === 'tashkilat') || S.cat.tables[0];
  const draw = () => {
    clear(ctl); const q = h('input', { placeholder: 'جستوجوی کارگاه…', value: st.q, on: { change: () => { st.q = q.value; st.off = 0; load(); } } });
    ctl.append(h('h1', {}, 'اماکن و کارگاه\u200cها — تأیید و ویرایش'),
      h('p', { class: 'mut' }, 'افزودن، ویرایش، حذف و تأیید کارگاه\u200cها توسط مدیریت ستاد انجام میشود. با ویرایش یک ردیف، تأیید قبلی آن لغو میگردد.'),
      h('div', { class: 'grid2' }, field('واحد (شامل زیرمجموعه)', cascadeSel(st.unit, v => { st.unit = v; st.off = 0; load(); })), field('جستجو', q)),
      h('div', { class: 'row' }, h('button', { class: 'b', on: { click: () => facDlg(null) } }, '＋ کارگاه جدید')));
  };
  async function load() {
    clear(list);
    const r = await api('GET', `/api/admin/facilities?unit=${st.unit}&q=${encodeURIComponent(st.q)}&offset=${st.off}`);
    if (r.s !== 200) return list.append(msg('err', r.j.error));
    const tbl = h('table', { class: 'tbl' });
    tbl.append(h('tr', {}, ['واحد', 'نام کارگاه', 'نوع فعالیت', 'بعد کارگری', 'کارشناس', 'تأیید', ''].map(x => h('th', {}, x))));
    for (const x of r.j.rows) {
      const act = h('div', { class: 'row' },
        h('button', { class: 'b sm' + (x.approved ? ' red' : ''), on: { click: async () => { const z = await api('POST', `/api/admin/facilities/${x.id}/approve`, { approved: !x.approved }); if (z.s === 200) { toast(x.approved ? 'تأیید لغو شد' : 'تأیید شد ✓'); load(); } else toast(z.j.error); } } }, x.approved ? 'لغو تأیید' : 'تأیید'),
        h('button', { class: 'b sm sec', on: { click: () => facDlg(x) } }, 'ویرایش'),
        h('button', { class: 'b sm red', on: { click: async () => { if (!confirm('این کارگاه حذف شود؟')) return; const z = await api('DELETE', '/api/records/' + x.id); if (z.s === 200) { toast('حذف شد'); load(); } else toast(z.j.error); } } }, 'حذف'));
      tbl.append(h('tr', {}, h('td', {}, x.unit_name), h('td', { class: 'l' }, x.data.c1 || '—'), h('td', { class: 'l' }, x.data.c3 || '—'),
        h('td', {}, x.data.c4 || '—'), h('td', {}, x.data.c11 || '—'),
        h('td', {}, x.approved ? h('span', { class: 'st approved' }, 'تأییدشده') : h('span', { class: 'st draft' }, 'در انتظار')), h('td', {}, act)));
    }
    const pager = h('div', { class: 'row' },
      st.off > 0 ? h('button', { class: 'b sec sm', on: { click: () => { st.off = Math.max(0, st.off - 100); load(); } } }, 'قبلی') : null,
      st.off + 100 < r.j.total ? h('button', { class: 'b sec sm', on: { click: () => { st.off += 100; load(); } } }, 'بعدی') : null);
    list.append(h('div', { class: 'mut' }, `${fa(r.j.total)} کارگاه`), h('div', { class: 'scroll' }, tbl), pager);
  }
  function facDlg(rec) {
    const t = T(), inputs = {}, out = h('div'), groups = [...new Set(t.cols.map(c => c.group))];
    const unitPick = !rec ? unitPicker(st.unit) : null, form = h('form');
    for (const g of groups) {
      const cs = t.cols.filter(c => c.group === g), grid = h('div', { class: 'grid2' });
      for (const c of cs) {
        const v = rec ? rec.data[c.k] : undefined; let el;
        if (c.type === 'list') el = h('select', {}, h('option', { value: '' }, '—'), c.options.map(o => h('option', { value: o[0], selected: v === o[0] }, o[1])));
        else el = h('input', { value: v ?? '' });
        inputs[c.k] = el; grid.append(field(c.label, el));
      }
      form.append(g ? h('details', { class: 'sub', open: groups.length <= 2 || groups.indexOf(g) < 1 }, h('summary', {}, g), grid) : grid);
    }
    const body = () => { const d = {}; for (const c of t.cols) { const v = en(inputs[c.k].value).trim(); if (v !== '') d[c.k] = v; } return d; };
    form.append(out, h('div', { class: 'row' }, h('button', { class: 'b', type: 'submit' }, 'ذخیره')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); clear(out); const d = body();
      const z = rec ? await api('PUT', '/api/records/' + rec.id, { data: d }) : await api('POST', '/api/records', { table: t.key, unit_id: unitPick ? unitPick.get() : st.unit, data: d });
      if (z.s !== 200) return out.append(msg('err', z.j.error)); m.remove(); toast('ذخیره شد ✓'); load();
    });
    const m = modal('کارگاه' + (rec ? ' — ویرایش' : ' — جدید'), h('div', {}, unitPick ? field('واحد', unitPick.el) : null, form), true);
  }
  draw(); load();
}
function adminEntries(host) {
  const st = { unit: S.viewUnit || S.me.unit_id, per: S.per }, ctl = h('div', { class: 'card' }), list = h('div', { class: 'card' });
  clear(host); host.append(ctl, list);
  const draw = () => {
    clear(ctl);
    ctl.append(h('h1', {}, 'داده\u200cهای ورود آمار — ویرایش و حذف توسط مدیریت ستاد'),
      h('p', { class: 'mut' }, 'مدیریت ستاد می\u200cتواند حتی داده\u200cهای ارسال\u200cشده یا تأیید\u200cشده را اصلاح یا حذف کند. هر تغییر در تاریخچه ورود آمار ثبت می\u200cشود.'),
      h('div', { class: 'grid2' }, field('واحد (شامل زیرمجموعه)', cascadeSel(st.unit, v => { S.viewUnit = v; st.unit = v; load(); })), field('دوره', periodSel(() => { st.per = S.per; load(); }))));
  };
  async function load() {
    clear(list);
    const r = await api('GET', `/api/admin/entries?period=${st.per}&unit=${st.unit}`);
    if (r.s !== 200) return list.append(msg('err', r.j.error));
    const V = r.j.values || {}, ST = S.cat.statusFa;
    const rows = Object.entries(V).filter(([k]) => IND[k]).sort((a, b) => S.cat.indicators.findIndex(x => x.id === a[0]) - S.cat.indicators.findIndex(x => x.id === b[0]));
    const tbl = h('table', { class: 'tbl' });
    tbl.append(h('tr', {}, ['کد', 'شاخص', 'مقدار', ''].map(x => h('th', {}, x))));
    for (const [k, v] of rows) {
      const inp = h('input', { class: 'ltr', value: v, style: 'width:120px' });
      const act = h('div', { class: 'row' },
        h('button', { class: 'b sm', on: { click: async () => { const z = await api('PUT', '/api/admin/entries', { period: st.per, unit: st.unit, ind: k, value: inp.value }); if (z.s === 200) { toast('ذخیره شد ✓'); load(); } else toast(z.j.error); } } }, 'ذخیره'),
        h('button', { class: 'b sm red', on: { click: async () => { if (!confirm('این مقدار حذف شود؟')) return; const z = await api('DELETE', '/api/admin/entries', { period: st.per, unit: st.unit, ind: k }); if (z.s === 200) { toast('حذف شد'); load(); } else toast(z.j.error); } } }, 'حذف'));
      tbl.append(h('tr', {}, h('td', {}, k), h('td', { class: 'l' }, IND[k].title), h('td', {}, inp), h('td', {}, act)));
    }
    list.append(h('div', { class: 'row' }, h('span', { class: 'st ' + (r.j.status || 'draft') }, (ST[r.j.status || 'draft'] || '').split('—')[0]), h('span', { class: 'mut' }, `${fa(rows.length)} شاخص پرشده`)), h('div', { class: 'scroll' }, tbl));
  }
  draw(); load();
}
// ================= مدیریت ستاد =================
async function viewAdmin() {
  const box = h('div'); $view.append(box);
  async function load() {
    const [pf, au, ct] = await Promise.all([api('GET', '/api/profile/all'), api('GET', '/api/audit'), api('GET', '/api/catalog/manage')]); clear(box);
    // دوره‌ها
    const lab = h('input', { placeholder: 'مثلاً: ۱۴۰۵ — سه‌ماهه‌ی دوم' });
    box.append(h('div', { class: 'card' }, h('h1', {}, 'دوره‌های آماری'), h('table', { class: 'tbl' }, S.periods.map(p => h('tr', {}, h('td', { class: 'l' }, p.label), h('td', {}, p.status === 'open' ? 'باز' : 'بسته'), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'b sm sec', on: { click: async () => { await api('POST', `/api/periods/${p.id}/status`, { status: p.status === 'open' ? 'closed' : 'open' }); await enter(); } } }, p.status === 'open' ? 'بستن' : 'بازکردن'), h('button', { class: 'b sm sec', on: { click: async () => { const nl = prompt('عنوان جدید:', p.label); if (!nl) return; const r = await api('PUT', `/api/periods/${p.id}`, { label: nl }); if (r.s === 200) await enter(); else toast(r.j.error); } } }, 'ویرایش'), h('button', { class: 'b sm red', on: { click: async () => { if (!confirm('این دوره و تمام داده‌های آن حذف شود؟')) return; const r = await api('DELETE', `/api/periods/${p.id}`); if (r.s === 200) await enter(); else toast(r.j.error); } } }, 'حذف')))))),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, lab), h('button', { class: 'b', on: { click: async () => { const r = await api('POST', '/api/periods', { label: lab.value }); if (r.s === 200) { await enter(); } else toast(r.j.error); } } }, 'دوره‌ی جدید'))));
    // پروفایل فرم
    const off = new Set((pf.j || []).map(x => x.unit_type + '|' + x.sub_key)), types = [['country', 'کشور'], ['university', 'دانشگاه'], ['county', 'شهرستان'], ['center', 'مرکز خدمات'], ['base', 'پایگاه'], ['house', 'خانه بهداشت']], chg = {};
    const prof = h('div', { class: 'card' }, h('h1', {}, 'فرم کوتاه برای هر سطح'), h('p', { class: 'mut' }, 'تیک = این بخش در فرم آن سطح نمایش داده شود. بخش‌های نبسته بدون حذف داده فقط پنهان می‌شوند (مثلاً مرکز خدمات جامع روستایی فقط ردیف‌های مرتبط را ببیند).'));
    for (const b of BLOCKS) { const d = h('details', { class: 'sub' }, h('summary', {}, b.title));
      const t = h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'بخش'), types.map(x => h('th', {}, x[1]))));
      for (const s of b.subs) t.append(h('tr', {}, h('td', { class: 'l' }, s.title), types.map(([ty]) => { const k = ty + '|' + s.key; const c = h('input', { type: 'checkbox', checked: !off.has(k) }); c.addEventListener('change', () => { chg[k] = [ty, s.key, c.checked]; }); return h('td', {}, c); })));
      d.append(t); prof.append(d); }
    prof.append(h('button', { class: 'b', on: { click: async () => { for (const [ty] of types) { const hide = [], show = []; for (const [t2, k, on] of Object.values(chg)) if (t2 === ty) (on ? show : hide).push(k); if (hide.length || show.length) await api('POST', '/api/profile', { unit_type: ty, hide, show }); } toast('ذخیره شد'); load(); } } }, 'ذخیره‌ی پروفایل‌ها'));
    box.append(prof);
    // کاتالوگ، فرمول\u200cها و قواعد
    const catHost = h('div'); box.append(catHost);
    if (ct.s === 200) catalogManager(catHost, ct.j); else catHost.append(msg('err', ct.j.error || 'خطا در خواندن کاتالوگ'));
    // واحد\u200cها
    const nm = h('input', { placeholder: 'نام واحد جدید' });
    const searchInp = h('input', { placeholder: 'جست‌وجوی واحد (دانشگاه/شهرستان/مرکز/...)...', style: 'width:100%' });
    const par = unitSel(S.me.unit_id, () => { }, (u) => u.type !== 'house');
    searchInp.addEventListener('input', () => {
      const q = searchInp.value.trim();
      const filtered = S.units.filter(u => u.type !== 'house' && (!q || u.name.includes(q)));
      par.innerHTML = '';
      filtered.forEach(u => { const o = h('option', { value: u.id }, '— '.repeat(depth0(u.id)) + u.name); par.append(o); });
      if (filtered.length) par.value = filtered[0].id;
    });
    box.append(h('div', { class: 'card' }, h('h1', {}, 'ساختار واحد\u200cها'), h('p', { class: 'mut' }, `${fa(S.units.length)} واحد تعریف شده است. (برای افزودن مرکز/پایگاه/خانه‌ی بهداشت، واحد والد را انتخاب کنید؛ نوع واحد به‌صورت خودکار تعیین می‌شود.)`), field('جست‌وجو', searchInp), h('div', { class: 'grid2' }, field('زیرمجموعه‌ی', par), field('نام واحد جدید', nm)),
      h('div', { class: 'row' }, h('button', { class: 'b', on: { click: async () => { const r = await api('POST', '/api/units', { parent_id: +par.value, name: nm.value }); if (r.s === 200) { const u = await api('GET', '/api/units'); S.units = u.j; load(); } else toast(r.j.error); } } }, 'افزودن واحد'),
        h('button', { class: 'b sec sm', on: { click: async () => { const cur = S.units.find(u => u.id === +par.value); const nn = prompt('نام جدید واحد:', cur ? cur.name : ''); if (!nn) return; const r = await api('POST', '/api/units/' + par.value + '/rename', { name: nn }); if (r.s === 200) { const u = await api('GET', '/api/units'); S.units = u.j; load(); } else toast(r.j.error); } } }, 'تغییر نام واحد'),
        h('button', { class: 'b red sm', on: { click: async () => { if (!confirm('این واحد و تمام زیرمجموعه‌های آن حذف شوند؟ کاربران و دعوت\u200cهای زیرمجموعه به واحد بالادست منتقل میشوند.')) return; const r = await api('DELETE', '/api/units/' + par.value); if (r.s === 200) { const u = await api('GET', '/api/units'); S.units = u.j; load(); } else toast(r.j.error); } } }, 'حذف واحد انتخاب‌شده'))));
    // فایل ۲
    const f = h('input', { type: 'file', accept: '.xlsx' }), o2 = h('div'), ap = h('button', { class: 'b', disabled: true }, 'درون‌ریزی نهایی'); let data = null;
    f.addEventListener('change', async () => { clear(o2); ap.disabled = true; if (!f.files[0]) return; data = await b64(f.files[0]); const r = await api('POST', '/api/import/file2', { data, dry: true }); if (r.s !== 200) return o2.append(msg('err', r.j.error));
      o2.append(h('table', { class: 'tbl' }, Object.entries(r.j.tables).map(([k, v]) => h('tr', {}, h('td', { class: 'l' }, k), h('td', {}, fa(v))))), r.j.unmatched.length ? msg('warn', `${fa(r.j.unmatched.length)} ردیف با نام شهرستان نامطابق نادیده گرفته می‌شود.`) : null, r.j.missingSheets.length ? msg('warn', 'شیت‌های یافت‌نشده: ' + r.j.missingSheets.join('، ')) : null); ap.disabled = !r.j.total; });
    ap.addEventListener('click', async () => { ap.disabled = true; const r = await api('POST', '/api/import/file2', { data }); if (r.s === 200) { toast(`${fa(r.j.total)} ردیف وارد شد`); clear(o2); } else toast(r.j.error); });
    box.append(h('div', { class: 'card' }, h('h1', {}, 'درون‌ریزی «فایل ۲» (فهرست‌ها و جدول‌های قدیمی)'), h('p', { class: 'mut' }, 'فایل اکسل اصلی (استان ۲) را بدهید. ردیف‌های قبلاً درون‌ریزی‌شده جایگزین می‌شوند و تکرار نمی‌شوند؛ ردیف‌هایی که دستی ثبت شده‌اند دست‌نخورده می‌مانند.'), field('فایل', f), o2, ap));
    // ممیزی
    box.append(h('div', { class: 'card' }, h('h1', {}, 'گزارش حسابرسی (زنجیره‌ی درهم)'), au.s === 200 ? [msg(au.j.verify && au.j.verify.ok !== false ? 'ok' : 'err', au.j.verify && au.j.verify.ok !== false ? 'یکپارچگی زنجیره‌ی حسابرسی تأیید شد.' : 'هشدار: زنجیره‌ی حسابرسی دست‌کاری شده است! ' + JSON.stringify(au.j.verify)), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('tr', {}, ['زمان', 'کاربر', 'عمل', 'جزئیات', 'IP'].map(x => h('th', {}, x))), au.j.rows.map(x => h('tr', {}, h('td', {}, when(x.ts)), h('td', {}, x.full_name || '—'), h('td', {}, x.action), h('td', { class: 'ltr' }, (x.detail || '').slice(0, 80)), h('td', { class: 'ltr' }, x.ip)))))] : null));
  }
  load();
}
boot();
