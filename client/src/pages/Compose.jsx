import React, { useState } from 'react';
import { api, errorText } from '../api.js';
import { navigate } from '../lib/nav.js';
import { HelpBox, Notice } from '../components/ui.jsx';
import { arNum, timeLeft } from '../format.js';

const MODES = [
  { key: 'open', title: 'مفتوحة للكل' },
  { key: 'one2one', title: 'واحد لواحد' }
];

const AUDIENCES = [
  { key: 'any', title: 'أي حد من أي بلد' },
  { key: 'same', title: 'من بلدي بس' },
  { key: 'other', title: 'من بره بلدي' }
];

export default function Compose() {
  const [body, setBody] = useState('');
  const [mode, setMode] = useState('open');
  const [audience, setAudience] = useState('any');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [help, setHelp] = useState(null);
  const [nextAt, setNextAt] = useState(null);
  const left = 700 - body.length;

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.createRoom(body.trim(), mode, audience);
      if (r.help) { setHelp(r.help); setBody(''); return; }
      navigate(`/c/${r.room.id}`);
    } catch (e) {
      if (e.status === 429 && e.data?.next_at) { setNextAt(e.data.next_at); setErr('مسموح محادثة واحدة كل ٢٤ ساعة.'); }
      else setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (help) {
    return (
      <div className="page">
        <HelpBox help={help} />
        <button className="btn btn-ghost" onClick={() => { setHelp(null); navigate('/'); }}>رجوع للرئيسية</button>
      </div>
    );
  }

  return (
    <div className="page page-compose">
      <h2 className="page-title">افتح محادثة</h2>

      <div className="composer">
        <textarea
          dir="auto"
          rows={4}
          value={body}
          maxLength={700}
          onChange={(e) => setBody(e.target.value)}
          placeholder="مثال: مش عارف أكمل دراسة ولا أشتغل، والبيت محتاج فلوس…"
        />
        <div className="composer-foot">
          <span className={left === 0 ? 'count is-zero' : left <= 50 ? 'count is-warn' : 'count'}>
            {left === 0 ? 'وصلت للحد' : `فاضل ${arNum(left)} حرف`}
          </span>
        </div>
      </div>

      <h3 className="field-title">شكل المحادثة</h3>
      <div className="audiences">
        {MODES.map((m) => (
          <button key={m.key} type="button" className={`audience ${mode === m.key ? 'is-on' : ''}`} onClick={() => setMode(m.key)}>
            <span className="audience-title">{m.title}</span>
            {m.desc ? <span className="audience-desc">{m.desc}</span> : null}
          </button>
        ))}
      </div>

      {mode === 'open' ? (
        <>
          <h3 className="field-title">مين يقدر يدخل؟</h3>
          <div className="chips">
            {AUDIENCES.map((a) => (
              <button key={a.key} type="button" className={`chip ${audience === a.key ? 'is-on' : ''}`} onClick={() => setAudience(a.key)}>
                {a.title}
              </button>
            ))}
          </div>
        </>
      ) : null}

      <Notice tone="warn">ممنوع السياسة، والإساءة لأي بلد أو جنسية = حظر فوري.</Notice>

      {err ? <div className="notice notice-error">{err}{nextAt ? ` تقدر تفتح واحدة تانية بعد ${timeLeft(nextAt)}.` : ''}</div> : null}

      <div className="compose-cta">
        <button className="btn btn-primary btn-lg" disabled={busy || body.trim().length < 12} onClick={send}>
          {busy ? 'بنفتح…' : 'افتح المحادثة'}
        </button>
      </div>
    </div>
  );
}
