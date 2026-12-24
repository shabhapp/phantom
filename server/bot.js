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

export function botCanPair(device, test = false) {
  if (!botEnabled()) return false;
  if (test) return true;                       // أجهزة الاختبار مبتتحسبش في العدّاد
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
export function botPair(device, country, test = false) {
  const { randoms, randomMsgs, save, makeAlias } = ctxRef;
  if (!botReady() || !botCanPair(device, test)) return null;
  if (activeSessions() >= MAX_SESSIONS) return null;

  if (!test) {
    const users = botUsers();
    if (!users.includes(device)) { users.push(device); save(); }
  }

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
  room.bot_test = Boolean(test);
  randoms.set(room.id, room);
  randomMsgs.set(room.id, []);
  return room;
}

// جلسة «مشغولة»: لو وصلنا لسقف الجلسات المتزامنة، الجديد ياخد رسالة قصيرة وتتقفل.
export function botPairBusy(device, country, test = false) {
  const { randoms, randomMsgs, save, makeAlias, dropRandom } = ctxRef;
  if (!botReady() || !botCanPair(device, test)) return null;
  if (!test) {
    const users = botUsers();
    if (!users.includes(device)) { users.push(device); save(); }
  }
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

async function callGemini(systemText, history, maxTokens = 200, temp = 0.95) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: history.slice(-14).map((m) => ({
      role: m.device === 'bot' ? 'model' : 'user',
      parts: [{ text: m.body }]
    })),
    generationConfig: { temperature: temp, topP: 0.95, maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } },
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

// كلمات لو الجملة خلصت بيها تبقى ناقصة
const DANGLE = new Set(['و','او','أو','عشان','علشان','لكن','لاكن','اللي','الي','ان','أن','في','فى','من','على','عن','ممكن','طب','ولا','بل','حتى','لان','لأن','كمان','زي','مع','بس','بعد','قبل','لو','لما','دلوقتي','هو','هي']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// تنضيف الشكل: من غير أي ترقيم ولا أقواس ولا تشكيل — زي كتابة الشات
function humanize(t) {
  let s = String(t);
  const hadQ = /[?؟]/.test(s);
  s = s
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[«»"'“”‘’()\[\]{}]/g, ' ')
    .replace(/[،,؛;:!\u061B]+/g, ' ')
    .replace(/[?؟]+/g, ' ')
    .replace(/[.·•…]+/g, ' ')
    .replace(/\s+-+\s+/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
  if (hadQ && s.length > 6) s = s + '؟';
  return s;
}

// قص الرد الطويل عند آخر جملة كاملة بس — ولو مفيش جملة كاملة نرجّع null (نجدد التوليد)
function shape(t) {
  let s = String(t).replace(/^\s*(نور|Nour)\s*[:：]\s*/i, '').replace(/\s+/g, ' ').trim();
  if (s.length > 150) {
    const cut = s.slice(0, 150);
    const i = Math.max(cut.lastIndexOf('؟'), cut.lastIndexOf('?'), cut.lastIndexOf('،'), cut.lastIndexOf(','), cut.lastIndexOf('.'), cut.lastIndexOf('\n'));
    if (i >= 50) s = cut.slice(0, i);
    else {
      const sp = cut.lastIndexOf(' ');
      if (sp < 60) return null;
      s = cut.slice(0, sp);
    }
  }
  return humanize(s);
}

// فلتر الجمل المكسورة
function looksBroken(s) {
  if (!s) return true;
  const clean = s.replace(/؟/g, '').trim();
  const words = clean.split(' ').filter(Boolean);
  if (words.length < 2 || clean.length < 8) return true;
  const last = words[words.length - 1].replace(/[^\u0621-\u064A]/g, '');
  if (DANGLE.has(last)) return true;
  for (let i = 1; i < words.length; i++) {
    if (words[i] === words[i - 1] && words[i].length > 3) return true;
  }
  return false;
}

// رد واحد. ٣ محاولات، وبيرجع null لو فشل أو الجملة مش سليمة.
const GREET_Q = /(عامل\s*ايه|عاملة\s*ايه|ازيك|إزيك|اخبارك|أخبارك|شخبارك|انت\s*كويس)/;

async function geminiReply(identity, history) {
  if (!GEMINI_KEY) return null;
  let base = buildSystem(identity);
  const lastUser = [...(history || [])].reverse().find((m) => m.device !== 'bot');
  if (lastUser && GREET_Q.test(String(lastUser.body || ''))) {
    base += '\n\nالرسالة اللي وصلتك فيها سؤال عن حالك. رد على السؤال بس في جملة قصيرة، ومتسأليش نفس السؤال تاني ولا تعيدي صياغته، ومتضيفيش أي سؤال في الرد ده.';
  }
  const strictAdd = '\n\nمهم: رد بجملة واحدة قصيرة كاملة، من غير أي ترقيم ولا أقواس، ومتسيبش الجملة ناقصة.';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!rateOk()) return null;
    const strict = attempt > 0;
    let out;
    try {
      out = await callGemini(strict ? base + strictAdd : base, history, strict ? 60 : 200, strict ? 0.85 : 0.95);
    } catch { out = { retry: true }; }
    if (out.retry || !out.text) { await sleep(600 + attempt * 600); continue; }
    const s = shape(out.text);
    if (!looksBroken(s)) return s;
    await sleep(300);
  }
  return null;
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
    let text = reply;
    if (!text && !room._fb) {
      // رسالة التعطّل آخر حل ومرة واحدة في المحادثة بس
      room._fb = true;
      text = FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)];
    }
    if (!text) return;
    pushBotMessage(room, String(text).slice(0, 600));
  }, delay);
  pending.set(room.id, t);
}

export function botBusyLine() {
  return BUSY_LINES[Math.floor(Math.random() * BUSY_LINES.length)];
}

export function botAtCapacity() {
  return activeSessions() >= MAX_SESSIONS;
}
