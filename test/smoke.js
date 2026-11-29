'use strict';
const path = require('node:path'), fs = require('node:fs'), cp = require('node:child_process'), assert = require('node:assert');
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'amar-')); process.env.DB_FILE = path.join(tmp, 't.db'); process.env.ALLOW_DEV_SECRET = '1'; process.env.COOKIE_SECURE = '0';
const run = (f, ...a) => cp.execFileSync('node', ['--no-warnings', path.join(__dirname, '..', 'scripts', f), ...a], { env: process.env, encoding: 'utf8' });
const L = require('../lib'), X = require('../xlsx');
const mkNid = (base) => { let s = 0; for (let i = 0; i < 9; i++) s += (+base[i]) * (10 - i); const r = s % 11; return base + (r < 2 ? r : 11 - r); };
const N = { root: '9387140172', mgr: mkNid('123456781'), exA: mkNid('223456782'), exB: mkNid('323456783'), exC: mkNid('423456784'), exD: mkNid('523456785'), bad: '1234567890' };
for (const k of Object.keys(N)) if (k !== 'bad') assert(L.validNid(N[k]), k);
assert(!L.validNid(N.bad));
const out = run('create-root.js', N.root, 'مدیریت ستاد', 'root@umsu.ac.ir');
const rootPw = out.match(/رمز موقت.*?: (\S+)/)[1], rootSecret = out.match(/کلید احراز.*?: (\S+)/)[1];
console.log(run('seed-urmia.js').trim());
const { server } = require('../server');
let base;
const code = (secret, d = 0) => L.totpAt(secret, Math.floor(Date.now() / 30000) + d);
function client() { let cookie = '', csrf = '';
  return { async call(m, u, b, noCsrf) { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', 'x-csrf': noCsrf ? '' : csrf, cookie }, body: b ? JSON.stringify(b) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const ct = r.headers.get('content-type') || ''; let j;
      if (ct.includes('json')) j = await r.json(); else j = Buffer.from(await r.arrayBuffer()); return { s: r.status, j }; },
    setCsrf(c) { csrf = c; } }; }
