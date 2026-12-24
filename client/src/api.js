const KEY = 'shbh_device';

export function deviceId() {
  let d = localStorage.getItem(KEY);
  if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d)) {
    d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '');
    localStorage.setItem(KEY, d);
  }
  return d;
}

async function req(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-device': deviceId() },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) {
    const err = new Error((data && (data.error || data.reason)) || 'network');
    err.status = res.status;
    err.data = data || {};
    throw err;
  }
  return data;
}

export const api = {
  rooms: (scope) => req(`/rooms?scope=${scope}`),
  room: (id) => req(`/rooms/${id}`),
  createRoom: (body, mode, audience) => req('/rooms', { method: 'POST', body: { body, mode, audience } }),
  join: (id) => req(`/rooms/${id}/join`, { method: 'POST', body: {} }),
  send: (id, body) => req(`/rooms/${id}/messages`, { method: 'POST', body: { body } }),
  openPrivate: (id) => req(`/rooms/${id}/private`, { method: 'POST', body: {} }),
  report: (type, id) => req('/report', { method: 'POST', body: { type, id } }),
  mine: () => req('/mine'),
  randomJoin: () => req('/random/join', { method: 'POST', body: {} }),
  randomStatus: () => req('/random/status'),
  randomSkip: () => req('/random/skip', { method: 'POST', body: {} }),
  rate: (score) => req('/rating', { method: 'POST', body: { score } }),
  remove: (id) => req(`/rooms/${id}`, { method: 'DELETE' })
};

export function errorText(e) {
  if (!e) return 'حصلت مشكلة. جرّب تاني.';
  if (e.status === 429 && e.data?.error === 'daily_limit') return 'مسموح محادثة واحدة كل ٢٤ ساعة.';
  if (e.status === 429) return e.data?.message || 'استنى شوية وجرّب تاني.';
  if (e.status === 403 && e.data?.banned) return 'الجهاز ده محظور.';
  if (e.data?.error === 'audience') return e.data.reason;
  if (e.data?.error === 'blocked') return 'الكلام فيه سب. عدّل النص وجرّب تاني.';
  if (e.data?.error === 'join_first') return 'ادخل المحادثة الأول.';
  if (e.data?.error === 'short') return `النص قصير جدًا (أقل من ${e.data.min} حرف).`;
  if (e.data?.error === 'long') return `النص طويل جدًا (أكتر من ${e.data.max} حرف).`;
  return 'حصلت مشكلة. جرّب تاني.';
}
