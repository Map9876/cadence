# B站音乐播放器：热门 / 推荐 / 随机 / 信息流 调研与 M24 落地

调研日期：2026-12-03。参考仓库全部在 `/workspace/music-refs`（29 个，逐项见 [`reference-repos.md`](./reference-repos.md)）。本文只展开与本轮相关的 **8 个 B站项目**，并记录我们实际落地的代码位置与验证口径。

## 0. 两级音源模型（不可推翻）

- **曲库源**：网易 / QQ / 酷狗 / B站 —— 提供搜索、榜单、歌词、封面。
- **解锁源**：UNM → 酷狗 / 波点 / 咪咕 —— 只回答「字节从哪来」。

B站在本项目里是**曲库源 + 官方取流**（`dash.audio` 直接发票据），不经过 UNM。`trackId` 形态为 `bili:<bvid>:<cid>`，播放时 `cid=0` 由 `/api/play` 调 `view()` 补齐。

## 1. 热门榜单（ranking）

### 参考项目怎么做的

| 项目 | 做法 |
|---|---|
| `azusa-player-mobile` `biliRanking.ts` | `ranking/v2?rid={rid}`，注释原文：`// HACK: using a referrer actually gets blocked (err code 352)`；只带 `User-Agent: DEFAULT_UA`，**不带 Referer**。 |
| `Jmiao11/bili-music` `ranking.rs` | 音乐区 `rid=1003`（不是 3）；`MIN_SECONDS=60`、`MAX_SECONDS=600`；只收 `pid_v2==1003`；排除「乐评/教学/教程/解说/解析/讲解/教会/一节课/保姆级/零基础入门」；按 bvid 去重、取前 12。 |
| `HanversionOvO/BiliMusic` `Discover.tsx` | Apple Music 式呈现：前 3 条做 Featured 大卡、其余进 TrackList；「播放全部」只取前 12；带手动 RefreshCw。 |
| `kenmingwang/azusa-player` `biliRanking.ts` | 同一条 -352 注释，桌面端也成立，不是移动端个例。 |

### 我们的落地

- `apps/api/src/providers/bilibili/api.ts`：`ranking()` 用 `bget(..., { referer: false })`；`isMusicVideo()` 实现 60–600s + pid 1003 + 负标题词过滤；`toTrack()` 统一映射。
- `apps/api/src/routes/charts.ts`：`GET /api/charts/bilibili?rid=1003` 默认过滤，`?all=1` 保留原始 100 条。
- `apps/web/src/pages/Charts.svelte`：B站 tab 从 disabled 改为可用；`apps/web/src/pages/Home.svelte`：B站「热门」页签直接消费榜单。

### 实测（2026-12-03）

```
ranking/v2?rid=1003  → code 0, list.length = 100
带 Referer            → -352
去掉 Referer          → 200 / code 0
```

## 2. 推荐流（For You，以歌推歌）

### 关键发现：音频区 similar 接口不能用

`azusa-player-mobile` 的 `biliAudioSimilar.ts` 与 `bilichannelAudio.ts` 里，接口 documentation 样例明确：

```json
{ "id": 663492, "title": "...", "bvid": "", "cid": 0, "duration": 291 }
```

`audio/music-service-c/web/song/similar` 和 `audio/music-service/web/song/upper` 返回的是**音频区 sid**，`bvid` 恒空、`cid` 为 0，无法直接变成 `bili:<bvid>:<cid>` 播放。我们保留这两个函数仅作元数据参考，**推荐链路改用 `archive/related`**（返回真实 bvid）。

### `Jmiao11/bili-music` 的 For You 算法（`home_feed/for_you.rs`）

