// اختبار الحذف: الغريب في الذاكرة بس، والمفتوحة بتتحذف من التخزين
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.T_PORT || 8861);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = '/tmp/shbh-retention';
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'db.json'), JSON.stringify({ rooms: [], messages: [], reports: [], devices: {} }));

const srv = spawn('node', ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, DEV_FALLBACK_COUNTRY: 'EG', PUBLIC_BASE_URL: 'https://shabh.app' },
  stdio: ['ignore', 'pipe', 'pipe']
});
srv.stderr.on('data', (d) => process.stderr.write('[server] ' + d));

let pass = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { pass++; console.log('PASS  ' + n); } else { fail++; console.log('FAIL  ' + n + (x ? '  → ' + x : '')); } };
const up = async () => { for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + '/api/config'); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); } throw new Error('no server'); };

const A = 'devrandomA001', B = 'devrandomB001';
const hdr = (dev, ip) => ({ 'content-type': 'application/json', 'x-device': dev, 'x-forwarded-for': ip });
const post = (p, dev, ip, body) => fetch(BASE + p, { method: 'POST', headers: hdr(dev, ip), body: JSON.stringify(body || {}) }).then((r) => r.json());
const get = (p, dev, ip) => fetch(BASE + p, { headers: hdr(dev, ip) }).then((r) => r.json());
const file = () => fs.readFileSync(path.join(DATA, 'db.json'), 'utf8');
const dirHas = (needle) => fs.readdirSync(DATA).some((f) => {
  const p = path.join(DATA, f);
  return fs.statSync(p).isFile() && fs.readFileSync(p, 'utf8').includes(needle);
});

try {
  await up();

  // ---------- ١) محادثة الغريب ----------
  const a1 = await post('/api/random/join', A, '41.32.0.1');
  check('أول واحد في الطابور بيستنى', a1.waiting === true, JSON.stringify(a1));
  const b1 = await post('/api/random/join', B, '5.9.0.1');
  check('تاني واحد بيتقارن في غرفة', !!b1.room_id, JSON.stringify(b1));
  const roomId = b1.room_id;
  const sent = await post(`/api/rooms/${roomId}/messages`, A, '41.32.0.1', { body: 'سر_غريب_١٢٣٤٥' });
  check('رسالة الغريب اتبعتت', sent.ok === true, JSON.stringify(sent).slice(0, 120));
  const seen = await get(`/api/rooms/${roomId}`, B, '5.9.0.1');
  check('الطرف التاني شايف الرسالة', (seen.messages || []).some((m) => m.body.includes('سر_غريب')));
  check('رسالة الغريب مش في ملف التخزين', !dirHas('سر_غريب_١٢٣٤٥'));
  check('غرفة الغريب مش في ملف التخزين', !file().includes(roomId));

  await post('/api/random/skip', A, '41.32.0.1');
  const after = await fetch(BASE + `/api/rooms/${roomId}`, { headers: hdr(B, '5.9.0.1') });
  check('بعد «تخطي» الغرفة اختفت', after.status === 403 || after.status === 404, String(after.status));
  const statusB = await get('/api/random/status', B, '5.9.0.1');
  check('مفيش غرفة قديمة للطرف التاني', !statusB.room_id || statusB.room_id !== roomId);
  check('بعد التخطي مفيش أي أثر للرسالة في التخزين', !dirHas('سر_غريب_١٢٣٤٥'));

  // ---------- ٢) المحادثة المفتوحة ----------
  const created = await post('/api/rooms', A, '41.32.0.1', { body: 'سر_مفتوح_٤٥٦٧٨ محادثة مفتوحة للاختبار', mode: 'open', audience: 'any' });
  const openId = created.room.id;
  await post('/api/rooms/' + openId + '/join', B, '5.9.0.1');
  await post(`/api/rooms/${openId}/messages`, B, '5.9.0.1', { body: 'رد_مفتوح_٩٨٧٦٥' });
  await post('/api/report', B, '5.9.0.1', { type: 'room', id: openId });
  await new Promise((r) => setTimeout(r, 200));
  check('المفتوحة بتتحفظ وهي مفتوحة', file().includes('سر_مفتوح_٤٥٦٧٨') && file().includes('رد_مفتوح_٩٨٧٦٥'));

  const del = await fetch(BASE + '/api/rooms/' + openId, { method: 'DELETE', headers: hdr(A, '41.32.0.1') });
  check('صاحبها قفلها', del.status === 200);
  await new Promise((r) => setTimeout(r, 300));
  check('بعد القفل: سطر المحادثة اتشال من التخزين', !file().includes('سر_مفتوح_٤٥٦٧٨'));
  check('بعد القفل: الرسايل اتشالت', !file().includes('رد_مفتوح_٩٨٧٦٥'));
  check('بعد القفل: البلاغ اتشال', !file().includes(openId));
  check('مفيش أي ملف فيه نص الرسالة', !dirHas('سر_مفتوح_٤٥٦٧٨') && !dirHas('رد_مفتوح_٩٨٧٦٥'));
} catch (e) {
  fail++;
  console.log('FAIL  خطأ غير متوقع: ' + e.message);
} finally {
  srv.kill();
  console.log(`\n${pass} نجح، ${fail} فشل`);
  process.exit(fail ? 1 : 0);
}
