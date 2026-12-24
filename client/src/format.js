const nf = new Intl.NumberFormat('ar-EG');
export const arNum = (n) => nf.format(Number(n) || 0);

export function timeAgo(iso) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'دلوقتي';
  if (s < 3600) return `قبل ${arNum(Math.floor(s / 60))} دقيقة`;
  if (s < 86400) return `قبل ${arNum(Math.floor(s / 3600))} ساعة`;
  if (s < 604800) return `قبل ${arNum(Math.floor(s / 86400))} يوم`;
  return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
}

export function timeLeft(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'دلوقتي';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${arNum(h)} ساعة و${arNum(m)} دقيقة`;
  return `${arNum(m)} دقيقة`;
}

export function flagEmoji(cc) {
  if (!cc || cc === 'XX') return '🌍';
  return cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}
