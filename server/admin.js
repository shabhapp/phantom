// لوحة إدارة بسيطة + تقييم. محمية بكود سري في متغير بيئة ADMIN_TOKEN.
// مفيش أي محتوى رسايل هنا: أرقام وعدّادات بس.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function tokenOf(req) {
  return String(req.query.t || req.headers['x-admin-token'] || '');
}

export function adminEnabled() {
  return Boolean(process.env.ADMIN_TOKEN);
}

export function adminAuthed(req) {
  const t = process.env.ADMIN_TOKEN;
  if (!t) return false;
  const got = tokenOf(req);
  if (got.length !== t.length) return false;
  let diff = 0;
  for (let i = 0; i < t.length; i += 1) diff |= got.charCodeAt(i) ^ t.charCodeAt(i);
  return diff === 0;
}

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

const isSeed = (d) => String(d.token || '').startsWith('seed_') || String(d.token || '').startsWith('demo_');

export function stats(db, randoms) {
  const all = Object.values(db.devices || {});
  const devices = all.filter((d) => !isSeed(d));
  const today = startOfToday();
  const activeToday = devices.filter((d) => new Date(d.last_seen || d.last_post_at || d.created_at || 0).getTime() >= today).length;
  const openRooms = (db.rooms || []).filter((r) => !r.hidden && !r.parent_id && r.mode !== 'random' && !String(r.device || '').startsWith('seed_')).length;
  const randomRooms = randoms ? randoms.size : 0;
  const st = db.stats || {};
  const rating = db.rating || { sum: 0, count: 0 };
  return {
    users_total: devices.length,
    users_today: activeToday,
    rooms_open: openRooms,
    rooms_random_now: randomRooms,
    rooms_closed: st.closed || 0,
    avg_rating: rating.count ? Math.round((rating.sum / rating.count) * 100) / 100 : null,
    rating_count: rating.count || 0,
    avg_duration_min: st.dur_count ? Math.round((st.dur_sum / st.dur_count / 60000) * 10) / 10 : null,
    bot_users: (db.bot_users || []).length,
    seed_devices: all.length - devices.length,
    now: new Date().toISOString()
  };
}

export function events(db) {
  const all = Object.values(db.devices || {});
  const real = all.filter((d) => !isSeed(d));
  const today = startOfToday();
  const recent = all
    .slice()
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, 30)
    .map((d) => ({
      id: String(d.token || '').slice(0, 10),
      is_seed: isSeed(d),
      first_seen: d.created_at || null,
      last_seen: d.last_seen || d.last_post_at || null,
      msgs: Array.isArray(d.msgs) ? d.msgs.length : 0
    }));
  return {
    count: real.length,
    new_today: real.filter((d) => new Date(d.created_at || 0).getTime() >= today).length,
    active_today: real.filter((d) => new Date(d.last_seen || d.last_post_at || 0).getTime() >= today).length,
    seed_count: all.length - real.length,
    recent
  };
}

export function usersTable(db) {
  return Object.values(db.devices || {}).filter((d) => !isSeed(d))
    .slice()
    .sort((a, b) => new Date(b.last_seen || b.last_post_at || 0) - new Date(a.last_seen || a.last_post_at || 0))
    .slice(0, 200)
    .map((d) => ({
      id: String(d.token || '').slice(0, 8),
      first: d.created_at || null,
      last: d.last_seen || d.last_post_at || null,
      msgs: Array.isArray(d.msgs) ? d.msgs.length : 0,
      banned: Boolean(d.banned)
    }));
}

export function adminPage() {
  return `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>لوحة فانتوم</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&display=swap" rel="stylesheet">
<style>
  body{font-family:Cairo,system-ui,-apple-system,"Segoe UI",sans-serif;background:#FBF5EB;color:#33251B;margin:0;padding:24px}
  h1{font-size:20px;margin:0 0 16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:24px}
  .card{background:#FFFDF8;border:1px solid #E8DFD1;border-radius:8px;padding:14px}
  .k{font-size:12px;color:#6E5847}
  .v{font-size:24px;font-weight:700;margin-top:6px;color:#33251B}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{padding:8px 6px;border-bottom:1px solid #EFE6D8;text-align:right}
  th{color:#6E5847;font-weight:600}
  .muted{color:#8B7A66;font-size:12px;margin-top:16px}
</style></head><body>
<h1>فانتوم — لوحة المتابعة</h1>
<div class="grid" id="cards"></div>
<table><thead><tr><th>مستخدم</th><th>أول ظهور</th><th>آخر ظهور</th><th>رسايل</th><th>محظور</th></tr></thead><tbody id="rows"></tbody></table>
<p class="muted" id="foot">بيتحدث كل ١٠ ثواني</p>
<script>
const T = new URLSearchParams(location.search).get('t');
const fmt = (s) => s ? new Date(s).toLocaleString('ar-EG') : '—';
function card(k, v) { return '<div class="card"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }
async function tick() {
  const r = await fetch('/admin/stats?t=' + encodeURIComponent(T));
  if (!r.ok) { document.getElementById('foot').textContent = 'مش مسموح'; return; }
  const d = await r.json();
  document.getElementById('cards').innerHTML = [
    card('إجمالي المستخدمين', d.users_total),
    card('نشطين النهاردة', d.users_today),
    card('محادثات مفتوحة', d.rooms_open),
    card('محادثات غريب دلوقتي', d.rooms_random_now),
    card('محادثات اتقفلت', d.rooms_closed),
    card('متوسط التقييم', d.avg_rating === null ? '—' : d.avg_rating + ' (' + d.rating_count + ')'),
    card('متوسط المدة (دقيقة)', d.avg_duration_min === null ? '—' : d.avg_duration_min),
    card('قابلوا نور', d.bot_users),
    card('بيانات تجريبية (مش محسوبة)', d.seed_devices)
  ].join('');
  const u = await fetch('/admin/users?t=' + encodeURIComponent(T));
  if (u.ok) {
    const rows = await u.json();
    document.getElementById('rows').innerHTML = rows.map((x) =>
      '<tr><td>' + x.id + '</td><td>' + fmt(x.first) + '</td><td>' + fmt(x.last) + '</td><td>' + x.msgs + '</td><td>' + (x.banned ? 'نعم' : '—') + '</td></tr>'
    ).join('');
  }
  document.getElementById('foot').textContent = 'آخر تحديث: ' + new Date().toLocaleTimeString('ar-EG');
}
tick(); setInterval(tick, 10000);
</script>
</body></html>`;
}

export { esc };
