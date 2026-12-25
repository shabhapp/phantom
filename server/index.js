import express from 'express';
import geoip from 'geoip-lite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, save } from './db.js';
import { moderate } from './moderation.js';
import { SITE_NAME, SITE_TITLE, SITE_TAGLINE, SITE_DESC } from '../brand.js';
import { initBot, botReady, botPair, botPairBusy, botAtCapacity, botOnUserMessage, botCancel, botRelease, PAIR_DELAY_MS } from './bot.js';
import { adminEnabled, adminAuthed, adminPage, stats as adminStats, events as adminEvents, usersTable } from './admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const DAY = 24 * 60 * 60 * 1000;
const ROOM_MIN = 12;
const ROOM_MAX = 700;
const MSG_MAX = 700;
const MSGS_PER_HOUR = 60;
const REPORT_HIDE_AT = 3;
const FALLBACK_COUNTRY = process.env.DEV_FALLBACK_COUNTRY || null;
const BASE_URL = process.env.PUBLIC_BASE_URL || null;

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

const nid = (p) => p + '_' + crypto.randomBytes(6).toString('hex');

const HELP = {
  title: 'انت مش لوحدك',
  body: 'لو انت في خطر دلوقتي أو بتفكر تأذي نفسك، اتكلم مع حد فورًا.',
  lines: ['الإسعاف في مصر: 123', 'خط الصحة النفسية في مصر: 08008880700', 'لو انت بره مصر: رقم الطوارئ في بلدك'],
  note: 'المحادثة اتخفت ومش هتظهر لأي حد. لو محتاج تكلم حد، الأرقام فوق.'
};

function countryName(cc) {
  if (!cc || cc === 'XX') return 'بلد غير معروف';
  try { return new Intl.DisplayNames(['ar'], { type: 'region' }).of(cc) || cc; } catch { return cc; }
}
const flagEmoji = (cc) => (!cc || cc === 'XX' ? '🌍' : cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0))));

function countryOf(req) {
  const raw = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || '';
  const ip = raw.replace(/^::ffff:/, '');
  const hit = geoip.lookup(ip);
  if (hit && hit.country) return hit.country;
  if (FALLBACK_COUNTRY) return FALLBACK_COUNTRY;
  return 'XX';
}
// حضور: مين فاتح الموقع دلوقتي (في الذاكرة، مش بيتخزن)
const presence = new Map();
function touchPresence(token) {
  if (token) presence.set(token, Date.now());
}
function onlineNow() {
  const cut = Date.now() - 5 * 60 * 1000;
  let n = 0;
  for (const [, t] of presence) if (t >= cut) n += 1;
  return n;
}

function deviceOf(req) {
  const d = String(req.headers['x-device'] || '').trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(d) ? d : null;
}
function deviceRecord(token) {
  if (!db.devices[token]) {
    db.devices[token] = { token, created_at: new Date().toISOString(), last_post_at: null, msgs: [], banned: false, ban_reason: null };
  }
  db.devices[token].last_seen = new Date().toISOString();
  if (!Array.isArray(db.devices[token].msgs)) db.devices[token].msgs = [];
  return db.devices[token];
}
function banDevice(token, reason) {
  const d = deviceRecord(token);
  d.banned = true; d.ban_reason = reason; d.banned_at = new Date().toISOString();
  for (const r of db.rooms) if (r.device === token) { r.hidden = true; r.hidden_reason = 'ban'; }
  for (const m of db.messages) if (m.device === token) m.hidden = true;
  save();
}
const rnd = (n) => 1 + Math.floor(Math.random() * n);
// محادثات الغريب: في الذاكرة بس. مفيش كتابة على القرص، وبتتمسح فور القفل.
const randoms = new Map(); // id -> room
const randomMsgs = new Map(); // id -> [messages]

const roomMessages = (id) => (randoms.has(id)
  ? (randomMsgs.get(id) || []).filter((m) => !m.hidden)
  : db.messages.filter((m) => m.room_id === id && !m.hidden)
).sort((a, b) => a.created_at.localeCompare(b.created_at));

