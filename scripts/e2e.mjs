import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.E2E_PORT || 8789);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = '/tmp/shbh-e2e';
const SHOTS = path.join(process.cwd(), 'screenshots');

fs.rmSync(DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.copyFileSync(path.join(process.cwd(), 'data', 'db.json'), path.join(DATA_DIR, 'db.json'));
fs.mkdirSync(SHOTS, { recursive: true });

const srv = spawn('node', ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, DEV_FALLBACK_COUNTRY: 'EG', PUBLIC_BASE_URL: 'https://shabh.app' },
  stdio: ['ignore', 'pipe', 'pipe']
});
srv.stderr.on('data', (d) => process.stderr.write('[server] ' + d));

let pass = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { pass++; console.log('PASS  ' + n); } else { fail++; console.log('FAIL  ' + n + (x ? '  → ' + x : '')); } };
const VIEW = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-EG', timezoneId: 'Africa/Cairo' };
const up = async () => { for (let i = 0; i < 80; i++) { try { const r = await fetch(`${BASE}/api/config`); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); } throw new Error('no server'); };

let browser;
try {
  await up();
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });

  const ctxA = await browser.newContext({ ...VIEW, acceptDownloads: true, extraHTTPHeaders: { 'x-forwarded-for': '41.32.0.1' } });
  const A = await ctxA.newPage();
  const ctxB = await browser.newContext({ ...VIEW, extraHTTPHeaders: { 'x-forwarded-for': '5.9.0.1' } });
  const B = await ctxB.newPage();
  const ctxC = await browser.newContext({ ...VIEW, extraHTTPHeaders: { 'x-forwarded-for': '41.44.0.1' } });
  const C = await ctxC.newPage();
  const shot = async (p, n) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(450); await p.screenshot({ path: path.join(SHOTS, n) }); console.log('SHOT  ' + n); };

  // الرئيسية = محادثات مفتوحة
  await A.goto(BASE + '/');
  await A.waitForSelector('.room-card', { timeout: 6000 });
  check('الرئيسية فيها قائمة محادثات', (await A.locator('.room-card').count()) > 0);
  check('مفيش لايكات ولا عدّاد تعليقات', (await A.locator('.card-meta, .meta-btn:has-text("ساعدني")').count()) === 0);
  const firstMeta = await A.locator('.room-meta').first().innerText();
  check('كل عنصر بيوريّ عدد اللي جوّه وآخر نشاط', /جوّه/.test(firstMeta) && /آخر نشاط/.test(firstMeta), firstMeta);
  check('عدّاد اللي فاتحين الموقع موجود', await A.locator('.online-chip').count() === 1);
  await shot(A, '01-home.png');

  // ديسكتوب ١٤٤٠×٩٠٠
  const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'ar-EG', timezoneId: 'Africa/Cairo', extraHTTPHeaders: { 'x-forwarded-for': '41.32.0.1' } });
  const pageDesk = await ctxDesk.newPage();
  await pageDesk.goto(BASE + '/');
  await pageDesk.waitForSelector('.room-card', { timeout: 8000 });
  check('الديسكتوب بيعرض بانل المحادثة جانب العنوان', await pageDesk.locator('.hero-grid .preview').count() === 1);
  await shot(pageDesk, '01-home-desktop.png');
  await pageDesk.close();
  await ctxDesk.close();

  // إنشاء محادثة
  await A.locator('.tabbar-fab').click();
  await A.waitForSelector('.composer textarea');
  const counter = await A.locator('.composer-foot .count').innerText();
  check('عدّاد الحروف بيقول فاضل كام حرف', /^فاضل [٠-٩]+ حرف$/.test(counter.trim()), counter);
  const firstLine = 'أنا بشتغل شيفتات في مصنع ومش لاقي وقت أتكلم مع حد عن اللي مضايقني. حد عنده نفس اليوم؟';
  await A.locator('.composer textarea').fill(firstLine);
  await A.locator('.audience', { hasText: 'مفتوحة للكل' }).click();
  await shot(A, '02-create.png');
  await A.locator('button:has-text("افتح المحادثة")').click();
  await A.waitForURL(/\/c\/c_/, { timeout: 6000 });
  const roomId = A.url().split('/c/')[1];
  check('المحادثة اتفتحت وليها لينك /c/<id>', !!roomId, A.url());

  // دخول شخصين من بلاد مختلفة + كلام من التلاتة
  await B.goto(`${BASE}/c/${roomId}`);
  await B.waitForSelector('.join-bar .btn-primary', { timeout: 6000 });
  await B.locator('.join-bar .btn-primary').click();
  await B.waitForSelector('.chat-input input', { timeout: 6000 });
  await B.locator('.chat-input input').fill('I work rotating shifts too. I talk to a friend after every night shift, even five minutes.');
  await B.locator('.send-btn').click();
  await B.waitForTimeout(600);

  await C.goto(`${BASE}/c/${roomId}`);
  await C.waitForSelector('.join-bar .btn-primary', { timeout: 6000 });
  await C.locator('.join-bar .btn-primary').click();
  await C.waitForSelector('.chat-input input', { timeout: 6000 });
  await C.locator('.chat-input input').fill('أنا مريت بكده. اللي نفع معايا إني أتكلم مع أخويا كل جمعة، حتى لو تعبان.');
  await C.locator('.send-btn').click();
  await C.waitForTimeout(600);

  await A.reload();
  await A.waitForSelector('.chat-input input', { timeout: 6000 });
  await A.locator('.chat-input input').fill('شكرًا إنكم دخلتوا. أنا حاسس إني محتاج أتكلم مع حد مش من الشغل.');
  await A.locator('.send-btn').click();
  await A.waitForSelector('.bubble', { timeout: 6000 });
  await A.waitForTimeout(3200);
  const bubbles = await A.locator('.bubble').count();
  const people = await A.locator('.bubble-who').count();
  check('المحادثة فيها كلام من ٣ أشخاص', bubbles >= 3, String(bubbles));
  check('كل رسالة عليها صاحبها (علم + رقم)', people >= 2, String(people));
  const head = await A.locator('.room-top-meta').first().innerText();
  check('رأس المحادثة بيوريّ عدد اللي جوّه', /٣ جوّه/.test(head) || /3 جوّه/.test(head), head);
  await shot(A, '03-room.png');

  // ترتيب الرئيسية بآخر نشاط
  await A.goto(BASE + '/');
  await A.waitForSelector('.room-card');
  const topLine = await A.locator('.room-card .room-topic').first().innerText();
  check('المحادثة النشطة بقت أول واحدة في الرئيسية', topLine.includes('شيفتات'), topLine.slice(0, 40));

  // كارت المشاركة = دعوة
  await A.goto(`${BASE}/c/${roomId}`);
  await A.waitForSelector('[aria-label="شارك كصورة"]');
  const dl = A.waitForEvent('download', { timeout: 8000 });
  await A.locator('[aria-label="شارك كصورة"]').click();
  await (await dl).saveAs(path.join(SHOTS, '04-share-card.png'));
  check('كارت المشاركة بينزل PNG', fs.statSync(path.join(SHOTS, '04-share-card.png')).size > 20000);

  // واحد لواحد
  const priv = await C.evaluate(async (id) => {
    const r = await fetch(`/api/rooms/${id}/private`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-device': localStorage.getItem('shbh_device') } });
    return r.json();
  }, roomId);
  check('«كلمني لوحدنا» بيفتح محادثة خاصة', !!priv.room_id && priv.room_id !== roomId, JSON.stringify(priv));
  const guestSees = await C.evaluate(async (id) => {
    const r = await fetch(`/api/rooms/${id}`, { headers: { 'x-device': localStorage.getItem('shbh_device') } });
    const d = await r.json();
    return { ok: r.ok, members: d.room?.members_count, mode: d.room?.mode };
  }, priv.room_id);
  check('المحادثة الخاصة بين شخصين بس', guestSees.members === 2 && guestSees.mode === 'one2one', JSON.stringify(guestSees));

  // محادثاتي
  await B.goto(BASE + '/mine');
  await B.waitForSelector('.room-card');
  const mineCount = await B.locator('.room-card').count();
  check('«محادثاتي» فيها المحادثات اللي دخلتها', mineCount >= 1, String(mineCount));

  // الأمان لسه شغال
  const ctxD = await browser.newContext({ ...VIEW, extraHTTPHeaders: { 'x-forwarded-for': '41.32.0.1' } });
  const D = await ctxD.newPage();
  await D.goto(BASE + '/new');
  await D.waitForSelector('.composer textarea');
  await D.locator('.composer textarea').fill('انت كلب ومش فاهم حاجة وانا مش عارف اتعامل معاك خالص');
  await D.locator('button:has-text("افتح المحادثة")').click();
  await D.waitForSelector('.notice-error', { timeout: 6000 });
  check('فلتر السب لسه بيمنع', /سب/.test(await D.locator('.notice-error').innerText()));
  await D.goto(BASE + '/new');
  await D.locator('.composer textarea').fill('محادثة أولى في اليوم عشان نتأكد إن الحد اليومي شغال بعد كده.');
  await D.locator('button:has-text("افتح المحادثة")').click();
  await D.waitForURL(/\/c\/c_/, { timeout: 6000 });
  await D.goto(BASE + '/new');
  await D.locator('.composer textarea').fill('محادثة تانية في نفس اليوم عشان نتأكد إن الحد اليومي شغال صح.');
  await D.locator('button:has-text("افتح المحادثة")').click();
  await D.waitForSelector('.notice-error', { timeout: 6000 });
  check('حد اليوم لسه شغال', /٢٤/.test(await D.locator('.notice-error').innerText()));

  const html = await (await fetch(`${BASE}/c/${roomId}`)).text();
  check('صفحة المحادثة فيها OG tags', html.includes('og:title') && html.includes('ادخل اتكلم'));
} catch (e) {
  fail++;
  console.log('FAIL  خطأ غير متوقع: ' + e.message);
} finally {
  if (browser) await browser.close().catch(() => {});
  srv.kill();
  console.log(`\n${pass} نجح، ${fail} فشل`);
  process.exit(fail ? 1 : 0);
}
