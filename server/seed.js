import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// بيانات عرض: المصري عامية مصرية، الخليجي خليجي، والأجانب إنجليزي.
// كل عنصر = محادثة، والرسايل جوّاها من أكتر من شخص.

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const nid = (p) => p + '_' + crypto.randomBytes(6).toString('hex');
const now = Date.now();
const ago = (h) => new Date(now - h * 3600 * 1000).toISOString();

const SEED = [
  {
    body: 'مش عارف أكمل دراسة ولا أشتغل. أنا في سنة تالتة والبيت محتاج فلوس، وأبويا مش بيتكلم في الموضوع ده خالص.',
    country: 'EG', alias: 42, mode: 'open', audience: 'any', hours: 2,
    msgs: [
      { by: 'owner', body: 'مش عارف أكمل دراسة ولا أشتغل. أنا في سنة تالتة والبيت محتاج فلوس، وأبويا مش بيتكلم في الموضوع ده خالص.', country: 'EG', alias: 42, hours: 2 },
      { by: 'guest', body: 'لا تاخذ القرار وانت مضغوط. اجلس معه مرة وحدة بجدول مكتوب: مصاريف السنة الجاية كم، والشغل بيدفع كم.', country: 'SA', alias: 33, hours: 1.6 },
      { by: 'guest', body: 'أنا اخترت أشتغل سنة ورجعت أكمل. مش نهاية الدنيا، بس خد بالك إن الرجوع بيبقى أصعب كل ما تطول.', country: 'EG', alias: 74, hours: 1.2 },
      { by: 'owner', body: 'الفكرة إني خايف أسيب سنة وأرجع ألاقي نفسي مش قادر أرجع تاني.', country: 'EG', alias: 42, hours: 0.9 },
      { by: 'guest', body: 'Maybe keep the enrollment and take the lighter semester, then work. Test it for one term before you decide anything big.', country: 'DE', alias: 9, hours: 0.5 }
    ]
  },
  {
    body: 'ازاي أقول لصاحبي إنه بيتكلم كتير ومش بيسيب حد يتكلم، من غير ما أزعله؟',
    country: 'EG', alias: 23, mode: 'open', audience: 'any', hours: 0.7,
    msgs: [
      { by: 'owner', body: 'ازاي أقول لصاحبي إنه بيتكلم كتير ومش بيسيب حد يتكلم، من غير ما أزعله؟ بنقعد مع بعض كتير وبيحصل ده كل مرة.', country: 'EG', alias: 23, hours: 0.7 },
      { by: 'guest', body: 'قولها في وقت هادي، وابدأ بإنك بتحبه. «بحب كلامك بس محتاج أقول رأيي» أسهل من إنك تسكت وتتخنق.', country: 'EG', alias: 61, hours: 0.4 },
      { by: 'guest', body: 'صار لي نفس الموقف. اللي نفع إني قلت له مرة واحدة بصراحة، وبعدها صرت أرفع إيدي وأضحك لما يطول.', country: 'SA', alias: 12, hours: 0.2 }
    ]
  },
  {
    body: "I've been living alone in a new country for 8 months and I have zero friends. How do you meet people without forcing it?",
    country: 'DE', alias: 8, mode: 'open', audience: 'any', hours: 9,
    msgs: [
      { by: 'owner', body: "I've been living alone in a new country for 8 months and I have zero friends. Work, home, that's it. How do you meet people without feeling like you're forcing it?", country: 'DE', alias: 8, hours: 9 },
      { by: 'guest', body: 'Been there for two years. What changed it for me was showing up at the same cafe and the same gym on the same days. Friendships come from repetition.', country: 'DE', alias: 21, hours: 7 },
      { by: 'guest', body: 'Try small groups around something you already like: running, chess, cooking. You sit next to people who have a reason to talk.', country: 'GB', alias: 44, hours: 5 },
      { by: 'guest', body: 'أنا مريت بحاجة زي دي. اللي وجعني أكتر إني كنت حاسس إني لوحدي وسط ناس. لو ده إحساسك، الكلام مع حد مختص مش رفاهية.', country: 'EG', alias: 66, hours: 2 }
    ]
  },
  {
    body: 'أشتغل من البيت من سنتين وصار ما أقدر أفصل بين الشغل والبيت. كيف أحط حدود؟',
    country: 'SA', alias: 17, mode: 'open', audience: 'same', hours: 5,
    msgs: [
      { by: 'owner', body: 'أشتغل من البيت من سنتين وصار ما أقدر أفصل بين الشغل والبيت. كيف أحط حدود بدون مشاكل مع المدير؟', country: 'SA', alias: 17, hours: 5 },
      { by: 'guest', body: 'حدد وقت إغلاق وبلّغ الفريق. أنا سويتها وصرت أحس بالذنب أسبوع، بعدها صار عادي والكل احترمه.', country: 'SA', alias: 58, hours: 3.2 }
    ]
  },
  {
    body: "I can't wake up early no matter what I try. Anyone got something that actually worked?",
    country: 'IN', alias: 31, mode: 'open', audience: 'any', hours: 26,
    msgs: [
      { by: 'owner', body: "I can't wake up early no matter what I try. Alarm across the room, sleeping earlier, nothing works. Anyone got something that actually worked?", country: 'IN', alias: 31, hours: 26 },
      { by: 'guest', body: 'What worked for me: alarm outside the room, a bottle of water next to it, and opening the curtains the moment I stand up.', country: 'IN', alias: 19, hours: 24 },
      { by: 'guest', body: 'لو بتسهر على الموبايل، سيب الموبايل في أوضة تانية قبل ما تنام. جرب ٣ أيام بس.', country: 'EG', alias: 51, hours: 22 }
    ]
  },
  {
    body: 'أنا مصري وبشتغل في تركيا. حد يعرف طريقة محترمة أطلب بيها زيادة في المرتب؟',
    country: 'TR', alias: 5, mode: 'open', audience: 'other', hours: 20,
    msgs: [
      { by: 'owner', body: 'أنا مصري وبشتغل في تركيا. حد يعرف طريقة محترمة أطلب بيها زيادة في المرتب من غير ما أخسر الشغل؟', country: 'TR', alias: 5, hours: 20 },
      { by: 'guest', body: 'جهّز قائمة بأكتر ٣ حاجات أنت عملتهم وفرقت مع الشغل، واطلب اجتماع ١٥ دقيقة. الكلام عن النتيجة، مش عن احتياجك.', country: 'EG', alias: 82, hours: 18 }
    ]
  },
  {
    body: 'وليت كنخاف نهضر فاي اجتماع. الصوت ديالي كيتبدل وكننسى الكلام. وقعت لحد آخر؟',
    country: 'MA', alias: 12, mode: 'open', audience: 'same', hours: 30,
    msgs: [
      { by: 'owner', body: 'وليت كنخاف نهضر فاي اجتماع. الصوت ديالي كيتبدل وكننسى الكلام. وقعت لحد آخر؟', country: 'MA', alias: 12, hours: 30 }
    ]
  },
  {
    body: "My father wants me to marry my cousin and I can't stand the idea. How do I say no without hurting him?",
    country: 'GB', alias: 77, mode: 'one2one', audience: 'any', hours: 36,
    msgs: [
      { by: 'owner', body: "My father wants me to marry my cousin and I can't stand the idea. I don't know how to say no without hurting him.", country: 'GB', alias: 77, hours: 36 }
    ]
  }
];

