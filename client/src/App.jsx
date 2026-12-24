import React, { useEffect, useState } from 'react';
import { navigate, routeOf } from './lib/nav.js';
import { onToast } from './lib/toast.js';
import Feed from './pages/Feed.jsx';
import Compose from './pages/Compose.jsx';
import Room from './pages/Room.jsx';
import Mine from './pages/Mine.jsx';
import { Privacy, Rules, Terms } from './pages/Pages.jsx';
import { IconBack, IconHome, IconPlus, IconShare, IconUser } from './components/ui.jsx';
import { toast } from './lib/toast.js';

async function shareSite() {
  const url = location.origin + '/';
  try {
    if (navigator.share) { await navigator.share({ url, title: 'شبح' }); return; }
    await navigator.clipboard.writeText(url);
    toast('اتنسخ اللينك');
  } catch { /* قفل المشاركة */ }
}

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const [theme, setTheme] = useState(() => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || 'light');
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const update = () => setPath(location.pathname);
    window.addEventListener('popstate', update);
    window.addEventListener('shbh:navigate', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('shbh:navigate', update);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('shbh_theme', theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    let timer;
    const off = onToast((m) => {
      setMsg(m);
      clearTimeout(timer);
      timer = setTimeout(() => setMsg(null), 2800);
    });
    return () => { off(); clearTimeout(timer); };
  }, []);

  const route = routeOf(path);
  const isFeed = route.name === 'feed';

  let page = null;
  if (route.name === 'feed') page = <Feed />;
  else if (route.name === 'new') page = <Compose />;
  else if (route.name === 'room') page = <Room id={route.id} />;
  else if (route.name === 'mine') page = <Mine />;
  else if (route.name === 'rules') page = <Rules />;
  else if (route.name === 'privacy') page = <Privacy />;
  else if (route.name === 'terms') page = <Terms />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-side">
          {!isFeed ? (
            <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : navigate('/'))} aria-label="رجوع">
              <IconBack size={22} />
            </button>
          ) : null}
        </div>
        <button className="brand" onClick={() => navigate('/')} aria-label="شبح">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 3c4.4 0 7 3.2 7 7.4V21l-2.3-1.7L14.4 21l-2.4-1.7L9.6 21l-2.3-1.7L5 21V10.4C5 6.2 7.6 3 12 3Z" />
              <circle cx="9.6" cy="10.4" r="1.05" fill="currentColor" stroke="none" />
              <circle cx="14.4" cy="10.4" r="1.05" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span className="brand-text">شبح</span>
        </button>
        <div className="topbar-side topbar-end">
          <button className="top-link" onClick={shareSite} aria-label="شارك الموقع">
            <IconShare size={18} />
          </button>
          <button className="top-link theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? 'فاتح' : 'غامق'}
          </button>
          <button className="top-link" onClick={() => navigate('/rules')}>القواعد</button>
        </div>
      </header>

      <main className="main" key={path}>{page}</main>

      <nav className="tabbar">
        <button className={`tabbar-item ${isFeed ? 'is-on' : ''}`} onClick={() => navigate('/')}>
          <IconHome size={22} /><span>الرئيسية</span>
        </button>
        <button className="tabbar-fab" onClick={() => navigate('/new')} aria-label="افتح محادثة">
          <IconPlus size={26} />
        </button>
        <button className={`tabbar-item ${route.name === 'mine' ? 'is-on' : ''}`} onClick={() => navigate('/mine')}>
          <IconUser size={22} /><span>محادثاتي</span>
        </button>
      </nav>

      {msg ? <div className="toast">{msg}</div> : null}
    </div>
  );
}