1. `recent_history()`：取近 7 天播放（`WEEK_MS = 7*24*60*60*1000`），按时间倒序；收藏去重（同一 bvid 已在近期历史就不重复当 seed）。
2. `select()`：seed 优先选「上一轮没用过」的，最多 2 个，且第二个必须与第一个不同 UP；排除集合 = 近期播放 + 两个 seed。
3. `Selection::tracks()`：对每个 seed 拉 `archive/related`，**轮转**（round-robin）合并，避免第一条相关视频刷屏；过滤规则同热门榜（60–600s、音乐区、负标题），同 `mid` 最多 `TRACKS_PER_OWNER=2`，上限 `MAX_TRACKS=20`。
4. 另有「新歌速递」`x/centralization/interface/new/music` 作为冷启动/补位，字段 `music_title/author/cover/bvid`，没有 duration。

### 我们的落地

- `apps/api/src/providers/bilibili/api.ts`：`related(bvid)`（注意 `related` 的 `stat` 是**数字**，`ranking` 的 `stat` 是 `{view}`，已分别处理）、`newMusic()`。
- `apps/api/src/routes/recommend.ts`：`GET /api/recommend/for-you` 完整实现上述 1–4 步，seed 无历史时回落榜单前 2；`?refresh=1` 绕过 30 分钟缓存（对应参考项目的 Refresh 语义）。
- `apps/web/src/pages/Home.svelte`：「为你推荐」页签展示 seed 依据 + 「换一批」按钮。

### 实测（2026-12-03）

```
seed = BV1Mr1ezGEva（《我乘着风飞过来》，220s，pid_v2=1003，mid=382215391）
archive/related?bvid=<seed> → code 0, data.length = 40
首条相关：BV1djPzeuEyw / 265s / pid_v2=1003 / owner.mid=179338714 / stat=1740409（数字）
new/music → code 0, list.length = 18（有 bvid、music_title、author、cover，无 duration）
```

## 3. 随机播放（Shuffle）

### 两种流派

| 项目 | 做法 | 评价 |
|---|---|---|
| `Moriafly/DsoMusic` `PlayQueue.kt:39` | `currentQueue.value?.shuffle()` 一次性打乱整个队列，`MODE_RANDOM` 三态 | 简单，但会重复、无法回溯、新歌插入后顺序乱 |
| `licpp/BiliMusic-Desktop` `src/domain/shuffle.ts` | `remaining / played / history / cursor` 四态；4 次无偏 Fisher–Yates，按「最近播放」和「同歌手」打分取最优一轮；`target(direction<0)` 沿 history 回溯；整轮播完才重洗；snapshot/restore 可持久化 | 不重复、可回溯、同歌手不扎堆，我们采用这个 |

参考项目的 `tests/shuffle.test.mjs` 还覆盖了：坏 snapshot 不抛错、单曲队列、重复 id、方向边界、恢复后 cursor 修正。

### 我们的落地

- `apps/web/src/lib/shuffle.ts`：完整四态实现（打分项只保留歌手，去掉 B站专属 bvid 项）。
- `apps/web/src/stores/player.svelte.ts`：`shuffle` 开关、`toggleShuffle()`、`next()/prev()` 走 deck、`setQueue()` 重置、`cadence.shuffle` + `cadence.shuffleState` 持久化。
- UI：队列面板（`QueuePanel.svelte`，全屏歌词页的「队列」页签）与桌面右栏（`RightPane.svelte`）各一个随机按钮，`aria-pressed` 标明状态。

## 4. 分区信息流（推荐 feed）

### 参考项目怎么做的

| 项目 | 做法 |
|---|---|
| `azusa-player-mobile` `biliRegionRecommend.ts` | `region/feed/rcmd?display_id={pn}&request_cnt=20&from_region={rid}`；注释原文 `// HACK: user-agent has be NONE? otherwise its 403 forbidden`；`display_id` 当翻页游标，按 bvid 去重 |
| `wood3n/biu` `web-interface-region-feed-rcmd.ts` | 同样调 `region/feed/rcmd`，但走 `useWbi: true`；类型里 `rec_reason` 提醒信息流项不全是视频 |

### 我们的落地

- `apps/api/src/providers/bilibili/api.ts` `regionFeed()`：`bget(..., { ua: '' })`，解析 `data.archives`。
- `apps/api/src/routes/charts.ts`：`GET /api/charts/bilibili/feed?rid=1003&page=`。
- `apps/web/src/pages/Home.svelte`：「分区流」页签横滑大封面卡，`下一页` 递增 `display_id`。

