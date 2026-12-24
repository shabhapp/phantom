// نور — شخصية رد آلي مؤقتة.
// كل حاجة سيرفر-سايد: المفتاح في متغير بيئة، مفيش أي تخزين لنص الرسايل،
// وكل مستخدم عنده جلسته المستقلة (هوية + تاريخ + عدّاد) في الذاكرة بس.

import { makeIdentity, releaseIdentity, buildSystem } from './persona.js';

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const MAX_USERS = Number(process.env.BOT_MAX_USERS || 10);        // أول ١٠ مستخدمين مختلفين
const MAX_BOT_MSGS = Number(process.env.BOT_MAX_MSGS || 10);      // ~٢٠ رسالة في المحادثة
const MAX_SESSIONS = Number(process.env.BOT_MAX_SESSIONS || 12);  // جلسات متزامنة
const MAX_RPM = Number(process.env.BOT_MAX_RPM || 12);            // سقف طلبات الموديل في الدقيقة
export const PAIR_DELAY_MS = Number(process.env.BOT_PAIR_DELAY_MS || 10000);

export function botEnabled() {
  return String(process.env.BOT_ENABLED ?? 'true').toLowerCase() !== 'false';
}

// نور مش بتقابل حد غير لما يكون في مفتاح Gemini متظبط.
export function botReady() {
  return botEnabled() && Boolean(GEMINI_KEY);
}

const FALLBACKS = [
  'معلش النت عندي وحش شوية، ممكن تعيد؟',
  'لحظة النت بيفصل عندي',
  'معلش الشبكة بتقطع، قول تاني؟'
];

const BUSY_LINES = [
  'معلش مشغولة شوية دلوقتي، جرّب بعد شوية',
  'معلش عندي حاجة دلوقتي، نتكلم بعدين؟'
];

const pending = new Map();   // room_id -> timeout (رد في الطريق)
const ctxRef = {};

export function initBot(ctx) { Object.assign(ctxRef, ctx); }

function botUsers() {
  const { db } = ctxRef;
  if (!Array.isArray(db.bot_users)) db.bot_users = [];
  return db.bot_users;
}

export function botCanPair(device) {
  if (!botEnabled()) return false;
  const users = botUsers();
  if (users.includes(device)) return true;
  return users.length < MAX_USERS;
}

function activeSessions() {
  let n = 0;
  for (const r of ctxRef.randoms.values()) if (isBotRoom(r) && !r.closed) n += 1;
  return n;
}

// ينشئ غرفة عشوائية بين المستخدم ونور. بيرجع الغرفة أو null.
export function botPair(device, country) {
  const { randoms, randomMsgs, save, makeAlias } = ctxRef;
  if (!botReady() || !botCanPair(device)) return null;
  if (activeSessions() >= MAX_SESSIONS) return null;

  const users = botUsers();
  if (!users.includes(device)) { users.push(device); save(); }

  const now = new Date().toISOString();
  const room = {
    id: 'c_' + Math.random().toString(36).slice(2, 10),
    body: 'محادثة عشوائية',
    country, alias: makeAlias(), mode: 'random', audience: 'any',
    device, created_at: now, last_at: now, hidden: false,
    members: [
      { device, country, alias: makeAlias(), joined_at: now },
      { device: 'bot', country: 'EG', alias: makeAlias(), joined_at: now, bot: true }
    ]
  };
  room.last_seen = now;
  room.bot_identity = makeIdentity();   // هوية خاصة بالجلسة دي بس
  randoms.set(room.id, room);
  randomMsgs.set(room.id, []);
  return room;
}

// جلسة «مشغولة»: لو وصلنا لسقف الجلسات المتزامنة، الجديد ياخد رسالة قصيرة وتتقفل.
export function botPairBusy(device, country) {
  const { randoms, randomMsgs, save, makeAlias, dropRandom } = ctxRef;
  if (!botReady() || !botCanPair(device)) return null;
  const users = botUsers();
  if (!users.includes(device)) { users.push(device); save(); }
  const now = new Date().toISOString();
  const room = {
    id: 'c_' + Math.random().toString(36).slice(2, 10),
    body: 'محادثة عشوائية',
    country, alias: makeAlias(), mode: 'random', audience: 'any',
    device, created_at: now, last_at: now, hidden: false,
    members: [
      { device, country, alias: makeAlias(), joined_at: now },
      { device: 'bot', country: 'EG', alias: makeAlias(), joined_at: now, bot: true }
    ]
  };
  room.last_seen = now;
  randoms.set(room.id, room);
  randomMsgs.set(room.id, []);
  pushBotMessage(room, botBusyLine());
  setTimeout(() => { try { dropRandom(room.id); } catch {} }, 9000);
  return room;
}

export function isBotRoom(room) {
  return Boolean(room && room.members && room.members.some((m) => m.bot));
}

export function botCancel(roomId) {
  const t = pending.get(roomId);
  if (t) { clearTimeout(t); pending.delete(roomId); }
}

export function botRelease(roomId) {
  const room = ctxRef.randoms.get(roomId);
  if (room && room.bot_identity) releaseIdentity(room.bot_identity.name);
}