const db = { rooms: [], messages: [], reports: [], devices: {} };

for (const s of SEED) {
  const id = nid('c');
  const owner = 'seed_' + crypto.randomBytes(6).toString('hex');
  db.devices[owner] = { token: owner, created_at: ago(s.hours), last_post_at: ago(s.hours), msgs: [], banned: false, ban_reason: null };
  const members = [{ device: owner, country: s.country, alias: s.alias, joined_at: ago(s.hours) }];

  for (const m of s.msgs) {
    if (m.by === 'owner') continue;
    const gd = 'seed_' + crypto.randomBytes(6).toString('hex');
    db.devices[gd] = { token: gd, created_at: ago(m.hours), last_post_at: null, msgs: [], banned: false, ban_reason: null };
    members.push({ device: gd, country: m.country, alias: m.alias, joined_at: ago(m.hours) });
  }

  db.rooms.push({
    id, body: s.body, country: s.country, alias: s.alias, mode: s.mode, audience: s.audience,
    created_at: ago(s.hours), device: owner, hidden: false, hidden_reason: null, parent_id: null, members
  });

  for (const m of s.msgs) {
    const member = members.find((x) => x.alias === m.alias) || members[0];
    db.messages.push({
      id: nid('m'), room_id: id, device: member.device, country: m.country, alias: m.alias,
      body: m.body, created_at: ago(m.hours), hidden: false
    });
  }
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.writeFileSync(FILE, JSON.stringify(db, null, 1));
console.log(`اتعملت بيانات تجريبية: ${db.rooms.length} محادثة، ${db.messages.length} رسالة`);