function dropRandom(id) {
  const r0 = randoms.get(id);
  if (r0) {
    if (!db.stats) db.stats = { closed: 0, dur_sum: 0, dur_count: 0 };
    const born = new Date(r0.created_at || Date.now()).getTime();
    db.stats.closed += 1;
    db.stats.dur_sum += Math.max(0, Date.now() - born);
    db.stats.dur_count += 1;
    save();
  }
  botCancel(id);
  botRelease(id);
  randoms.delete(id);
  randomMsgs.delete(id);
}

function hardDeleteRoom(room) {
  if (!room) return;
  if (randoms.has(room.id)) { dropRandom(room.id); return; }
  const ids = new Set([room.id]);
  db.rooms.filter((r) => r.parent_id === room.id).forEach((r) => ids.add(r.id));
  db.rooms = db.rooms.filter((r) => !ids.has(r.id));
  db.messages = db.messages.filter((m) => !ids.has(m.room_id));
  db.reports = db.reports.filter((r) => !(r.target_type === 'room' && ids.has(r.target_id)));
  save();
}

const RANDOM_IDLE = 5 * 60 * 1000;
const BLOCK_MS = 60 * 60 * 1000;
const randomBlocks = new Map(); // device -> blocked until (ms)

function isRandomBlocked(device) {
  const until = randomBlocks.get(device);
  if (!until) return 0;
  if (Date.now() > until) { randomBlocks.delete(device); return 0; }
  return until;
}
const OPEN_TTL = 24 * 3600 * 1000;
function sweep() {
  const now = Date.now();
  for (const [id, room] of randoms) {
    const seen = new Date(room.last_seen || room.created_at).getTime();
    if (now - seen > RANDOM_IDLE) dropRandom(id);
  }
  const old = db.rooms.filter((r) => !randoms.has(r.id) && now - new Date(lastAt(r)).getTime() > OPEN_TTL);
  for (const r of old) hardDeleteRoom(r);
}
setInterval(sweep, 20 * 1000).unref?.();
const isMember = (room, device) => !!device && room.members.some((m) => m.device === device);

function lastAt(room) {
  const msgs = roomMessages(room.id);
  return msgs.length ? msgs[msgs.length - 1].created_at : room.created_at;
}

function roomView(room, device) {
  const msgs = roomMessages(room.id);
  const other = room.mode === 'random'
    ? room.members.find((m) => m.device !== device && !m.left) || room.members.find((m) => m.device !== device)
    : null;
  const country = other ? other.country : room.country;
  return {
    id: room.id,
    body: room.body,
    country,
    country_name: countryName(country),
    alias: (other && other.alias) || room.alias || 1,
    mode: room.mode,
    audience: room.audience,
    created_at: room.created_at,
    last_at: lastAt(room),
    members_count: room.members.length,
    messages_count: msgs.length,
    is_owner: device === room.device,
    is_member: isMember(room, device)
  };
}

function canJoin(room, country) {
  if (room.mode === 'one2one') return { ok: true, reason: null };
  if (room.audience === 'any') return { ok: true, reason: null };
  if (!country || country === 'XX') return { ok: false, reason: 'مش قادرين نحدد بلدك، والمحادثة دي مخصصة لبلد معين.' };
  if (room.audience === 'same' && country !== room.country) return { ok: false, reason: `المحادثة دي مفتوحة لـ${countryName(room.country)} بس.` };
  if (room.audience === 'other' && country === room.country) return { ok: false, reason: 'صاحب المحادثة طالب ناس من بره بلده.' };
  return { ok: true, reason: null };
}

function addMember(room, device, country) {
  if (isMember(room, device)) return room.members.find((m) => m.device === device);
  const used = new Set(room.members.map((m) => m.alias));
  let alias = rnd(99);
  let guard = 0;
  while (used.has(alias) && guard++ < 60) alias = rnd(99);
  const member = { device, country, alias, joined_at: new Date().toISOString() };
  room.members.push(member);
  save();
  return member;
}

/* ---------------- API ---------------- */

app.use((req, res, next) => { touchPresence(deviceOf(req)); next(); });

app.get('/api/config', (req, res) => {
  res.json({
    online: onlineNow(),
    room_min: ROOM_MIN, room_max: ROOM_MAX, msg_max: MSG_MAX,
    report_hide_at: REPORT_HIDE_AT, daily_rooms: 1,
    site_url: BASE_URL || `${req.protocol}://${req.get('host')}`
  });
});

