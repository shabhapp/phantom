import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.S_PORT || 8871);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = '/tmp/shbh-ui';
const SHOTS = path.join(process.cwd(), 'screenshots');
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
fs.copyFileSync(path.join(process.cwd(), 'data', 'db.json'), path.join(DATA, 'db.json'));

const srv = spawn('node', ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, DEV_FALLBACK_COUNTRY: 'EG', PUBLIC_BASE_URL: 'https://shabh.app' },
  stdio: ['ignore', 'pipe', 'pipe']
});
srv.stderr.on('data', (d) => process.stderr.write('[server] ' + d));

let pass = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { pass++; console.log('PASS  ' + n); } else { fail++; console.log('FAIL  ' + n + (x ? '  → ' + x : '')); } };
const up = async () => { for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + '/api/config'); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); } throw new Error('no server'); };
const VIEW = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-EG', timezoneId: 'Africa/Cairo' };
const shot = async (p, n) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, n) }); console.log('SHOT  ' + n); };

let browser;
try {
  await up();
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const ctxA = await browser.newContext({ ...VIEW, extraHTTPHeaders: { 'x-forwarded-for': '41.32.0.1' } });
  const A = await ctxA.newPage();
  await A.goto(BASE + '/');
  await A.waitForSelector('.random-btn');
  check('زرار الغريب موجود فوق قسم المحادثات', await A.locator('.random-btn').count() === 1);
  check('الافتراضي فاتح', await A.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light');
  await A.waitForSelector('.preview', { timeout: 8000 });
  const order = await A.evaluate(() => {
    const y = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect().top : -1; };
    return { btn: y('.random-btn'), legal: y('.hero-legal'), preview: y('.preview'), feed: y('.feed-head') };
  });
  check('الزرار قبل السطر القانوني وقبل البانل', order.btn < order.legal && order.legal < order.preview && order.preview < order.feed, JSON.stringify(order));
  await shot(A, '01-home-light.png');

  await A.locator('.theme-btn').click();
  await A.waitForTimeout(300);
  check('التبديل بيحوّل لغامق', await A.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark');
  await shot(A, '02-home-dark.png');
  await A.reload();
  await A.waitForSelector('.random-btn');
  check('الثيم بيفضل محفوظ بعد الريفريش', await A.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark');
  await A.locator('.theme-btn').click(); // رجّع فاتح للشاشات الجاية
  await A.waitForTimeout(200);

  // مفيش حد فاضي
  await A.locator('.random-btn').click();
  await A.waitForSelector('.random-note', { timeout: 6000 });
  check('شاشة الانتظار ظهرت', (await A.locator('.random-note').innerText()).includes('بندور'));
  await A.waitForFunction(() => {
    const el = document.querySelector('.random-note');
    return el && el.textContent.includes('مفيش حد فاضي');
  }, { timeout: 20000 });
  check('بعد ١٢ ثانية بيقول مفيش حد فاضي', (await A.locator('.random-note').innerText()).includes('مفيش حد فاضي'));
  await shot(A, '03-random-empty.png');

  // طرف تاني يدخل → إقران
  const ctxB = await browser.newContext({ ...VIEW, extraHTTPHeaders: { 'x-forwarded-for': '5.9.0.1' } });
  const B = await ctxB.newPage();
  await B.goto(BASE + '/');
  await B.waitForSelector('.random-btn');
  await B.locator('.random-btn').click();
  await A.waitForSelector('.chat-input', { timeout: 15000 });
  check('الاتنين اتقارنوا في محادثة', /\/c\/c_/.test(A.url()), A.url());
  check('شريط التخطي ظاهر', await A.locator('.tool-skip').count() === 1);
  check('زرار «ابحث عن شخص جديد» ظاهر', (await A.locator('.random-again .btn').innerText()).includes('ابحث عن شخص جديد'));

  check('محادثة الغريب بتفتح بحالة فاضية «قل أهلاً»', (await A.locator('.room-empty').innerText()).trim() === 'قل أهلاً');
  check('مفيش فقاعات قبل أول رسالة', (await A.locator('.bubble').count()) === 0);
  await shot(A, '04-random-room.png');


  // بلاغ في محادثة الغريب
  const roomUrl = A.url();
  const devA = await A.evaluate(() => localStorage.getItem('shbh_device'));
  await B.locator('.tool-btn:has-text("بلاغ")').click();
  await A.waitForTimeout(900);
  const gone = await fetch(roomUrl, { headers: { 'x-device': 'x' } });
  check('البلاغ قفل الغرفة على الطرفين', gone.status === 403 || gone.status === 404, String(gone.status));
  const blocked = await fetch(BASE + '/api/random/join', { method: 'POST', headers: { 'content-type': 'application/json', 'x-device': devA, 'x-forwarded-for': '41.32.0.1' }, body: '{}' });
  check('الجهاز المبلَّغ عنه اتمنع من الإقران', blocked.status === 403, String(blocked.status));
} catch (e) {
  fail++;
  console.log('FAIL  خطأ غير متوقع: ' + e.message);
} finally {
  if (browser) await browser.close();
  srv.kill();
  console.log(`\n${pass} نجح، ${fail} فشل`);
  process.exit(fail ? 1 : 0);
}
