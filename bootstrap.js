'use strict';
// bootstrap.js — راهاندازی خودکار پایگاهداده خالی (برای Vercel / استقرار تازه)
// فقط زمانی اجرا میشود که هیچ واحدی تعریف نشده باشد.
const crypto = require('node:crypto');
const L = require('./lib');
const { db, audit } = require('./db');

if (!db.prepare('SELECT 1 FROM units LIMIT 1').get()) {
  const rootId = +db.prepare("INSERT INTO units(parent_id,type,name) VALUES(NULL,'country','ایران')").run().lastInsertRowid;
  // حساب مدیریت ستاد فقط با کد ملیای ساخته میشود که خود کاربر تنظیم کرده است.
  // هیچ کد ملی پیشفرض، رمز یا کلیدی در کد یا خروجی چاپ نمیشود.
  const envNid = L.validNid(process.env.ROOT_NID || '');
  if (!envNid) {
    console.warn('ROOT_NID تنظیم نشده است؛ حساب مدیریت ستاد ساخته نشد. لطفاً ROOT_NID و ROOT_PW را تنظیم کنید یا scripts/create-root.js را اجرا کنید.');
  } else {
    const envPw = String(process.env.ROOT_PW || '');
    const pwOk = envPw.length >= 12 && /[a-z]/i.test(envPw) && /\d/.test(envPw);
    const pw = pwOk ? envPw : crypto.randomBytes(12).toString('base64url') + 'a1';
    const envSecret = String(process.env.ROOT_TOTP_SECRET || '').trim();
    const secret = envSecret || L.newTotpSecret();
    db.prepare("INSERT INTO users(nid_hash,nid_enc,nid_last4,full_name,email,unit_id,role,pw_hash,totp_enc,totp_ok,status,created_at) VALUES(?,?,?,?,?,?,'manager_ohs',?,?,1,'active',?)")
      .run(L.hmac(envNid), L.enc(envNid), envNid.slice(-4), 'مدیریت ستاد', 'admin@amar.local', rootId, L.hashPw(pw), L.enc(secret), Date.now());
    audit(null, 'bootstrap_root', { last4: envNid.slice(-4), source: pwOk || envSecret ? 'env' : 'generated' }, 'bootstrap');
  }

  // دانشگاهها و شهرستانها
  require('./scripts/seed-iran');
  // دورههای آماری
  require('./scripts/seed-periods');
  // نمونه مراکز خدمات جامع سلامت (در صورت وجود فایل)
  try { require('./scripts/seed-centers'); } catch (e) { console.warn('seed-centers skipped:', e.message); }
  // ساختار رسمی شبکه: دانشگاه ارومیه / شهرستان پیرانشهر
  try { require('./scripts/import-network'); } catch (e) { console.warn('network import skipped:', e.message); }
  // کارگاه/اماکن و فهرست مجاز کاربران واردشده
  try { require('./scripts/import-network-data'); } catch (e) { console.warn('network data import skipped:', e.message); }
}

// اطمینان از وجود دورهها حتی اگر واحدها قبلاً ساخته شده باشند
if (!db.prepare('SELECT 1 FROM periods LIMIT 1').get()) {
  for (const p of ['۱۴۰۵ — ششماهه‌ی اول', '۱۴۰۵ — سالیانه']) db.prepare('INSERT OR IGNORE INTO periods(label) VALUES(?)').run(p);
}
