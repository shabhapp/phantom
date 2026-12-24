import React from 'react';
import { arNum, timeAgo } from '../format.js';
import { navigate } from '../lib/nav.js';
import { Flag } from './ui.jsx';

export default function RoomCard({ room }) {
  return (
    <button className="card room-card" onClick={() => navigate(`/c/${room.id}`)}>
      <div className="card-head">
        <div className="ident">
          <Flag cc={room.country} size={26} />
          <span className="ident-country">{room.country_name}</span>
          <span className="ident-dot">·</span>
          <span className="ident-num">{arNum(room.alias)}</span>
        </div>
        <span className={`pill ${room.mode === 'one2one' ? 'pill-private' : ''}`}>
          {room.mode === 'one2one' ? 'واحد لواحد' : 'مفتوحة'}
        </span>
      </div>
      <p className="room-topic" dir="auto">{room.body}</p>
      <div className="room-meta">
        <span>{arNum(room.members_count)} جوّه</span>
        <span className="room-dot">·</span>
        <span>آخر نشاط {timeAgo(room.last_at)}</span>
        <span className="room-open">ادخل اتكلم</span>
      </div>
    </button>
  );
}
