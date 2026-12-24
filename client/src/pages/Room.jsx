import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from '../api.js';
import { arNum, timeAgo } from '../format.js';
import { navigate } from '../lib/nav.js';
import { toast } from '../lib/toast.js';
import { Flag, HelpBox, IconLink, IconReport, IconSend, IconShare, Spinner, Notice } from '../components/ui.jsx';
import { sharePostImage } from '../lib/shareCard.js';

export default function Room({ id }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const scroller = useRef(null);
  const opened = useRef(false);
  const count = data ? data.messages.length : 0;

  const load = useCallback(async () => {
    try { setData(await api.room(id)); setErr(null); }
    catch (e) { setErr(e.status === 404 ? 'المحادثة دي مش موجودة أو اتشالت.' : errorText(e)); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!data || !data.is_member) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [data && data.is_member, load]);

  // أول ما الصفحة تفتح: من أول رسالة. بعد كده: ننزل لآخر رسالة
  useEffect(() => {
    if (!opened.current) { window.scrollTo({ top: 0 }); if (count > 0) opened.current = true; return; }
    window.scrollTo({ top: document.body.scrollHeight });
  }, [count]);

  const join = async () => {
    setJoining(true);
    try {
      const r = await api.join(id);
      if (r.room_id && r.room_id !== id) navigate(`/c/${r.room_id}`);
      else { await load(); toast('دخلت المحادثة. اتكلم براحتك.'); }
    } catch (e) { toast(errorText(e)); } finally { setJoining(false); }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const r = await api.send(id, body);
      if (r.help) { toast('لو انت في خطر، اتكلم مع حد فورًا.'); return; }
      setText('');
      setData((d) => (d ? { ...d, messages: r.messages } : d));
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };

  const share = async () => {
    if (!data) return;
    try {
      const res = await sharePostImage(data.room, data.messages.length);
      if (res === 'downloaded') toast('كارت الدعوة نزل على جهازك.');
    } catch { toast('مش قادرين نعمل الكارت دلوقتي.'); }
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/c/${id}`); toast('اتنسخ لينك المحادثة.'); }
    catch { toast(`لينك المحادثة: ${location.origin}/c/${id}`); }
  };

  const skip = async () => {
    try {
      const r = await api.randomSkip();
      if (r.room_id) navigate(`/c/${r.room_id}`);
      else navigate('/?random=1');
    } catch (e) { toast(errorText(e)); }
  };

  const report = async () => {
    try { await api.report('room', id); toast('تم البلاغ. شكرًا.'); } catch (e) { toast(errorText(e)); }
  };

  const openPrivate = async () => {
    try { const r = await api.openPrivate(id); navigate(`/c/${r.room_id}`); }
    catch (e) { toast(errorText(e)); }
  };

  if (err) return <div className="page"><Notice tone="error">{err}</Notice><button className="btn btn-ghost" onClick={() => navigate('/')}>رجوع للرئيسية</button></div>;
  if (!data) return <Spinner />;

  const { room, messages, is_member: member, can_join: canJoin } = data;

  return (
    <div className="page page-room">
      <div className="room-top">
        <div className="room-top-row">
          <div className="ident">
            <Flag cc={room.country} size={24} />
            <span className="ident-country">{room.country_name}</span>
            <span className="ident-dot">·</span>
            <span className="ident-num">{arNum(room.alias || 1)}</span>
          </div>
          <span className={`pill ${room.mode === 'one2one' ? 'pill-private' : ''}`}>
            {room.mode === 'open' ? 'مفتوحة' : 'واحد لواحد'}
          </span>
        </div>
        <p className="room-topic" dir="auto">{room.body}</p>
        <div className="room-top-meta">
          <span>{arNum(room.members_count)} جوّه</span>
          <span className="room-dot">·</span>
          <span>{arNum(messages.length)} {messages.length === 1 ? 'رسالة' : 'رسائل'}</span>
          <div className="room-tools">
            <button className="tool-btn" onClick={share} aria-label="شارك كصورة"><IconShare size={17} /> مشاركة</button>
            <button className="tool-btn" onClick={report}>بلاغ</button>
            {room.mode === 'random' ? <button className="tool-btn tool-skip" onClick={skip}>تخطي</button> : null}
            {member && !room.is_owner && room.mode === 'open' ? (
              <button className="tool-btn tool-private" onClick={openPrivate} aria-label="كلمني لوحدنا"><IconSend size={19} /></button>
            ) : null}
          </div>
        </div>
        {data.help ? <HelpBox help={data.help} /> : null}
      </div>

      {!member && room.mode === 'open' ? (
        canJoin.ok ? (
          <div className="join-bar">
            
            <button className="btn btn-primary" disabled={joining} onClick={join}>{joining ? 'بندخل…' : 'ادخل المحادثة'}</button>
          </div>
        ) : (
          <Notice tone="info">{canJoin.reason}</Notice>
        )
      ) : null}

      {!member && room.mode === 'one2one' && room.is_owner === false ? (
        <div className="join-bar">
          
          <button className="btn btn-primary" disabled={joining} onClick={join}>{joining ? 'بندخل…' : 'ادخل واتكلم'}</button>
        </div>
      ) : null}

      <div className="room-scroll" ref={scroller}>
        {messages.length === 0 ? <p className="room-empty">قل أهلاً</p> : null}
        
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.mine ? 'bubble-mine' : 'bubble-theirs'}`}>
            {!m.mine ? (
              <span className="bubble-who">
                <Flag cc={m.country} size={16} /> {m.country_name} · {arNum(m.alias)}
              </span>
            ) : null}
            <p dir="auto">{m.body}</p>
            <span className="bubble-time">{timeAgo(m.created_at)}</span>
          </div>
        ))}
      </div>

      {room.mode === 'random' && member ? (
        <div className="random-again">
          <button className="btn btn-ghost" onClick={skip}>ابحث عن شخص جديد</button>
        </div>
      ) : null}

      {member ? (
        <div className="chat-input">
          <input
            dir="auto"
            value={text}
            maxLength={700}
            placeholder="Hello, phantom…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
          />
          <button className="send-btn" disabled={busy || !text.trim()} onClick={send} aria-label="ابعت">
            <IconSend size={22} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
