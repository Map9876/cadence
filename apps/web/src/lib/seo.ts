const SITE = (import.meta as any).env?.VITE_SITE_NAME ?? 'Cadence';
const SUFFIX = SITE + ' 在线网页音乐';
const PAGE_TITLE: Record<string, string> = {
  home: '在线音乐',
  charts: '排行榜',
  chart: '排行榜',
  search: '搜索',
  mvwall: 'MV',
  mv: 'MV',
  artist: '歌手',
  album: '专辑',
  playlist: '歌单',
  library: '我的音乐',
  downloads: '下载',
  notfound: '页面不存在',
};

let lastTitle = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let pending = '';

/** 动态标题：正在播放时把「▶ 歌名 - 歌手」推到浏览器标签页 */
export function syncTitle(input: { routeName: string; title?: string; artist?: string; playing?: boolean }): void {
  const next = input.title
    ? (input.playing ? '▶ ' : '') + input.title + (input.artist ? ' - ' + input.artist : '') + ' · ' + SUFFIX
    : (input.routeName === 'home' ? SUFFIX : (PAGE_TITLE[input.routeName] ?? '在线音乐') + ' · ' + SUFFIX);

  if (next === lastTitle) return;
  pending = next;

  const apply = () => {
    lastTitle = pending;
    document.title = pending;
    timer = null;
  };

  if (timer) return; // 300ms 内的多次变更合并成一次
  timer = setTimeout(apply, 220);
  apply();
}

/** canonical 用当前站点原点在运行时写入：静态 href="/" 会被 Vite 当资源解析而构建失败 */
export function ensureCanonical() {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = location.origin + '/';
}

export function setMeta(name: string, content: string, attr: 'name' | 'property' = 'name') {
  let el = document.head.querySelector('meta[' + attr + '="' + name + '"]') as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}