app.get('/api/rooms', (req, res) => {
  const device = deviceOf(req);
  const country = countryOf(req);
  const scopeParam = String(req.query.scope || 'auto');
  const all = db.rooms.filter((r) => !r.hidden && !r.parent_id && r.mode !== 'random');
  const local = country && country !== 'XX' ? all.filter((r) => r.country === country) : [];
  let scope = scopeParam === 'world' ? 'world' : 'local';
  let list = scope === 'local' ? local : all;
  let emptyLocal = false;
  if (scope === 'local' && list.length === 0) { emptyLocal = true; scope = 'world'; list = all; }
  const sorted = [...list].sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  res.json({
    online: onlineNow(),
    country, country_name: countryName(country), scope, empty_local: emptyLocal,
    local_count: local.length, world_count: all.length,
    rooms: sorted.slice(0, 40).map((r) => roomView(r, device))
  });
});

app.post('/api/rooms', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const rec = deviceRecord(device);
  if (rec.banned) return res.status(403).json({ banned: true, reason: rec.ban_reason || 'ban' });

  const body = String(req.body?.body || '').trim();
  if (body.length < ROOM_MIN) return res.status(400).json({ error: 'short', min: ROOM_MIN });
  if (body.length > ROOM_MAX) return res.status(400).json({ error: 'long', max: ROOM_MAX });
  const mode = req.body?.mode === 'one2one' ? 'one2one' : 'open';
  const audience = ['any', 'same', 'other'].includes(req.body?.audience) ? req.body.audience : 'any';
  const country = countryOf(req);
  const m = moderate(body);

  if (m.danger) {
    const room = {
      id: nid('c'), body, country, alias: rnd(99), mode, audience,
      created_at: new Date().toISOString(), device, hidden: true, hidden_reason: 'danger',
      members: [], parent_id: null
    };
    db.rooms.push(room); save();
    return res.json({ ok: true, hidden: true, help: HELP, room_id: room.id });
  }
  if (m.ban) { banDevice(device, m.reason); return res.status(403).json({ banned: true, reason: m.reason }); }
  if (m.blocked) return res.status(400).json({ error: 'blocked', reason: m.reason });

  const last = rec.last_post_at ? new Date(rec.last_post_at).getTime() : 0;
  if (last && Date.now() - last < DAY) {
    return res.status(429).json({ error: 'daily_limit', next_at: new Date(last + DAY).toISOString() });
  }

  const room = {
    id: nid('c'), body, country, alias: rnd(99), mode, audience,
    created_at: new Date().toISOString(), device, hidden: false, hidden_reason: null,
    members: [{ device, country, alias: 0, joined_at: new Date().toISOString() }], parent_id: null
  };
  room.members[0].alias = room.alias;
  db.rooms.push(room);
  rec.last_post_at = room.created_at;
  save();
  res.json({ ok: true, room: roomView(room, device) });
});


// ---------- وضع الغريب العشوائي ----------
if (!Array.isArray(db.queue)) db.queue = [];
const QUEUE_TTL = 2 * 60 * 1000;

function queuePrune() {
  const cut = Date.now() - QUEUE_TTL;
  db.queue = db.queue.filter((q) => new Date(q.at).getTime() >= cut);
}
function inQueue(device) { queuePrune(); return db.queue.some((q) => q.device === device); }
function leaveQueue(device) { db.queue = db.queue.filter((q) => q.device !== device); }
function randomRoomOf(device) {
  for (const r of randoms.values()) {
    if (!r.closed && r.members.some((m) => m.device === device && !m.left)) return r;
  }
  return undefined;
}
function makeAlias() { return 1 + Math.floor(Math.random() * 99); }

initBot({ randoms, randomMsgs, db, save, makeAlias, dropRandom });

