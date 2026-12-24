// فلتر الكلمات + قواعد الحظر — كل المطابقة على نص مُطبّع (من غير تشكيل، وموحّد الحروف)

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(AR_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// collapse أي حرف متكرر أكتر من مرة (شرررموط -> شرموط)
function aggr(s) {
  return s.replace(/(\p{L})\1+/gu, '$1');
}

const INSULTS_AR = [
  'شرموط', 'شرموطه', 'عرص', 'معرص', 'خول', 'قحبه', 'قحب', 'زانيه', 'زاني', 'عاهر', 'داعر',
  'مومس', 'منيك', 'متناك', 'بتتناك', 'نيك', 'طيز', 'خرا', 'خره', 'زباله', 'حقير', 'تافه',
  'وسخ', 'قذر', 'سافل', 'وقح', 'حيوان', 'كلب', 'كلاب', 'خنزير', 'خنازير', 'حمار', 'حمير',
  'بغل', 'بغال', 'غبي', 'اغبياء', 'عبيط', 'اهبل', 'معتوه', 'متخلف', 'يلعن', 'لعنه',
  'زفت', 'قذاره', 'ابن الحرام', 'حقير', 'تافه'
];

const INSULTS_EN = [
  'fuck', 'fucking', 'fucked', 'shit', 'bullshit', 'bitch', 'asshole', 'dick', 'cunt',
  'bastard', 'slut', 'whore', 'retard', 'idiot', 'stupid', 'moron', 'dumbass',
  'motherfucker', 'scumbag', 'loser', 'trash'
];

// إساءة لجنسية/عرق — حظر فوري
const ETHNIC_SLURS = [
  'nigger', 'nigga', 'faggot', 'chink', 'paki', 'kike', 'spic', 'wetback', 'raghead', 'towelhead'
];

const NATIONALITIES = [
  'مصري', 'مصريه', 'سعودي', 'سعوديه', 'سوري', 'سوريه', 'لبناني', 'لبنانيه', 'فلسطيني',
  'فلسطينيه', 'اردني', 'اردنيه', 'عراقي', 'عراقيه', 'يمني', 'يمنيه', 'سوداني', 'سودانيه',
  'ليبي', 'ليبيه', 'تونسي', 'تونسيه', 'جزائري', 'جزائريه', 'مغربي', 'مغربيه', 'كويتي',
  'اماراتي', 'قطري', 'بحريني', 'عماني', 'تركي', 'تركيه', 'هندي', 'هنديه', 'باكستاني',
  'بنغلاديشي', 'فلبيني', 'سريلانكي', 'نيبالي', 'اندونيسي', 'اثيوبي', 'نيجيري', 'امريكي',
  'انجليزي', 'فرنسي', 'الماني', 'ايطالي', 'اسباني', 'روسي', 'صيني', 'افغاني', 'ايراني',
  'بريطاني', 'هولندي', 'يوناني', 'برازيلي', 'مكسيكي'
];

const COUNTRIES = [
  'مصر', 'السعوديه', 'سوريا', 'لبنان', 'فلسطين', 'الاردن', 'العراق', 'اليمن', 'السودان',
  'ليبيا', 'تونس', 'الجزائر', 'المغرب', 'الكويت', 'الامارات', 'قطر', 'البحرين', 'عمان',
  'تركيا', 'الهند', 'باكستان', 'بنغلاديش', 'الفلبين', 'سريلانكا', 'نيبال', 'اندونيسيا',
  'اثيوبيا', 'نيجيريا', 'امريكا', 'انجلترا', 'بريطانيا', 'فرنسا', 'المانيا', 'ايطاليا',
  'اسبانيا', 'روسيا', 'الصين', 'افغانستان', 'ايران'
];

const DANGER = [
  'هقتل نفسي', 'اقتل نفسي', 'هذبح نفسي', 'هانهي حياتي', 'هاءنهي حياتي', 'عايز اموت',
  'عايزه اموت', 'اتمني اموت', 'مش عايز اعيش', 'مش عايزه اعيش', 'هاذي نفسي', 'هؤذي نفسي',
  'جرحت نفسي', 'بجرح نفسي', 'انتحار', 'انتحر', 'suicide', 'kill myself', 'end my life',
  'want to die', 'self harm', 'selfharm',
  'هقتلك', 'هقتل حد', 'هذبحك', 'هحرقك', 'هفجرك', 'هكسر عضمك', 'هخلص منك', 'threaten to kill'
];

const AR_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل', 'يا'];
const AR_SUFFIXES = ['يين', 'ين', 'ون', 'ات', 'يه', 'ية', 'ها', 'هم', 'كم', 'نا', 'ه', 'ي'];

// جذع تقريبي: بيشيل السوابق واللواحق الشائعة عشان «المصريين» توصل لـ«مصري»
function stems(word) {
  const out = new Set([word]);
  for (const s of AR_SUFFIXES) {
    if (word.endsWith(s) && word.length > s.length + 1) out.add(word.slice(0, -s.length));
  }
  return out;
}

function setOf(arr) {
  const set = new Set();
  for (const w of arr) for (const st of stems(aggr(norm(w)))) set.add(st);
  return set;
}

const S_INSULTS_AR = setOf(INSULTS_AR);
const S_INSULTS_EN = setOf(INSULTS_EN);
const S_SLURS = setOf(ETHNIC_SLURS);
const S_NATIONAL = setOf([...NATIONALITIES, ...COUNTRIES]);
const DANGER_N = DANGER.map((p) => aggr(norm(p)));

function variants(token) {
  const out = new Set([token]);
  for (const p of AR_PREFIXES) {
    if (token.startsWith(p) && token.length > p.length + 1) out.add(token.slice(p.length));
  }
  return out;
}

// كل الصيغ اللي بنطابق بيها كلمة: من غير سوابق + من غير لواحق
function forms(token) {
  const out = new Set();
  for (const v of variants(token)) for (const st of stems(aggr(v))) out.add(st);
  return out;
}

function findInsult(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    for (const f of forms(tokens[i])) {
      if (S_INSULTS_AR.has(f) || S_INSULTS_EN.has(f)) return { i, form: f };
    }
  }
  return null;
}

