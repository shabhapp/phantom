export function navigate(path) {
  if (location.pathname === path) return;
  history.pushState({}, '', path);
  window.dispatchEvent(new Event('shbh:navigate'));
  window.scrollTo({ top: 0 });
}

export function routeOf(path) {
  if (path === '/' || path === '') return { name: 'feed' };
  if (path === '/new') return { name: 'new' };
  if (path.startsWith('/c/')) return { name: 'room', id: path.slice(3) };
  if (path === '/mine') return { name: 'mine' };
  if (path === '/rules') return { name: 'rules' };
  if (path === '/privacy') return { name: 'privacy' };
  if (path === '/terms') return { name: 'terms' };
  return { name: 'feed' };
}