function pushBotMessage(room, body) {
  const { randomMsgs, randoms } = ctxRef;
  if (!randoms.has(room.id)) return null;
  const me = room.members.find((m) => m.bot);
  const msg = {
    id: 'm_' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8),
    room_id: room.id, device: 'bot', country: me.country, alias: me.alias,
    body, created_at: new Date().toISOString(), hidden: false
  };
  if (!randomMsgs.has(room.id)) randomMsgs.set(room.id, []);
  randomMsgs.get(room.id).push(msg);
  room.last_seen = new Date().toISOString();
  return msg;
}

// سقف بسيط لطلبات الموديل في الدقيقة (الطبقة المجانية عندها حد)
const calls = [];
function rateOk() {
  const now = Date.now();
  while (calls.length && now - calls[0] > 60000) calls.shift();
  if (calls.length >= MAX_RPM) return false;
  calls.push(now);
  return true;
}

async function callGemini(systemText, history) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: history.slice(-14).map((m) => ({
      role: m.device === 'bot' ? 'model' : 'user',
      parts: [{ text: m.body }]
    })),
    generationConfig: { temperature: 0.95, topP: 0.95, maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 0 } },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
    ]
  };
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  if (r.status === 429 || r.status >= 500) { console.log('bot:gemini retryable', r.status); return { retry: true }; }
  if (!r.ok) { console.log('bot:gemini error', r.status); return { text: null }; }
  const data = await r.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join(' ').trim();
  if (!text) console.log('bot:gemini empty', data?.candidates?.[0]?.finishReason || 'no-reason');
  return { text: text || null };
}

// تنضيف الشكل: من غير نقط ولا فواصل ولا تشكيل — زي كتابة الشات
function humanize(t) {
  return String(t)
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[،؛:!\u061B\u061F]?\s*[،؛:]/g, ' ')
    .replace(/[.!]+/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+\n/g, '\n')
    .trim();
}

// قص الرد الطويل عند آخر جملة كاملة قبل ١٥٠ حرف
function trimReply(t) {
  const s = String(t).replace(/^\s*(نور|Nour)\s*[:：]\s*/i, '').trim();
  if (s.length <= 150) return humanize(s);
  const cut = s.slice(0, 150);
  const i = Math.max(cut.lastIndexOf('؟'), cut.lastIndexOf('!'), cut.lastIndexOf('.'), cut.lastIndexOf('\n'));
  return humanize(i > 40 ? cut.slice(0, i + 1) : cut);
}

// رد واحد. بيعيد المحاولة مرة لو فشل أو طلع طويل أوي، وبيرجع null لو فشل.
async function geminiReply(identity, history) {
  if (!GEMINI_KEY) return null;
  const systemText = buildSystem(identity);
  let best = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!rateOk()) return best;
    let out;
    try { out = await callGemini(systemText, history); } catch { out = { retry: true }; }
    if (out.retry) { await new Promise((r) => setTimeout(r, 800)); continue; }
    if (!out.text) { await new Promise((r) => setTimeout(r, 400)); continue; }
    best = out.text;
    if (out.text.length <= 150) return trimReply(out.text);
  }
  return best ? trimReply(best) : null;
}

// المستخدم بعت رسالة في غرفة فيها نور: نجهّز رد بعد تأخير طبيعي.
export function botOnUserMessage(room) {
  if (!isBotRoom(room) || !botEnabled()) return;
  if (pending.has(room.id)) return;
  const { randomMsgs, dropRandom } = ctxRef;
  const msgs = randomMsgs.get(room.id) || [];
  const botCount = msgs.filter((m) => m.device === 'bot').length;
  const userCount = msgs.filter((m) => m.device !== 'bot').length;

  if (botCount >= MAX_BOT_MSGS || userCount >= MAX_BOT_MSGS) {
    const t = setTimeout(() => {
      pending.delete(room.id);
      pushBotMessage(room, 'لازم أقفل دلوقتي، كان يوم طويل. اتكلمنا كتير 🙂 سلام!');
      const t2 = setTimeout(() => { dropRandom(room.id); }, 6000);
      pending.set(room.id, t2);
    }, 1400);
    pending.set(room.id, t);
    return;
  }

  const lastUser = [...msgs].reverse().find((m) => m.device !== 'bot');
  const len = lastUser ? lastUser.body.length : 20;
  const delay = Math.min(3500, 1200 + Math.round(Math.min(len, 90) * 18));

  const t = setTimeout(async () => {
    let reply = null;
    try { reply = await geminiReply(room.bot_identity, msgs); } catch { reply = null; }
    pending.delete(room.id);
    if (!ctxRef.randoms.has(room.id)) return;
    const text = (reply || FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)]).slice(0, 600);
    pushBotMessage(room, text);
  }, delay);
  pending.set(room.id, t);
}

export function botBusyLine() {
  return BUSY_LINES[Math.floor(Math.random() * BUSY_LINES.length)];
}

export function botAtCapacity() {
  return activeSessions() >= MAX_SESSIONS;
}