function findSlur(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    for (const f of forms(tokens[i])) if (S_SLURS.has(f)) return { i, form: f };
  }
  return null;
}

function nationalityIndexes(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    for (const f of forms(tokens[i])) {
      if (S_NATIONAL.has(f)) { out.push(i); break; }
    }
  }
  return out;
}

/**
 * @returns {{danger:boolean, ban:boolean, blocked:boolean, reason:string|null}}
 */
export function moderate(text) {
  const n = norm(text);
  const agg = aggr(n);
  const tokens = n.split(' ').filter(Boolean);

  // 1) كلام خطر: إيذاء نفس أو تهديد
  for (const phrase of DANGER_N) {
    if (agg.includes(phrase) || n.includes(phrase)) {
      return { danger: true, ban: false, blocked: false, reason: 'danger' };
    }
  }

  // 2) إساءة لجنسية/بلد أو عرق = حظر فوري
  const slur = findSlur(tokens);
  if (slur) return { danger: false, ban: true, blocked: false, reason: 'hate_speech' };

  const insult = findInsult(tokens);
  // السب اللي بيفتح باب الحظر لازم يكون جنب الجنسية/البلد،
  // عشان «أنا مصري وحاسس إني فاشل» ميبقاش حظر
  if (insult) {
    const nat = nationalityIndexes(tokens);
    if (nat.some((i) => Math.abs(i - insult.i) <= 2)) {
      return { danger: false, ban: true, blocked: false, reason: 'nationality_abuse' };
    }
  }

  // 3) سب عادي = البوست مرفوض
  if (insult) return { danger: false, ban: false, blocked: true, reason: 'profanity' };

  return { danger: false, ban: false, blocked: false, reason: null };
}
