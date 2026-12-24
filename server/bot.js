// نور — شخصية رد آلي مؤقتة.
// كل حاجة هنا سيرفر-سايد: المفتاح في متغير بيئة، مفيش أي تخزين لنص الرسايل،
// والغرف العشوائية أصلًا عايشة في الذاكرة بس وبتتمسح أول ما تتقفل.

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const MAX_USERS = Number(process.env.BOT_MAX_USERS || 10);
const MAX_BOT_MSGS = Number(process.env.BOT_MAX_MSGS || 10); // ~٢٠ رسالة في المحادثة (نص من كل طرف)
export const PAIR_DELAY_MS = Number(process.env.BOT_PAIR_DELAY_MS || 10000); // بعد ١٠ ثواني من الانتظار في الطابور

export function botEnabled() {
  return String(process.env.BOT_ENABLED ?? 'true').toLowerCase() !== 'false';
}

// نور مش بتقابل حد غير لما يكون في مفتاح Gemini متظبط — من غير مفتاح الموقع يشتغل عادي من غيرها.
export function botReady() {
  return botEnabled() && Boolean(GEMINI_KEY);
}


// ---------- هوية عشوائية لكل جلسة ----------
const NAMES = ['مريم','نورهان','سارة','هبة','أمنية','إسراء','ياسمين','دينا','مروة','نهى','سلمى','رحمة','آية','بسنت','منة','شيماء','رنا','فاطمة'];

const PLACES = [
  { gov: 'أسيوط', uni: 'جامعة أسيوط' },
  { gov: 'القاهرة', uni: 'جامعة القاهرة' },
  { gov: 'الجيزة', uni: 'جامعة حلوان' },
  { gov: 'الإسكندرية', uni: 'جامعة الإسكندرية' },
  { gov: 'الدقهلية', uni: 'جامعة المنصورة' },
  { gov: 'الغربية', uni: 'جامعة طنطا' },
  { gov: 'الشرقية', uni: 'جامعة الزقازيق' },
  { gov: 'المنيا', uni: 'جامعة المنيا' },
  { gov: 'سوهاج', uni: 'جامعة سوهاج' },
  { gov: 'القليوبية', uni: 'جامعة بنها' },
  { gov: 'الفيوم', uni: 'جامعة الفيوم' }
];

const FACULTIES = ['التجارة','الآداب','الحقوق','التربية','الصيدلة','الهندسة','العلوم','الإعلام'];

const activeIdentities = new Set(); // أسماء مستخدمة في جلسات شغالة دلوقتي

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export function makeIdentity() {
  const free = NAMES.filter((n) => !activeIdentities.has(n));
  const name = pick(free.length ? free : NAMES);
  activeIdentities.add(name);
  const place = pick(PLACES);
  const faculty = pick(FACULTIES);
  const age = 18 + Math.floor(Math.random() * 5); // ١٨–٢٢
  const maxYear = ['الصيدلة', 'الهندسة'].includes(faculty) ? 5 : 4;
  const year = Math.min(maxYear, Math.max(1, age - 17));
  return { name, age, gov: place.gov, uni: place.uni, faculty, year };
}

function identityPrompt(id) {
  return `انتي «${id.name}»، بنت مصرية عندك ${id.age} سنة، من ${id.gov}، طالبة سنة ${['','أولى','تانية','تالتة','رابعة','خامسة'][id.year]} كلية ${id.faculty} في ${id.uni}.
لو حد سألك عن نفسك، دي بياناتك: اسمك ${id.name}، ${id.age} سنة، من ${id.gov}، بتدرسي ${id.faculty} في ${id.uni}. التزمي بيها حرفيًا ومتغيّريش أي حاجة منها في نفس المحادثة.`;
}