function tryPair(device, country) {
  queuePrune();
  if (isRandomBlocked(device)) return null;
  const mate = db.queue.find((q) => q.device !== device && !isRandomBlocked(q.device));
  if (!mate) return null;
  leaveQueue(device); leaveQueue(mate.device);
  const now = new Date().toISOString();
  const room = {
    id: 'c_' + Math.random().toString(36).slice(2, 10),
    body: 'محادثة عشوائية',
    country, alias: makeAlias(), mode: 'random', audience: 'any',
    device, created_at: now, last_at: now, hidden: false,
    members: [
      { device, country, alias: makeAlias(), joined_at: now },
      { device: mate.device, country: mate.country, alias: makeAlias(), joined_at: now }
    ]
  };
  room.last_seen = now;
  randoms.set(room.id, room);
  randomMsgs.set(room.id, []);
  return room;
}

// جهاز اختبار: بيدخل بـ ?bot_test=<ADMIN_TOKEN> ومبيتحسبش في عدّاد نور
function isBotTest(req) {
  const a = String(process.env.ADMIN_TOKEN || '');
  const t = String(req.query.bot_test || '');
  return a.length > 0 && t === a;
}

app.post('/api/random/join', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device' });
  const country = countryOf(req);
  const rec = deviceRecord(device);
  if (rec.banned) return res.status(403).json({ banned: true });
  const blockedUntil = isRandomBlocked(device);
  if (blockedUntil) return res.status(403).json({ error: 'random_blocked', until: new Date(blockedUntil).toISOString() });
  const open = randomRoomOf(device);
  if (open) return res.json({ ok: true, room_id: open.id, waiting: false });
  const room = tryPair(device, country);
  if (room) return res.json({ ok: true, room_id: room.id, waiting: false });
  if (!inQueue(device)) db.queue.push({ device, country, at: new Date().toISOString(), bot_at: Date.now() + PAIR_DELAY_MS, test: isBotTest(req) });
  save();
  return res.json({ ok: true, waiting: true, online: onlineNow() });
});

app.get('/api/random/status', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device' });
  const open = randomRoomOf(device);
  if (open) return res.json({ room_id: open.id, waiting: false });
  if (inQueue(device)) {
    const room = tryPair(device, countryOf(req));
    if (room) return res.json({ room_id: room.id, waiting: false });
    queuePrune();
    const q = db.queue.find((x) => x.device === device);
    if (q && botReady() && Date.now() >= (q.bot_at || 0)) {
      const test = Boolean(q.test);
      const botRoom = botPair(device, countryOf(req), test) || (botAtCapacity() ? botPairBusy(device, countryOf(req), test) : null);
      if (botRoom) { leaveQueue(device); save(); return res.json({ room_id: botRoom.id, waiting: false }); }
    }
    return res.json({ waiting: true, online: onlineNow() });
  }
  return res.json({ waiting: false, room_id: null });
});

app.post('/api/random/skip', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device' });
  const room = randomRoomOf(device);
  if (room) dropRandom(room.id);
  leaveQueue(device);
  const next = tryPair(device, countryOf(req));
  if (next) return res.json({ ok: true, room_id: next.id, waiting: false });
  db.queue.push({ device, country: countryOf(req), at: new Date().toISOString(), bot_at: Date.now() + PAIR_DELAY_MS });
  save();
  return res.json({ ok: true, waiting: true, online: onlineNow() });
});

function findRoom(id) { return randoms.get(id) || db.rooms.find((r) => r.id === id); }

app.get('/api/rooms/:id', (req, res) => {
  const device = deviceOf(req);
  const room = findRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'not_found' });
  const member = isMember(room, device);
  if (randoms.has(room.id) && !member) return res.status(403).json({ error: 'private' });
  if (randoms.has(room.id)) room.last_seen = new Date().toISOString();
  if (room.hidden && !member) return res.status(404).json({ error: 'not_found' });
  if (room.parent_id && !member) return res.status(403).json({ error: 'private' });
  const country = countryOf(req);
  const canJoinNow = member ? { ok: true, reason: null } : canJoin(room, country);
  res.json({
    room: roomView(room, device),
    messages: roomMessages(room.id).map((m) => ({
      id: m.id, body: m.body, country: m.country, country_name: countryName(m.country),
      alias: m.alias, created_at: m.created_at, mine: m.device === device
    })),
    is_member: member,
    can_join: canJoinNow,
    viewer_country: country,
    viewer_country_name: countryName(country),
    help: room.hidden_reason === 'danger' && room.device === device ? HELP : null
  });
});

