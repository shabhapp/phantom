import React from 'react';
import { arNum, timeAgo } from '../format.js';

export function Flag({ cc, size = 26 }) {
  if (!cc || cc === 'XX') {
    return <span className="flag flag-unknown" style={{ width: size, height: size, fontSize: size * 0.5 }}>🌍</span>;
  }
  return (
    <img
      className="flag"
      style={{ width: size, height: size }}
      src={`/flags/4x3/${String(cc).toLowerCase()}.svg`}
      alt=""
      loading="lazy"
    />
  );
}

export function Identity({ country, country_name, alias, time, size = 26 }) {
  return (
    <div className="ident">
      <Flag cc={country} size={size} />
      <span className="ident-country">{country_name || 'بلد غير معروف'}</span>
      {alias ? (
        <>
          <span className="ident-dot">·</span>
          <span className="ident-num">{arNum(alias)}</span>
        </>
      ) : null}
      {time ? <span className="ident-time">{timeAgo(time)}</span> : null}
    </div>
  );
}

const S = ({ children, size = 22, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>{children}</svg>
);

export const IconHome = (p) => <S {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></S>;
export const IconPlus = (p) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconUser = (p) => <S {...p}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.6-3.6 4.2-5.2 7.5-5.2s5.9 1.6 7.5 5.2" /></S>;
export const IconBack = (p) => <S {...p}><path d="M9 5l7 7-7 7" /></S>;
export const IconChat = (p) => <S {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.1A8 8 0 1 1 21 12Z" /></S>;
export const IconReply = (p) => <S {...p}><path d="M9 7 4 12l5 5" /><path d="M4 12h9a6 6 0 0 1 6 6v1" /></S>;
export const IconHelpful = (p) => <S {...p}><path d="M12 20s-7-4.3-7-9a3.9 3.9 0 0 1 7-2.4A3.9 3.9 0 0 1 19 11c0 4.7-7 9-7 9Z" /></S>;
export const IconReport = (p) => <S {...p}><path d="M6 21V4h10l-1.6 3.5L16 11H6" /></S>;
export const IconShare = (p) => <S {...p}><path d="M12 15V4" /><path d="m8 8 4-4 4 4" /><path d="M5 13v6.5h14V13" /></S>;
export const IconLink = (p) => <S {...p}><path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11 6.8" /><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7L13 17.2" /></S>;
export const IconSend = (p) => <S {...p}><path d="M20 4 3.5 11l6 2.4L12 20l8-16Z" /><path d="M9.5 13.4 20 4" /></S>;

export function Spinner({ label = 'بنحمّل…' }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function Notice({ tone = 'info', title, children }) {
  return (
    <div className={`notice notice-${tone}`}>
      {title ? <strong>{title}</strong> : null}
      <div>{children}</div>
    </div>
  );
}

export function HelpBox({ help }) {
  if (!help) return null;
  return (
    <div className="helpbox">
      <h3>{help.title}</h3>
      <p>{help.body}</p>
      <ul>{help.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <p className="helpbox-note">{help.note}</p>
    </div>
  );
}