### 实测

`region/feed/rcmd` 带普通 UA → 403；`User-Agent: ''` → 200。此结论由 azusa 注释给出并已在上一轮 curl 双跑复验。

## 5. 本轮改动清单（M24）

| 层 | 文件 | 改动 |
|---|---|---|
| API | `providers/bilibili/api.ts` | 新增 `related`、`newMusic`、`isMusicVideo`、`toTrack`、`MIN_SECONDS/MAX_SECONDS`；ranking/regionFeed 补 `mid`/`pid` |
| API | `routes/recommend.ts` | 新增 `GET /api/recommend/for-you`（seed/轮转/过滤/限额/补位/refresh） |
| API | `routes/charts.ts` | B站榜单默认按 60–600s 音乐区过滤，`?all=1` 保留原始 |
| Web | `lib/shuffle.ts`（新） | 四态随机 deck |
| Web | `stores/player.svelte.ts` | 随机开关、持久化、next/prev/setQueue 接入 |
| Web | `lib/icons.ts`、`QueuePanel.svelte`、`RightPane.svelte` | shuffle 图标与两个入口 |
| Web | `pages/Home.svelte` | B站「热门 / 为你推荐 / 分区流」三页签替换原占位卡 |
| Web | `pages/Search.svelte` | 第 4 个音源 chip「B站」（仅单曲 tab） |
| Web | `pages/Charts.svelte` | B站 tab 启用，真榜单 |
| Web | `lib/api.ts` | `biliChart/biliFeed/biliForYou/biliToTrack` |
| Web | 圆角 | Hero 14→10、Tile 10→8、MvCard 10→8、TrackRow 封面 10→8、右栏封面 12→10 |
| Web | `index.html`/`seo.ts`/`main.ts` | canonical 改运行时注入（静态 `href="/"` 被 Vite build 当资源读取导致 EISDIR） |

## 6. 验收口径

- `GET /api/charts/bilibili` 返回 100 条原始 → 过滤后非空；`GET /api/charts/bilibili/feed?page=1` 非空。
- `GET /api/recommend/for-you` 返回 `basis`、`seeds`、`tracks`，每首 `trackId` 形如 `bili:BV...:0`。
- 搜索页选 B站查「晴天」出结果；榜单页 B站 tab 可播；首页三个页签均可切换。
- 随机：连续下一首不重复，上一首可回退，刷新后状态保留。
- 浏览器三尺寸（1440 / 768 / 390）无溢出、无竖排、无控制台错误；封面圆角实测 8–10px。

### 实测结果（脚本 `test/verify-m24.mjs` + `test/shuffle-check.ts`）

| 项 | 结果 |
|---|---|
| 首页三页签 | 热门 6 行 / 为你推荐 6 行 / 分区流 20 卡，均可切换 |
| 播放 B站曲目 | 成功发票据（官方音源），播放条与右栏同步 |
| 随机按钮 | 右栏与全屏队列面板均可切换，`aria-pressed=true`，`pnpm exec tsx test/shuffle-check.ts` 通过（9 首不重复、回溯正确、snapshot 可恢复） |
| 榜单 B站 tab | 55 行（100 条原始经 60–600s 音乐区过滤） |
| 搜索 B站 chip | 40 行结果 |
| 三尺寸 | 1440×900 / 768×1024 / 390×844 均无横向溢出（`scrollWidth === clientWidth`），手机实测 Hero 10px / Tile 8px / 列表封面 8px |
| 控制台 | 0 错误（修复了 B站封面 Referer 403、B站歌词 400、右栏控件被播放条遮挡、ranking 作者字段错读四个问题） |

截图在 `test/shots/`（`m24-home-desktop/foryou/feed/mobile/tablet`、`m24-charts-bili-*`、`m24-search-*`、`m24-playing-desktop`、`m24-queue-shuffle`），机器可读结果在 `test/shots/report.json`。