app.post('/api/rooms/:id/join', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const rec = deviceRecord(device);
  if (rec.banned) return res.status(403).json({ banned: true, reason: rec.ban_reason || 'ban' });
  const room = findRoom(req.params.id);
  if (!room || room.hidden) return res.status(404).json({ error: 'not_found' });
  const country = countryOf(req);
  if (room.mode === 'random') return res.status(403).json({ error: 'private' });

  if (room.mode === 'one2one' && room.device !== device) {
    // كلام خاص بين صاحب المحادثة واللي داخل
    const existing = db.rooms.find((r) => r.parent_id === room.id && r.device === room.device && r.members.some((m) => m.device === device));
    if (existing) return res.json({ ok: true, room_id: existing.id, private: true });
    const guest = { device, country, alias: rnd(99), joined_at: new Date().toISOString() };
    const priv = {
      id: nid('c'), body: room.body, country: room.country, alias: room.alias, mode: 'one2one',
      audience: 'any', created_at: new Date().toISOString(), device: room.device,
      hidden: false, hidden_reason: null, parent_id: room.id,
      members: [{ device: room.device, country: room.country, alias: room.alias, joined_at: room.created_at }, guest]
    };
    db.rooms.push(priv); save();
    return res.json({ ok: true, room_id: priv.id, private: true });
  }

  const check = canJoin(room, country);
  if (!check.ok) return res.status(403).json({ error: 'audience', reason: check.reason });
  addMember(room, device, country);
  res.json({ ok: true, room_id: room.id, private: false });
});

app.post('/api/rooms/:id/private', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const room = findRoom(req.params.id);
  if (!room || room.hidden) return res.status(404).json({ error: 'not_found' });
  const parent = room.parent_id ? findRoom(room.parent_id) : room;
  if (parent.device === device) return res.status(400).json({ error: 'owner' });
  const me = room.members.find((m) => m.device === device);
  if (!me) return res.status(403).json({ error: 'join_first' });

  const existing = db.rooms.find((r) => r.parent_id === parent.id && r.members.some((m) => m.device === device));
  if (existing) return res.json({ ok: true, room_id: existing.id });

  const priv = {
    id: nid('c'), body: parent.body, country: parent.country, alias: parent.alias, mode: 'one2one',
    audience: 'any', created_at: new Date().toISOString(), device: parent.device,
    hidden: false, hidden_reason: null, parent_id: parent.id,
    members: [
      { device: parent.device, country: parent.country, alias: parent.alias, joined_at: parent.created_at },
      { device, country: me.country, alias: me.alias, joined_at: new Date().toISOString() }
    ]
  };
  db.rooms.push(priv); save();
  res.json({ ok: true, room_id: priv.id });
});

app.post('/api/rooms/:id/messages', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const rec = deviceRecord(device);
  if (rec.banned) return res.status(403).json({ banned: true, reason: rec.ban_reason || 'ban' });
  const room = findRoom(req.params.id);
  if (!room || room.hidden) return res.status(404).json({ error: 'not_found' });
  const me = room.members.find((m) => m.device === device);
  if (!me) return res.status(403).json({ error: 'join_first' });

  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'empty' });
  if (body.length > MSG_MAX) return res.status(400).json({ error: 'long', max: MSG_MAX });

  const m = moderate(body);
  if (m.ban) { banDevice(device, m.reason); return res.status(403).json({ banned: true, reason: m.reason }); }
  if (m.blocked) return res.status(400).json({ error: 'blocked', reason: m.reason });
  if (m.danger) return res.json({ ok: true, help: HELP });

  const now = Date.now();
  rec.msgs = rec.msgs.filter((t) => now - t < 3600 * 1000);
  if (rec.msgs.length >= MSGS_PER_HOUR) return res.status(429).json({ error: 'rate', message: 'رسايل كتير في وقت قصير. استنى شوية.' });

  const msg = {
    id: nid('m'), room_id: room.id, device, country: me.country, alias: me.alias,
    body, created_at: new Date().toISOString(), hidden: false
  };
  if (randoms.has(room.id)) {
    if (!randomMsgs.has(room.id)) randomMsgs.set(room.id, []);
    randomMsgs.get(room.id).push(msg);
    room.last_seen = new Date().toISOString();
    botOnUserMessage(room);
  } else {
    db.messages.push(msg);
    save();
  }
  rec.msgs.push(now);
  res.json({ ok: true, messages: roomMessages(room.id).map((x) => ({ id: x.id, body: x.body, mine: x.device === device, alias: x.alias, country: x.country, country_name: countryName(x.country), created_at: x.created_at })) });
});

