export type RouteState = { path: string; name: string; params: Record<string, string> };

function parse(path: string): { name: string; params: Record<string, string> } {
  const p = ('/' + path.replace(/^\/+/, '')).replace(/\/+$/, '') || '/';
  const seg = p.split('/').filter(Boolean);
  if (seg.length === 0) return { name: 'home', params: {} };
  const [a, b] = seg;
  switch (a) {
    case 'charts': return b ? { name: 'chart', params: { id: b } } : { name: 'charts', params: {} };
    case 'bili': return { name: 'bili', params: {} };
    case 'search': return { name: 'search', params: {} };
    case 'wall': return { name: 'wall', params: {} };
    case 'v3': return { name: 'v3', params: {} };
    case 'mv': return b ? { name: 'mv', params: { id: b } } : { name: 'mvwall', params: {} };
    case 'artist': return { name: 'artist', params: { id: b ?? '' } };
    case 'album': return { name: 'album', params: { id: b ?? '' } };
    case 'playlist': return { name: 'playlist', params: { id: b ?? '' } };
    case 'library': return { name: 'library', params: {} };
    case 'downloads': return { name: 'downloads', params: {} };
    case 'settings': return { name: 'settings', params: {} };
    case 'admin': return { name: 'admin', params: {} };
    default: return { name: 'notfound', params: {} };
  }
}

const initial = parse(location.pathname);

export const route = $state<RouteState>({ path: location.pathname, name: initial.name, params: initial.params });

function sync() {
  const r = parse(location.pathname);
  route.path = location.pathname;
  route.name = r.name;
  route.params = r.params;
}

export function navigate(to: string, replace = false) {
  if (to === route.path) return;
  if (replace) history.replaceState({}, '', to);
  else history.pushState({}, '', to);
  sync();
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

/** 给 <a> 用：保留 ctrl/cmd 点击新开标签的原生行为 */
export function linkClick(e: MouseEvent, href: string) {
  if (e.defaultPrevented) return;
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(href);
}

if (typeof window !== 'undefined') window.addEventListener('popstate', sync);