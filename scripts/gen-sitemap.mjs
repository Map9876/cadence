import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const API = process.env.API_ORIGIN ?? 'http://127.0.0.1:8788';
const PUBLIC = resolve('apps/web/public');
const rawBase = process.env.SITE_URL ?? (process.env.CNB_VSCODE_PROXY_URI ?? '').replace('{{port}}', '5180') ?? '';
const BASE = (rawBase || 'http://localhost:5180').replace(/\/+$/, '');

const staticRoutes = ['/', '/charts', '/search', '/mv', '/library', '/downloads'];

async function main() {
  const urls = new Set(staticRoutes.map((p) => BASE + p));

  try {
    const home = await fetch(API + '/api/home').then((r) => r.json());
    for (const c of home?.data?.charts ?? []) urls.add(BASE + '/charts/' + c.id);
    for (const p of home?.data?.playlists ?? []) urls.add(BASE + '/playlist/' + p.id);
    for (const a of home?.data?.albums ?? []) urls.add(BASE + '/album/' + a.id);
    for (const m of home?.data?.mvs ?? []) urls.add(BASE + '/mv/' + m.id);
  } catch (e) {
    console.warn('[sitemap] 拉取首页数据失败，只写静态路由:', e.message);
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...urls].map((u) => '  <url><loc>' + u.replace(/&/g, '&amp;') + '</loc><changefreq>daily</changefreq></url>'),
    '</urlset>',
    '',
  ].join('\n');

  mkdirSync(PUBLIC, { recursive: true });
  writeFileSync(resolve(PUBLIC, 'sitemap.xml'), xml);
  console.log('[sitemap] urls =', urls.size, '->', resolve(PUBLIC, 'sitemap.xml'));
}

main();