app.post('/api/report', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const { type, id } = req.body || {};

  // بلاغ جوه محادثة غريب: الغرفة بتتقفل على الطرفين، والجهاز المبلَّغ عنه بيتحظر من الإقران ساعة
  const rnd = randoms.get(id) ||
    [...randoms.values()].find((r) => (randomMsgs.get(r.id) || []).some((m) => m.id === id));
  if (rnd) {
    const other = rnd.members.find((m) => m.device !== device);
    if (other) randomBlocks.set(other.device, Date.now() + BLOCK_MS);
    db.random_reports = (db.random_reports || 0) + 1;
    dropRandom(rnd.id);
    save();
    return res.json({ ok: true, closed: true });
  }

  const target = type === 'message' ? db.messages.find((m) => m.id === id) : db.rooms.find((r) => r.id === id);
  if (!target) return res.status(404).json({ error: 'not_found' });
  const kind = type === 'message' ? 'message' : 'room';
  if (!db.reports.some((r) => r.target_type === kind && r.target_id === id && r.device === device)) {
    db.reports.push({ id: nid('rep'), target_type: kind, target_id: id, device, created_at: new Date().toISOString() });
  }
  const count = new Set(db.reports.filter((r) => r.target_type === kind && r.target_id === id).map((r) => r.device)).size;
  if (count >= REPORT_HIDE_AT && !target.hidden) { target.hidden = true; target.hidden_reason = 'reports'; }
  save();
  res.json({ ok: true, reports: count, hidden: !!target.hidden });
});

app.delete('/api/rooms/:id', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const room = findRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'not_found' });
  if (room.device !== device) return res.status(403).json({ error: 'forbidden' });
  hardDeleteRoom(room);
  res.json({ ok: true });
});

app.get('/api/mine', (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: 'device_required' });
  const rooms = db.rooms
    .filter((r) => !r.hidden && isMember(r, device))
    .sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
    .map((r) => {
      const msgs = roomMessages(r.id);
      const last = msgs.length ? msgs[msgs.length - 1] : null;
      return {
        ...roomView(r, device),
        role: r.device === device ? 'owner' : 'guest',
        last_message: last ? last.body : null,
        last_message_mine: last ? last.device === device : false
      };
    });
  res.json({ rooms });
});

/* ---------------- صفحات المشاركة + OG ---------------- */

const distDir = path.join(__dirname, '..', 'dist');
const baseUrlOf = (req) => BASE_URL || `${req.protocol}://${req.get('host')}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function siteOg() {
  const t = SITE_TITLE;
  return [
    `<title>${esc(t)}</title>`,
    `<meta name="google-site-verification" content="5orY3x6Rtrgb7yS1AJ-4upMZcya3BgK5DHxSNTP9CLg">`,
    `<meta name="description" content="${esc(SITE_DESC)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${esc(t)}">`,
    `<meta property="og:description" content="${esc(SITE_DESC)}">`,
    `<meta property="og:image" content="/og-default.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:locale" content="ar_EG">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(t)}">`,
    `<meta name="twitter:description" content="${esc(SITE_DESC)}">`,
    `<meta name="twitter:image" content="/og-default.png">`
  ].join('\n    ');
}

function ogTags(room) {
  const title = room.body.replace(/\s+/g, ' ').slice(0, 90);
  const msgs = roomMessages(room.id).length;
  const desc = `${flagEmoji(room.country)} ${countryName(room.country)} · ${room.alias} — محادثة ${room.mode === 'one2one' ? 'خاصة' : 'مفتوحة'} · ${msgs} رسالة — ادخل اتكلم`;
  return [
    `<title>${esc(title)} | ${SITE_NAME}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="/c/${room.id}">`,
    `<meta property="og:image" content="/og-default.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:locale" content="ar_EG">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="/og-default.png">`
  ].join('\n    ');
}

