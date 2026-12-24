import { arNum } from '../format.js';
import { SITE_NAME } from '@brand';

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxWidth, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  const truncated = lines.length === maxLines && words.join(' ').length > lines.join(' ').length;
  if (truncated) lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\S*$/, '') + '…';
  return lines;
}

let siteHostPromise = null;
async function siteHost() {
  if (!siteHostPromise) {
    siteHostPromise = fetch('/api/config')
      .then((r) => r.json())
      .then((d) => {
        try { return new URL(d.site_url || location.origin).host; } catch { return location.host; }
      })
      .catch(() => location.host);
  }
  return siteHostPromise;
}

export async function buildPostCard(post, repliesCount, host) {
  const W = 1080;
  const H = 1350;
  const pad = 76;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FBF5EB';
  ctx.fillRect(0, 0, W, H);

  if (document.fonts && document.fonts.ready) await document.fonts.ready;

  // flag
  const flagSize = 108;
  if (post.country && post.country !== 'XX') {
    const img = await loadImg(`/flags/4x3/${String(post.country).toLowerCase()}.svg`);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pad + flagSize / 2, pad + flagSize / 2, flagSize / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, pad, pad, flagSize, flagSize);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(pad + flagSize / 2, pad + flagSize / 2, flagSize / 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(51,37,27,0.12)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  const arabic = /[\u0600-\u06FF]/.test(post.body);
  ctx.direction = arabic ? 'rtl' : 'ltr';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#33251B';
  ctx.font = '600 44px Cairo, sans-serif';
  ctx.fillText(`${post.country_name} · ${arNum(post.alias)}`, W - pad, pad + 56);

  ctx.fillStyle = '#6E5847';
  ctx.font = '400 30px Cairo, sans-serif';
  ctx.fillText(`${post.mode === 'one2one' ? 'محادثة خاصة' : 'محادثة مفتوحة'} · ${arNum(repliesCount)} ${repliesCount === 1 ? 'رسالة' : 'رسائل'}`, W - pad, pad + 100);

  // body — في نص المساحة بين الهيدر والفوتر
  ctx.fillStyle = '#33251B';
  ctx.font = '600 64px Cairo, sans-serif';
  const lines = wrap(ctx, post.body, W - pad * 2, 9);
  const lineH = 104;
  const topLimit = pad + flagSize + 110;
  const bottomLimit = H - 210;
  const blockH = lines.length * lineH;
  let y = topLimit + Math.max(0, (bottomLimit - topLimit - blockH) / 2) + 64;
  for (const l of lines) {
    ctx.fillText(l, W - pad, y);
    y += lineH;
  }

  // footer
  const fy = H - 150;
  ctx.strokeStyle = 'rgba(51,37,27,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, fy - 46);
  ctx.lineTo(W - pad, fy - 46);
  ctx.stroke();

  ctx.fillStyle = '#33251B';
  ctx.font = '800 56px Cairo, sans-serif';
  ctx.fillText(SITE_NAME, W - pad, fy + 22);

  ctx.fillStyle = '#6E5847';
  ctx.font = '400 28px Cairo, sans-serif';
  ctx.fillText(host, W - pad, fy + 74);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1B6B46';
  ctx.font = '700 30px Cairo, sans-serif';
  ctx.fillText('ادخل اتكلم', pad, fy + 66);
  ctx.fillStyle = '#9A8674';
  ctx.font = '400 24px Cairo, sans-serif';
  ctx.fillText('من غير اسم', pad, fy + 104);

  return canvas;
}

export async function sharePostImage(post, repliesCount) {
  const host = await siteHost();
  const canvas = await buildPostCard(post, repliesCount, host);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('no_blob');
  const file = new File([blob], `shabh-${post.id}.png`, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: post.body.slice(0, 120) });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shabh-${post.id}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
