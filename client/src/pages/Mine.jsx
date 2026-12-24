import React, { useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import { arNum, timeAgo } from '../format.js';
import { navigate } from '../lib/nav.js';
import { toast } from '../lib/toast.js';
import { Flag, Spinner, Notice } from '../components/ui.jsx';

export default function Mine() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  const load = async () => {
    try { setData(await api.mine()); setErr(null); } catch (e) { setErr(errorText(e)); }
  };
  useEffect(() => { load(); }, []);

  const remove = async (id, ev) => {
    ev.stopPropagation();
    try { await api.remove(id); toast('المحادثة اتشالت.'); load(); } catch (e) { toast(errorText(e)); }
  };

  if (err) return <div className="page"><Notice tone="error">{err}</Notice></div>;
  if (!data) return <Spinner />;

  return (
    <div className="page">
      <h2 className="page-title">محادثاتي</h2>
      <p className="page-sub">اللي فتحتها واللي دخلتها. مربوطة بالجهاز ده بس.</p>

      <div className="feed">
        {data.rooms.map((r) => (
          <button className="card room-card" key={r.id} onClick={() => navigate(`/c/${r.id}`)}>
            <div className="card-head">
              <div className="ident">
                <Flag cc={r.country} size={24} />
                <span className="ident-country">{r.country_name}</span>
                <span className="ident-dot">·</span>
                <span className="ident-num">{arNum(r.alias)}</span>
              </div>
              <span className="pill">{r.role === 'owner' ? 'فتحتها' : 'دخلتها'}</span>
            </div>
            <p className="room-line" dir="auto">{r.last_message || r.body}</p>
            <div className="room-meta">
              <span>{arNum(r.members_count)} جوّه</span>
              <span className="room-dot">·</span>
              <span>{timeAgo(r.last_at)}</span>
              {r.role === 'owner' ? <span className="room-remove" onClick={(e) => remove(r.id, e)}>شيلها</span> : null}
            </div>
          </button>
        ))}
        {data.rooms.length === 0 ? (
          <p className="empty-line">مفيش محادثات لسه. <button className="link" onClick={() => navigate('/new')}>افتح واحدة</button></p>
        ) : null}
      </div>
    </div>
  );
}