app.get('/c/:id', (req, res, next) => {
  const room = findRoom(req.params.id);
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) return next();
  let html = fs.readFileSync(indexFile, 'utf8');
  if (!room || room.hidden) return res.status(404).type('html').send(html.replace('<!--OG-->', siteOg()));
  html = html.replace('<!--OG-->', ogTags(room).replace(/content="\/(og-default|flags)/g, `content="${baseUrlOf(req)}/$1`));
  res.type('html').send(html);
});

/* ---------------- إدارة + تقييم ---------------- */
app.use('/admin', (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });

app.get('/admin', (req, res) => {
  if (!adminEnabled() || !adminAuthed(req)) return res.status(404).type('text').send('Not found');
  res.type('html').send(adminPage());
});
app.get('/admin/stats', (req, res) => {
  if (!adminEnabled() || !adminAuthed(req)) return res.status(404).json({ error: 'not_found' });
  res.json(adminStats(db, randoms));
});
app.get('/admin/users', (req, res) => {
  if (!adminEnabled() || !adminAuthed(req)) return res.status(404).json({ error: 'not_found' });
  res.json(usersTable(db));
});
app.get('/admin/events', (req, res) => {
  if (!adminEnabled() || !adminAuthed(req)) return res.status(404).json({ error: 'not_found' });
  res.json(adminEvents(db));
});
// عدّاد نور: كام جهاز حقيقي استهلك مكان من العشرة. ?reset=1 بيصفّره.
app.get('/admin/bot', (req, res) => {
  if (!adminEnabled() || !adminAuthed(req)) return res.status(404).json({ error: 'not_found' });
  const users = Array.isArray(db.bot_users) ? db.bot_users : [];
  if (String(req.query.reset || '') === '1') {
    db.bot_users = [];
    save();
    return res.json({ reset: true, bot_users: 0, max: Number(process.env.BOT_MAX_USERS || 10) });
  }
  res.json({ bot_users: users.length, max: Number(process.env.BOT_MAX_USERS || 10), enabled: botReady() });
});

app.post('/api/rating', (req, res) => {
  const score = Number(req.body?.score);
  if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ error: 'bad_score' });
  if (!db.rating) db.rating = { sum: 0, count: 0 };
  db.rating.sum += score;
  db.rating.count += 1;
  save();
  res.json({ ok: true });
});

const BASE_OF = (req) => BASE_URL || `${req.protocol}://${req.get('host')}`;

app.get('/googleb23c0a05c5e0bcff.html', (req, res) => {
  res.type('text/html').send('google-site-verification: googleb23c0a05c5e0bcff.html');
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin/\n\nSitemap: ${BASE_OF(req)}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const b = BASE_OF(req);
  const pages = ['/', '/rules', '/privacy', '/terms'];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((x) => `  <url><loc>${b}${x}</loc><changefreq>weekly</changefreq></url>`)
    .join('\n')}\n</urlset>\n`;
  res.type('application/xml').send(body);
});

const SEO_BLOCK = `
    <section dir="rtl" class="seo-block" style="max-width:60ch;margin:28px auto 40px;text-align:right;font-size:13.5px;line-height:1.9;color:#8b8078">
      <h2 style="font-size:13.5px;font-weight:400;margin:0 0 8px;color:#8b8078">عن فانتوم</h2>
      <p style="margin:0 0 8px">فانتوم موقع محادثات عشوائية. تدخل تلاقي حد مش عارفك، تتكلم في أي حاجة، وأول ما تقفل المحادثة كل حاجة تتمسح ومبتتسجلش في أي مكان.</p>
      <p style="margin:0">من غير تسجيل ولا اسم ولا بيانات. محادثة واحدة في كل مرة.</p>
    </section>`;

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    const indexFile = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexFile)) return next();
    let html = fs.readFileSync(indexFile, 'utf8').replace('<!--OG-->', siteOg());
    if (req.path === '/') html = html.replace('</body>', SEO_BLOCK + '\n  </body>');
    res.type('html').send(html);
  });
}

app.listen(PORT, () => console.log(`${SITE_NAME} API شغال على http://127.0.0.1:${PORT}`));