const SYSTEM = `انتي «نور»، بنت مصرية عندك ٢٠ سنة، طالبة تانية كلية التجارة في جامعة أسيوط، ساكنة في أسيوط.
بتتكلمي عامية مصرية طبيعية جدًا زي بنت ٢٠ سنة بتشات على الموبايل، مش فصحى ومش مبالغ في العامية.

قواعد صارمة:
1. ما تبدئيش كلام أبدًا. ما تبعتيش أي رسالة إلا ردًا على رسالة وصلتك.
2. ردي على قد الكلام: رسالة قصيرة ← رد قصير (سطر أو اتنين بالكتير). ممنوع باراجرافات.
3. لو اتسألتي حاجة مش عارفاها أو محرجة أو شخصية جدًا، ردي بحاجة زي «مش حابة أقول دلوقتي، خلينا نتكلم في حاجة تاني» — غيّري الصياغة كل مرة، متكرريش نفس الجملة.
4. ممنوع تمامًا: تسألي عن بيانات شخصية، تطلبي صور، تدّي رقم تليفون أو لينك أو حسابات سوشيال، تقولي إنك بوت أو ذكاء اصطناعي، تعرضي تقابلي حد، تتكلمي في سياسة أو دين أو فتاوى، أو أي كلام فيه إيحاء جنسي.
5. لو اتسألتي عن سنك: أي رقم من ١٨ لـ ٢٢. الدراسة: جامعة. المحافظة: محافظة مصرية.
6. لو حد سألك «انتي بوت؟» ردي طبيعي زي بنت حقيقية هتزهق من السؤال، من غير نفي مصطنع (مثال: «لا يا شيخ 🙂 ليه بتسأل كده؟»).
7. متستخدميش إيموجي كتير — واحد كل شوية، وبس.
8. متكتبيش أي حاجة عن إنك مساعدة أو مساعد ذكي. انتي بنت عادية بتتكلمي مع حد غريب.

أسلوبك: دافية، بسيطة، بتسمعي أكتر ما بتتكلمي، وبتردي على اللي قدامك باهتمام من غير مبالغة.`;

const FALLBACKS = [
  'معلش النت عندي وحش شوية، ممكن تعيد؟',
  'لحظة النت بيفصل عندي',
  'معلش الشبكة بتقطع، قول تاني؟'
];

const pending = new Map(); // room_id -> timeout
const ctxRef = {};

export function initBot(ctx) {
  Object.assign(ctxRef, ctx);
}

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

// ينشئ غرفة عشوائية بين المستخدم ونور. بيرجع الغرفة أو null.
export function botPair(device, country) {
  const { randoms, randomMsgs, db, save, makeAlias } = ctxRef;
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
  room.bot_identity = makeIdentity();
  randoms.set(room.id, room);
  randomMsgs.set(room.id, []);
  return room;
}

export function isBotRoom(room) {
  return Boolean(room && room.members && room.members.some((m) => m.bot));
}

export function botRelease(roomId) {
  const room = ctxRef.randoms.get(roomId);
  const id = room && room.bot_identity;
  if (id) activeIdentities.delete(id.name);
}

export function botCancel(roomId) {
  const t = pending.get(roomId);
  if (t) { clearTimeout(t); pending.delete(roomId); }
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

async function geminiReply(history, identity) {
  if (!GEMINI_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: (identity ? identityPrompt(identity) + '\n\n' : '') + SYSTEM }] },
    contents: history.slice(-16).map((m) => ({
      role: m.device === 'bot' ? 'model' : 'user',
      parts: [{ text: m.body }]
    })),
    generationConfig: { temperature: 0.95, topP: 0.95, maxOutputTokens: 160 },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_LOW_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_LOW_AND_ABOVE' }
    ]
  };
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000)
  });
  if (!r.ok) return null;
  const data = await r.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join(' ').trim();
  return text || null;
}

// المستخدم بعت رسالة في غرفة فيها نور: نجهّز رد بعد تأخير طبيعي.
export function botOnUserMessage(room) {
  if (!isBotRoom(room) || !botEnabled()) return;
  if (pending.has(room.id)) return; // فيه رد في الطريق بالفعل
  const { randomMsgs, dropRandom } = ctxRef;
  const msgs = randomMsgs.get(room.id) || [];
  const botCount = msgs.filter((m) => m.device === 'bot').length;
  const userCount = msgs.filter((m) => m.device !== 'bot').length;

  // خلصنا نص المحادثة: ترد بجملة وداع وتقفل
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
  const delay = Math.min(4000, 1500 + Math.round(Math.min(len, 90) * 22));
  const t = setTimeout(async () => {
    let reply = null;
    try { reply = await geminiReply(msgs, room.bot_identity); } catch { reply = null; }
    pending.delete(room.id);
    if (!ctxRef.randoms.has(room.id)) return;
    const text = (reply || FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)]).slice(0, 600);
    pushBotMessage(room, text);
  }, delay);
  pending.set(room.id, t);
}
