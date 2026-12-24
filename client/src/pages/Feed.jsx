import React, { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import RoomCard from '../components/RoomCard.jsx';
import { Flag, Spinner } from '../components/ui.jsx';
import { navigate } from '../lib/nav.js';
import { arNum } from '../format.js';
import { toast } from '../lib/toast.js';
import { SITE_NAME, SITE_HEADLINE, SITE_HEADLINE_ACCENT } from '@brand';

function RatingBar() {
  const [done, setDone] = React.useState(() => localStorage.getItem('shbh_rate_done') === '1');
  if (done) return null;
  const send = async (n) => {
    localStorage.setItem('shbh_rate_done', '1');
    setDone(true);
    try { await api.rate(n); } catch { /* مش مهم */ }
  };
  return (
    <div className="rate-bar">
      <span className="rate-q">قيّم التجربة</span>
      <span className="rate-stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className="rate-star" onClick={() => send(n)} aria-label={n + ' نجوم'}>★</button>
        ))}
      </span>
      <button className="rate-skip" onClick={() => { localStorage.setItem('shbh_rate_done', '1'); setDone(true); }}>تخطي</button>
    </div>
  );
}

export default function Feed() {
  const [scope, setScope] = useState('auto');
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [randomState, setRandomState] = useState(null); // searching | waiting
  const [noOne, setNoOne] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api.rooms(scope)); setErr(null); } catch (e) { setErr(errorText(e)); }
  }, [scope]);

  useEffect(() => { load(); }, [load]);

  const goRandom = useCallback(async () => {
    setRandomState('searching');
    setNoOne(false);
    try {
      const r = await api.randomJoin();
      if (r.room_id) { navigate(`/c/${r.room_id}`); return; }
      setRandomState('waiting');
    } catch (e) { setRandomState(null); toast(errorText(e)); }
  }, []);

  // رجع من «تخطي» ومفيش حد: ابدأ البحث على طول
  useEffect(() => {
    if (new URLSearchParams(location.search).get('random') === '1') goRandom();
  }, [goRandom]);

  useEffect(() => {
    if (randomState !== 'waiting') return;
    let stop = false;
    const poll = setInterval(async () => {
      try {
        const s = await api.randomStatus();
        if (!stop && s.room_id) { clearInterval(poll); navigate(`/c/${s.room_id}`); }
      } catch { /* ignore */ }
    }, 2000);
    const late = setTimeout(() => { if (!stop) setNoOne(true); }, 12000);
    return () => { stop = true; clearInterval(poll); clearTimeout(late); };
  }, [randomState]);

  const share = async () => {
    const url = location.origin + '/';
    try {
      if (navigator.share) { await navigator.share({ url, title: SITE_NAME }); return; }
      await navigator.clipboard.writeText(url);
      toast('اتنسخ اللينك');
    } catch { /* المستخدم قفل المشاركة */ }
  };

  const rooms = data ? data.rooms : [];
  const shown = showAll ? rooms : rooms.slice(0, 8);
  const preview = rooms[0];

  return (
    <div className="page">
      <RatingBar />
      <section className="hero">
        <div className="hero-top">
          {data ? (
            <span className="online-chip"><span className="online-dot" />{arNum(data.online || 0)} متكلم دلوقتي</span>
          ) : <span />}
        </div>

        <div className="hero-grid">
          <div className="hero-copy">
            <h1 dir="ltr">{SITE_HEADLINE}<br /><span className="hero-accent">{SITE_HEADLINE_ACCENT}</span></h1>
            <p className="hero-sub">اتكلم مع ناس مش عارفها. من غير اسم.</p>
        <div className="random-block">
          {randomState === 'waiting' ? (
            noOne ? (
              <>
                <p className="random-note">مفيش حد فاضي دلوقتي.</p>
                <button className="btn btn-ghost random-btn" onClick={() => { setRandomState(null); setNoOne(false); }}>ادخل محادثة مفتوحة</button>
              </>
            ) : (
              <>
                <p className="random-note">بندور على حد…</p>
                <button className="btn btn-ghost random-btn" onClick={() => { setRandomState(null); setNoOne(false); }}>إلغاء</button>
              </>
            )
          ) : (
            <button className="btn btn-primary btn-lg random-btn" disabled={randomState === 'searching'} onClick={goRandom}>
              {randomState === 'searching' ? 'بندور على حد…' : 'دخلني مع غريب دلوقتي'}
            </button>
          )}
        </div>
            <p className="hero-legal">
              ١٨+ بس. لما تفتح محادثة، انت موافق على{' '}
              <button className="link" onClick={() => navigate('/terms')}>الشروط</button> و
              <button className="link" onClick={() => navigate('/privacy')}>سياسة الخصوصية</button>.
            </p>
          </div>

          {preview ? (
            <button className="preview" onClick={() => navigate(`/c/${preview.id}`)}>
              <div className="preview-top">
                <Flag cc={preview.country} size={18} />
                <span className="preview-who">من {preview.country_name} · {arNum(preview.alias)}</span>
              </div>
              <div className="preview-body">
                <div className="bubble bubble-theirs preview-bubble" dir="auto">{preview.body}</div>
                <div className="preview-meta">
                  {arNum(preview.members_count)} جوّه · {preview.mode === 'one2one' ? 'واحد لواحد' : 'مفتوحة للكل'}
                </div>
                <div className="bubble bubble-mine preview-bubble preview-cta-bubble">ادخل اتكلم</div>
              </div>
            </button>
          ) : null}
        </div>
      </section>

      <div className="feed-head">
        <h2>محادثات مفتوحة</h2>
        {data ? (
          <button className="scope-chip" onClick={() => setScope(data.scope === 'local' ? 'world' : 'local')}>
            {data.scope === 'local' ? <>بلدك <Flag cc={data.country} size={14} /></> : 'العالم كله'}
          </button>
        ) : null}
      </div>


      {data && data.empty_local ? (
        <p className="empty-local">مفيش محادثات من بلدك لسه. دي محادثات من العالم كله — افتح انت أول واحدة.</p>
      ) : null}

      {err ? <div className="notice notice-error">{err}</div> : null}
      {!data && !err ? <Spinner /> : null}

      <div className="feed">
        {shown.map((r) => <RoomCard key={r.id} room={r} />)}
      </div>

      {rooms.length > 8 && !showAll ? (
        <button className="show-all" onClick={() => setShowAll(true)}>شوف الكل ({arNum(rooms.length)})</button>
      ) : null}

      <div className="page-footer">
        <button className="link fine" onClick={() => navigate('/privacy')}>سياسة الخصوصية</button>
        <button className="link fine" onClick={() => navigate('/rules')}>القواعد</button>
      </div>

      {data && rooms.length === 0 ? (
        <div className="empty">
          <p className="empty-line">مفيش محادثات لسه.</p>
          <p className="empty-line">افتح أول واحدة وخلّي الناس تدخل.</p>
        </div>
      ) : null}
    </div>
  );
}
