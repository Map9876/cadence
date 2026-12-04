import { Hono } from 'hono';
import { mediaRoute } from './routes/media.js';
import { healthRoute } from './routes/health.js';
import { searchRoute } from './routes/search.js';
import { playRoute } from './routes/play.js';
import { homeRoute } from './routes/home.js';
import { mvRoute } from './routes/mv.js';
import { entityRoute } from './routes/entity.js';
import { lyricRoute } from './routes/lyric.js';
import { libraryRoute } from './routes/library.js';
import { recommendRoute } from './routes/recommend.js';
import { downloadRoute } from './routes/download.js';
import { adminRoute } from './routes/admin.js';
import { authRoute } from './routes/auth.js';
import { chartsRoute } from './routes/charts.js';
import { imageRoute } from './routes/image.js';
import { videoRoute } from './routes/video.js';
import { usageRoute } from './routes/usage.js';

export function createApp() {
  const app = new Hono();

  app.use('*', async (c, next) => {
    c.header('x-trace-id', c.req.header('x-trace-id') ?? crypto.randomUUID());
    await next();
  });

  app.route('/api/health', healthRoute);
  app.route('/api/media', mediaRoute);
  app.route('/api/search', searchRoute);
  app.route('/api/play', playRoute);
  app.route('/api/home', homeRoute);
  app.route('/api/mv', mvRoute);
  app.route('/api', entityRoute);
  app.route('/api/lyric', lyricRoute);
  app.route('/api/library', libraryRoute);
  app.route('/api/recommend', recommendRoute);
  app.route('/api/download', downloadRoute);
  app.route('/api/admin', adminRoute);
  app.route('/api/auth', authRoute);
  app.route('/api/charts', chartsRoute);
  app.route('/api/img', imageRoute);
  app.route('/api/video', videoRoute);
  app.route('/api/usage', usageRoute);

  app.get('/', (c) => c.text('cadence-api'));

  app.notFound((c) => c.json({ ok: false, code: 'NOT_FOUND', message: `no route ${c.req.path}` }, 404));
  app.onError((err, c) => {
    console.error('[api] unhandled', err);
    return c.json({ ok: false, code: 'INTERNAL', message: err.message }, 500);
  });

  return app;
}