async function login(cl, nid, pw, secret, d) { const r = await cl.call('POST', '/api/login', { nid, password: pw, code: code(secret, d) }, true); assert.equal(r.s, 200, JSON.stringify(r.j)); const me = await cl.call('GET', '/api/me'); cl.setCsrf(me.j.csrf); return me.j.user; }
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  const root = client(); let r;
  r = await root.call('POST', '/api/login', { nid: N.root, password: 'wrong-password-1', code: code(rootSecret) }, true); assert.equal(r.s, 401);
  await login(root, N.root, rootPw, rootSecret, 0);
  r = await root.call('POST', '/api/periods', { label: 'x' }, true); assert.equal(r.s, 403, 'csrf');
  assert.equal((await root.call('POST', '/api/periods', { label: 'شش‌ماهه اول ۱۴۰۵' })).s, 200);
  const units = (await root.call('GET', '/api/units')).j; assert.equal(units.length, 20);
  const county = (n) => units.find(u => u.name === n), university = units.find(u => u.parent_id === null);
  // ----- واحدها: افزودن، تغییر نام، حذف
  r = await root.call('POST', '/api/units', { parent_id: university.id, name: 'واحد آزمون CRUD' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  const tmpUnit = r.j.id;
  assert.equal((await root.call('POST', `/api/units/${tmpUnit}/rename`, { name: 'واحد آزمون ویرایش' })).s, 200);
  assert((await root.call('GET', '/api/units')).j.some(u => u.name === 'واحد آزمون ویرایش'));
  assert.equal((await root.call('DELETE', `/api/units/${tmpUnit}`)).s, 200);
  // ----- بارگذاری گروهی کدملی
  const csv = [`کد ملی,نام,واحد,نقش`, `${N.mgr},مسئول مهاباد,مهاباد,مسئول`, `${N.exA},کارشناس مهاباد,مهاباد,کارشناس`, `${N.exB},کارشناس اشنویه,شهرستان اشنویه,کارشناس`, `${N.bad},بد,ارومیه,کارشناس`, `${N.exC},ناشناس,قم,کارشناس`].join('\n');
  r = await root.call('POST', '/api/allow/bulk', { csv, dry: true }); assert.equal(r.s, 200); assert.equal(r.j.valid, 3); assert.equal(r.j.errors.length, 2);
  r = await root.call('POST', '/api/allow/bulk', { csv }); assert.equal(r.j.added, 3);
  const xl = X.build([{ name: 'فهرست مجاز', rows: [['کد ملی', 'نام', 'واحد', 'نقش'], [N.exC, 'کارشناس ارومیه', 'ارومیه', 'کارشناس']] }]);
  r = await root.call('POST', '/api/allow/bulk', { data: xl.toString('base64') }); assert.equal(r.j.added, 1, JSON.stringify(r.j));
  assert.equal((await root.call('GET', '/api/allow/template.xlsx')).s, 200);
  const allowRows = (await root.call('GET', '/api/allow')).j, alTarget = allowRows.find(a => a.note === 'کارشناس ارومیه');
  assert(alTarget, 'allow row for edit');
  r = await root.call('PUT', `/api/allow/${alTarget.id}`, { unit_id: alTarget.unit_id, role: 'expert_ohs', note: 'کارشناس ارومیه — ویرایش' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await root.call('GET', '/api/allow')).j.find(a => a.id === alTarget.id).note, 'کارشناس ارومیه — ویرایش');
  // ----- ثبت‌نام
  const reg = {};
  for (const [k, nm, em] of [['mgr', 'مسئول مهاباد', 'm@umsu.ac.ir'], ['exA', 'کارشناس مهاباد', 'a@umsu.ac.ir'], ['exB', 'کارشناس اشنویه', 'b@umsu.ac.ir'], ['exC', 'کارشناس ارومیه', 'c@umsu.ac.ir']]) {
    const cl = client(); const x = await cl.call('POST', '/api/register', { nid: N[k], full_name: nm, email: em, password: 'Abcdefghij12' }, true); assert.equal(x.s, 200, JSON.stringify(x.j));
    reg[k] = { cl, secret: x.j.totp_secret };
  }
  assert.equal((await client().call('POST', '/api/register', { nid: N.root, full_name: 'x', email: 'a@x.ac.ir', password: 'Abcdefghij12' }, true)).s, 400);
  assert.equal((await client().call('POST', '/api/register', { nid: N.exA, full_name: 'x', email: 'a@gmail.com', password: 'Abcdefghij12' }, true)).s, 400);
  for (const k of ['mgr', 'exA', 'exB', 'exC']) {
    r = await reg[k].cl.call('POST', '/api/register/verify', { nid: N[k], password: 'Abcdefghij12', code: code(reg[k].secret, -1) }, true); assert.equal(r.s, 200);
  }
  r = await reg.exA.cl.call('POST', '/api/register/verify', { nid: N.exA, password: 'Abcdefghij12', code: code(reg.exA.secret, -1) }, true); assert.equal(r.s, 401, 'replay');
  r = await reg.exA.cl.call('POST', '/api/login', { nid: N.exA, password: 'Abcdefghij12', code: code(reg.exA.secret, 0) }, true); assert.equal(r.s, 403, 'pending');
  assert.equal((await root.call('GET', '/api/inbox')).j.pendingUsers, 4);
  const users = (await root.call('GET', '/api/users')).j;
  for (const u of users.filter(u => u.status === 'pending')) assert.equal((await root.call('POST', `/api/users/${u.id}/status`, { status: 'active' })).s, 200);
  // ----- کاربران: افزودن، ویرایش، حذف
  r = await root.call('POST', '/api/users', { nid: N.exD, full_name: 'کاربر تست', email: 'd@umsu.ac.ir', phone: '09120000009', unit_id: county('مهاباد').id, role: 'expert_ohs', password: 'Abcdefghij12', status: 'pending' });
  assert.equal(r.s, 200, JSON.stringify(r.j)); const newUid = r.j.id; assert(r.j.totp_secret);
  r = await root.call('PUT', `/api/users/${newUid}`, { full_name: 'کاربر تست ویرایش', unit_id: county('مهاباد').id, role: 'expert_ohs', status: 'suspended' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert((await root.call('GET', '/api/users')).j.some(u => u.id === newUid && u.full_name === 'کاربر تست ویرایش'));
  assert.equal((await root.call('DELETE', `/api/users/${newUid}`)).s, 200);
  assert(!(await root.call('GET', '/api/users')).j.some(u => u.id === newUid));
  // ----- ورود آمار
  const exA = client(); await login(exA, N.exA, 'Abcdefghij12', reg.exA.secret, 1);
  const per = (await exA.call('GET', '/api/periods')).j[0].id;
  const put = (cl, ind, v) => cl.call('PUT', '/api/entries', { period: per, ind, value: v });
  for (const [k, v] of Object.entries({ 'B1-C': 10, 'B1-D': 20, 'B1-E': 30, 'B1-F': 5, 'B1-G': 5, 'B1-I': 7, 'B1-J': 8, 'B1-K': 9, 'B1-L': 1, 'B1-M': 0 })) assert.equal((await put(exA, k, v)).s, 200);
  assert.equal((await put(exA, 'B1-C', '-5')).s, 400); assert.equal((await put(exA, 'B1-C', 'abc')).s, 400); assert.equal((await put(exA, 'NOPE', 1)).s, 400);
  assert.equal((await put(exA, 'B1-D', '۲۰')).s, 200, 'persian digits');
  r = await exA.call('GET', `/api/history?period=${per}&ind=B1-D`); assert(r.j.length >= 1);
  assert.equal((await put(exA, 'B1-P', 99)).s, 200);                               // بازرسی‌شده (O..T) > شناسایی‌شده → هشدار
  r = await exA.call('GET', `/api/alerts?period=${per}`); assert.equal(r.s, 200, JSON.stringify(r.j)); assert(r.j.alerts.some(a => a.type === 'rule' && a.unit_id === county('مهاباد').id), 'rule alert appears');
  assert((await exA.call('GET', '/api/inbox')).j.alertErrors >= 1, 'inbox alarm count');
  r = await exA.call('POST', '/api/entries/batch', { items: [{ period: per, ind: 'B1-Q', value: 3 }, { period: per, ind: 'ZZ', value: 1 }] }); assert.equal(r.j.results[0], null); assert(r.j.results[1]);
  r = await exA.call('DELETE', '/api/entries', { period: per, ind: 'B1-Q', unit: county('مهاباد').id }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.deleted, true);
  assert.equal((await exA.call('GET', `/api/entries?period=${per}&unit=${county('مهاباد').id}`)).j.values['B1-Q'], undefined);
  assert.equal((await exA.call('GET', `/api/entries?period=${per}&unit=${county('اشنویه').id}`)).s, 403);
  assert.equal((await exA.call('GET', '/api/users')).s, 403); assert.equal((await exA.call('GET', `/api/approvals?period=${per}`)).s, 403); assert.equal((await exA.call('GET', `/api/dashboard?period=${per}`)).s, 403);
  // ----- ارسال و تأیید
  const cat = (await exA.call('GET', '/api/catalog')).j;
  const confAll = {}; for (const i of cat.indicators) confAll[i.blk] = true; for (const t of cat.tables) confAll['TX-' + t.key] = true;
  r = await exA.call('POST', '/api/submit', { period: per }); assert.equal(r.s, 400, 'missing confirmations');
  assert.equal((await exA.call('POST', '/api/submit/confirmations', { period: per, confirmations: confAll })).s, 200);
  r = await exA.call('POST', '/api/submit', { period: per }); assert.equal(r.s, 409); assert(r.j.warnings.length >= 1);
  assert.equal((await put(exA, 'B1-P', 5)).s, 200, 'fix warning before submit');
  r = await exA.call('GET', `/api/alerts?period=${per}`); assert(!r.j.alerts.some(a => a.type === 'rule' && a.unit_id === county('مهاباد').id), 'rule alert cleared');
  r = await exA.call('POST', '/api/submit', { period: per }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await put(exA, 'B1-C', 11)).s, 400, 'locked after submit');
  // ----- درخواست اصلاح آمار ارسالشده
  const mhId = county('مهاباد').id;
  r = await exA.call('POST', '/api/submit/request-edit', { period: per, note: 'تعداد بازرسیها اشتباه است' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  r = await exA.call('GET', `/api/entries?period=${per}&unit=${mhId}`); assert.equal(r.j.submission.edit_requested, 1); assert.equal(r.j.submission.edit_note, 'تعداد بازرسیها اشتباه است');
  assert.equal((await exA.call('POST', '/api/submit/request-edit', { period: per })).s, 400, 'duplicate edit request');
  assert.equal((await exA.call('POST', '/api/submit/request-edit', { period: per, unit: county('اشنویه').id })).s, 403, 'cannot request for another unit');
  r = await root.call('GET', `/api/approvals?period=${per}`); assert.equal(r.j.find(x => x.unit_id === mhId).edit_requested, 1);
  assert((await root.call('GET', `/api/alerts?period=${per}`)).j.alerts.some(a => a.type === 'edit_request'), 'edit request alert');
  assert((await root.call('GET', '/api/inbox')).j.pendingEditRequests >= 1);
  r = await exA.call('POST', '/api/submit/cancel-edit-request', { period: per }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await exA.call('GET', `/api/entries?period=${per}&unit=${mhId}`)).j.submission.edit_requested, 0);
  r = await root.call('GET', `/api/approvals?period=${per}`); const mah = r.j.find(x => x.name === 'مهاباد'); assert.equal(mah.status, 'submitted'); assert(mah.warnings >= 0);
  assert.equal((await root.call('GET', '/api/inbox')).j.pendingApprovals, 1);
  const mgr = client(); await login(mgr, N.mgr, 'Abcdefghij12', reg.mgr.secret, 1);
  assert.equal((await mgr.call('GET', '/api/users')).s, 403, 'mgr cannot list users');
  assert.equal((await mgr.call('POST', '/api/users', { nid: '0012345670', full_name: 'x', email: 'x@umsu.ac.ir', phone: '09120000000', unit_id: county('مهاباد').id, role: 'expert_ohs', password: 'Abcdefghij12' })).s, 403, 'mgr cannot add user');
  const exUid = users.find(u => u.nid_last4 === N.exA.slice(-4)).id;
  assert.equal((await mgr.call('DELETE', `/api/users/${exUid}`)).s, 403, 'mgr cannot delete user');
  assert.equal((await mgr.call('GET', '/api/allow')).s, 403, 'mgr cannot list allow');
  assert.equal((await mgr.call('POST', '/api/allow', { nid: '0012345670', unit_id: county('مهاباد').id, role: 'expert_ohs' })).s, 403, 'mgr cannot add allow');
  assert.equal((await mgr.call('POST', '/api/allow/bulk', { csv: '0012345670,تست,مهاباد,کارشناس' })).s, 403, 'mgr cannot bulk allow');
  assert.equal((await mgr.call('GET', '/api/allow/template.xlsx')).s, 403, 'mgr cannot get allow template');
  assert.equal((await mgr.call('GET', '/api/imported-experts')).s, 403, 'mgr cannot list imported experts');
  assert.equal((await mgr.call('POST', '/api/imported-experts', { full_name: 'x', unit_id: county('مهاباد').id, role: 'expert_ohs' })).s, 403, 'mgr cannot add imported expert');
  assert.equal((await mgr.call('POST', '/api/units', { parent_id: county('مهاباد').id, name: 'تست' })).s, 403, 'mgr cannot add unit');
  r = await mgr.call('POST', '/api/approvals/decide', { period: per, unit: county('مهاباد').id, action: 'approve' }); assert.equal(r.s, 403, 'manager cannot approve own unit');
  r = await root.call('POST', '/api/approvals/decide', { period: per, unit: county('مهاباد').id, action: 'return' }); assert.equal(r.s, 400, 'note required');
  r = await root.call('POST', '/api/approvals/decide', { period: per, unit: county('مهاباد').id, action: 'return', note: 'عدد کارگاههای بازرسیشده را بررسی کنید' }); assert.equal(r.s, 200);
  assert.equal((await exA.call('GET', `/api/entries?period=${per}&unit=${mhId}`)).j.submission.edit_requested, 0, 'return clears edit request');
  assert.equal((await exA.call('GET', '/api/inbox')).j.returned, 1);
  assert.equal((await put(exA, 'B1-P', 5)).s, 200, 'editable after return');
  assert.equal((await exA.call('POST', '/api/submit/confirmations', { period: per, confirmations: confAll })).s, 200);
  r = await exA.call('POST', '/api/submit', { period: per }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await root.call('POST', '/api/approvals/decide', { period: per, unit: county('مهاباد').id, action: 'approve' })).s, 200);
  assert.equal((await put(exA, 'B1-C', 12)).s, 400, 'approved = locked');
  // ----- مدیریت جامع: دسترسی/root و ویرایش دادههای قفلشده و تأیید کارگاهها
  for (const [cl, nm] of [[exA, 'expert'], [mgr, 'manager']]) {
    assert.equal((await cl.call('GET', `/api/admin/entries?period=${per}&unit=${mhId}`)).s, 403, nm + ' admin entries read');
    assert.equal((await cl.call('PUT', '/api/admin/entries', { period: per, unit: mhId, ind: 'B1-Q', value: 1 })).s, 403, nm + ' admin entries edit');
    assert.equal((await cl.call('DELETE', '/api/admin/entries', { period: per, unit: mhId, ind: 'B1-Q' })).s, 403, nm + ' admin entries delete');
    assert.equal((await cl.call('GET', `/api/admin/facilities?unit=${mhId}`)).s, 403, nm + ' admin facilities read');
  }
  r = await root.call('GET', `/api/admin/entries?period=${per}&unit=${mhId}`); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.status, 'approved'); assert.equal(r.j.values['B1-C'], '10');
  assert.equal((await root.call('PUT', '/api/admin/entries', { period: per, unit: mhId, ind: 'B1-Q', value: 7 })).s, 200);
  assert.equal((await root.call('GET', `/api/entries?period=${per}&unit=${mhId}`)).j.values['B1-Q'], '7', 'admin override on locked entry');
  r = await root.call('DELETE', '/api/admin/entries', { period: per, unit: mhId, ind: 'B1-Q' }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.deleted, true);
  assert.equal((await root.call('GET', `/api/entries?period=${per}&unit=${mhId}`)).j.values['B1-Q'], undefined);
  r = await root.call('GET', '/api/audit'); assert(r.j.rows.some(x => x.action === 'admin_entry_edit')); assert(r.j.rows.some(x => x.action === 'admin_entry_del'));
  r = await root.call('POST', '/api/records', { table: 'tashkilat', unit_id: mhId, data: { c1: 'کارگاه تست ستاد', c2: 'تهران', c3: 'خدمات', c4: '20-49 نفر', c11: 'کارشناس تست' } });
  assert.equal(r.s, 200, JSON.stringify(r.j)); const facId = r.j.id;
  const facList = async (q) => (await root.call('GET', `/api/admin/facilities?unit=${mhId}&q=${encodeURIComponent(q)}`)).j;
  r = await facList('کارگاه تست ستاد'); assert.equal(r.rows.length, 1); assert.equal(r.rows[0].id, facId); assert.equal(r.rows[0].approved, false);
  assert.equal((await root.call('POST', `/api/admin/facilities/${facId}/approve`, { approved: true })).s, 200);
  r = await facList('کارگاه تست ستاد'); assert.equal(r.rows[0].approved, true); assert(r.rows[0].approved_at);
  assert.equal((await root.call('PUT', `/api/records/${facId}`, { data: { c1: 'کارگاه تست ستاد — ویرایش', c3: 'خدمات', c4: '20-49 نفر' } })).s, 200);
  r = await facList('کارگاه تست ستاد — ویرایش'); assert.equal(r.rows[0].approved, false, 'edit clears facility approval');
  assert.equal((await root.call('POST', `/api/admin/facilities/${facId}/approve`, { approved: true })).s, 200);
  r = await root.call('POST', `/api/admin/facilities/${facId}/approve`, { approved: false }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.approved, false);
  r = await root.call('GET', '/api/audit'); assert(r.j.rows.some(x => x.action === 'facility_approve')); assert(r.j.rows.some(x => x.action === 'facility_unapprove'));
  assert.equal((await root.call('DELETE', `/api/records/${facId}`)).s, 200);
  // ----- جمع و داشبورد
  const uni = units.find(u => u.parent_id === null);
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${uni.id}`); assert.equal(r.s, 200);
  assert.equal(r.j.sums[0]['B1-C'], 10); const mi = r.j.cols.findIndex(c => c.name === 'مهاباد'); assert.equal(r.j.sums[mi]['B1-E'], 30);
  assert.equal(r.j.report[0]['PCT-B'], Math.round(25 / 70 * 10000) / 100);
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${uni.id}&approved=1`); assert.equal(r.j.sums[0]['B1-C'], 10);
  r = await root.call('GET', `/api/dashboard?period=${per}`); assert.equal(r.j.status.approved, 1); assert.equal(r.j.rows.length, 19); assert.equal(r.j.total['PCT-B'], 35.71);
  // درخواست اصلاح حتی پس از تأیید نهایی ممکن است، ولی وضعیت تأیید را تغییر نمیدهد.
  r = await exA.call('POST', '/api/submit/request-edit', { period: per, note: 'اصلاح پس از تأیید نهایی' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await exA.call('GET', `/api/entries?period=${per}&unit=${mhId}`)).j.submission.status, 'approved', 'request does not change status');
  assert.equal((await root.call('GET', '/api/inbox')).j.pendingEditRequests, 1);
  assert.equal((await exA.call('POST', '/api/submit/cancel-edit-request', { period: per })).s, 200);
  r = await root.call('POST', '/api/units', { parent_id: mhId, name: 'مرکز خدمات جامع سلامت تست' }); assert.equal(r.s, 200, JSON.stringify(r.j)); const centerId = r.j.id;
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${centerId}`); assert.equal(r.s, 200); assert.equal(r.j.cols[0].id, centerId);
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${mhId}`); const before = r.j.sums[0]['B1-C'] || 0;
  assert.equal((await root.call('PUT', '/api/admin/entries', { period: per, unit: centerId, ind: 'B1-C', value: 4 })).s, 200, JSON.stringify(r.j));
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${mhId}`); assert.equal(r.j.sums[0]['B1-C'], before + 4, 'center rolls up to county');
  r = await root.call('GET', `/api/rollup?period=${per}&unit=${uni.id}`); assert.equal(r.j.sums[0]['B1-C'], 10 + 4, 'county rolls up to university');
  // ----- اکسل: خروجی و درون‌ریزی
  r = await root.call('GET', `/api/export.xlsx?period=${per}&unit=${uni.id}`); assert.equal(r.s, 200);
  const wbk = X.read(r.j); assert.deepEqual(wbk.map(s => s.name), ['ورود آمار', 'جمع زیرمجموعه‌ها', 'گزارش محاسباتی']);
  const hdr = wbk[0].rows[4]; assert.equal(hdr[0], 'کد شاخص'); assert(hdr.includes('مهاباد'));
  const rowC = wbk[0].rows.find(x => x && x[0] === 'B1-C'); assert.equal(rowC[hdr.indexOf('مهاباد')], 10);
  const imp = X.build([{ name: 'ورود آمار', header: 4, rows: [[], [], [], ['کد شاخص', 'عنوان', 'اشنویه', 'نقده'], ['B1-C', 'x', 4, 6], ['B1-D', 'x', 3], ['ZZZ', 'x', 1]] }]);
  r = await root.call('POST', '/api/import/entries', { period: per, data: imp.toString('base64'), dry: true }); assert.equal(r.j.units['اشنویه'], 2); assert.equal(r.j.units['نقده'], 1);
  r = await root.call('POST', '/api/import/entries', { period: per, data: imp.toString('base64') }); assert.equal(r.j.applied, 3, JSON.stringify(r.j));
  r = await root.call('GET', `/api/entries?period=${per}&unit=${county('نقده').id}`); assert.equal(r.j.values['B1-C'], '6');
  assert.equal((await root.call('POST', '/api/submit/confirmations', { period: per, unit: county('نقده').id, confirmations: confAll })).s, 200);
  r = await root.call('POST', '/api/submit', { period: per, unit: county('نقده').id }); assert.equal(r.s, 200, JSON.stringify(r.j));
  r = await root.call('DELETE', '/api/submissions', { period: per, unit: county('نقده').id }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.deleted, true);
  assert.equal((await root.call('GET', `/api/approvals?period=${per}`)).j.find(x => x.unit_id === county('نقده').id).status, 'draft');
  r = await exA.call('POST', '/api/import/entries', { period: per, data: imp.toString('base64') }); assert.equal(r.j.applied, 0);             // کارشناس فقط واحد خود
  // ----- پروفایل فرم
  const sub = (await root.call('GET', '/api/catalog')).j.layout.find(x => x.t === 'sub' && x.blk === 'B5');
  assert.equal((await root.call('POST', '/api/profile', { unit_type: 'county', hide: [sub.key] })).s, 200);
  assert((await exA.call('GET', '/api/profile')).j.hidden.includes(sub.key));
  assert.equal((await exA.call('POST', '/api/profile', { unit_type: 'county', show: [sub.key] })).s, 403);
  // ----- کارشناسان واردشده (نمای جداگانه در کاربران و دسترسی)
  const testDb = require('../db').db;
  testDb.prepare('INSERT INTO imported_experts(source_id,full_name,nid_last4,phone,username,role,unit_id,source,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run('test-1', 'کارشناس تست واردشده', '1234', '09120000000', 'test', 'expert_ohs', county('مهاباد').id, 'imported', Date.now());
  r = await root.call('GET', '/api/imported-experts?q=' + encodeURIComponent('کارشناس تست'));
  assert.equal(r.s, 200); assert.equal(r.j.length, 1); assert.equal(r.j[0].full_name, 'کارشناس تست واردشده');
  assert.equal((await exA.call('GET', '/api/imported-experts')).s, 403);
  const sx = { full_name: 'کارشناس تست جدید', nid_last4: '5678', phone: '09120000008', username: 'new', role: 'expert_ohs', unit_id: county('مهاباد').id, source_id: 'test-crud-1' };
  r = await root.call('POST', '/api/imported-experts', sx); assert.equal(r.s, 200, JSON.stringify(r.j)); const sxid = r.j.id;
  r = await root.call('PUT', `/api/imported-experts/${sxid}`, { ...sx, full_name: 'کارشناس تست ویرایش' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert((await root.call('GET', '/api/imported-experts?q=' + encodeURIComponent('ویرایش'))).j.some(x => x.id === sxid));
  assert.equal((await root.call('DELETE', `/api/imported-experts/${sxid}`)).s, 200);
  // ----- جدول‌های فایل ۲
  const tb = (await root.call('GET', '/api/catalog')).j.tables, acc = tb.find(t => t.key === 'accident');
  const sexCol = acc.cols.find(c => c.label === 'جنس'), ageCol = acc.cols.find(c => c.label === 'سن');
  r = await exA.call('POST', '/api/records', { table: 'accident', data: { c1: 'علی', [sexCol.k]: '3' } }); assert.equal(r.s, 400);
  r = await exA.call('POST', '/api/records', { table: 'accident', data: { c1: 'علی', [sexCol.k]: '1', [ageCol.k]: '۳۴' } }); assert.equal(r.s, 200); const rid = r.j.id;
  r = await exA.call('GET', '/api/records?table=accident'); assert.equal(r.j.total, 1); assert.equal(r.j.rows[0].data[ageCol.k], '34');
  assert.equal((await exB_get(rid)).s, 403);
  async function exB_get() { const b = client(); await login(b, N.exB, 'Abcdefghij12', reg.exB.secret, 1); return b.call('PUT', `/api/records/${rid}`, { data: { c1: 'x' } }); }
  assert.equal((await exA.call('PUT', `/api/records/${rid}`, { data: { c1: 'علی رضایی' } })).s, 200);
  r = await root.call('GET', '/api/records?table=accident'); assert.equal(r.j.total, 1);
  r = await root.call('GET', '/api/records.xlsx?table=accident'); assert.equal(r.s, 200); assert.equal(X.read(r.j)[0].rows[3][1], 'علی رضایی');
  assert.equal((await exA.call('DELETE', `/api/records/${rid}`)).s, 200);
  const f2 = process.env.F2_FILE;
  if (f2 && fs.existsSync(f2)) {
    const b64 = fs.readFileSync(f2).toString('base64');
    r = await root.call('POST', '/api/import/file2', { data: b64, dry: true }); assert.equal(r.s, 200, JSON.stringify(r.j)); console.log('file2 preview', JSON.stringify(r.j.tables), 'unmatched', r.j.unmatched.length);
    r = await root.call('POST', '/api/import/file2', { data: b64 }); assert(r.j.total > 150);
    r = await root.call('GET', '/api/records?table=exams'); console.log('exam records', r.j.total); assert(r.j.total > 100);
    r = await root.call('POST', '/api/import/file2', { data: b64 }); r = await root.call('GET', '/api/records?table=exams'); console.log('exam records after re-import (no duplicates)', r.j.total);
  }
  // ----- کاتالوگ: شاخص، چیدمان، قاعده، ویرایش و بازنشانی
  assert.equal((await root.call('GET', '/api/catalog/manage')).s, 200);
  assert.equal((await exA.call('GET', '/api/catalog/manage')).s, 403);
  const pctRow = (await root.call('GET', '/api/catalog/manage')).j.report.find(x => x.code === 'PCT-B');
  assert(pctRow && pctRow.formula && !pctRow.formula.includes('SUM(SUM'), 'formula round-trip: ' + JSON.stringify(pctRow));
  r = await root.call('PUT', '/api/catalog/report/PCT-B', { item: { ...pctRow } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert(!(await root.call('GET', '/api/catalog/manage')).j.report.find(x => x.code === 'PCT-B').formula.includes('SUM(SUM'));
  r = await root.call('POST', '/api/catalog/indicators', { item: { id: 'TEST-1', title: 'شاخص تست', kind: 'num', blk: 'TEST' } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  r = await root.call('POST', '/api/catalog/layout', { item: { t: 'ind', id: 'TEST-1' } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  r = await root.call('POST', '/api/catalog/rules', { item: { a: 'TEST-1', b: ['B1-A'] } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  r = await root.call('PUT', '/api/catalog/indicators/TEST-1', { item: { title: 'شاخص تست ویرایش', kind: 'num', blk: 'TEST' } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await root.call('GET', '/api/catalog/manage')).j.indicators.find(x => x.id === 'TEST-1').title, 'شاخص تست ویرایش');
  assert.equal((await root.call('DELETE', '/api/catalog/rules/0')).s, 200);
  assert.equal((await root.call('DELETE', '/api/catalog/indicators/TEST-1')).s, 200);
  assert(!(await root.call('GET', '/api/catalog/manage')).j.layout.some(x => x.id === 'TEST-1'));
  assert.equal((await root.call('POST', '/api/catalog/reset')).s, 200);
  assert(!(await root.call('GET', '/api/catalog/manage')).j.indicators.some(x => x.id === 'TEST-1'));
  // ----- امنیت
  for (let i = 0; i < 6; i++) await client().call('POST', '/api/login', { nid: N.exB, password: 'bad-password-123', code: '000000' }, true);
  r = await root.call('GET', '/api/audit'); assert.equal(r.j.verify.ok, true);
  assert.equal((await root.call('POST', `/api/users/${users.find(u => u.nid_last4 === N.exA.slice(-4)).id}/status`, { status: 'suspended' })).s, 200);
  assert.equal((await exA.call('GET', '/api/me')).s, 401);
  const idx = await fetch(base + '/'); assert(idx.headers.get('content-security-policy').includes("script-src 'self'"));
  assert.notEqual((await fetch(base + '/..%2Fserver.js')).status, 200); assert.equal((await fetch(base + '/api/records?table=accident')).status, 401);
  console.log('ALL SMOKE TESTS PASSED'); server.close(); process.exit(0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
