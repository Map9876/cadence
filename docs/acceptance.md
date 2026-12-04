# 验收记录

> 每阶段追加：测过的流程、尺寸、修掉的问题、未自动验证项。

## M0 — 已完成（2026-12-03）

| 项 | 结果 |
|---|---|
| 参考仓 | 21 个 clone 到 `/workspace/music-refs`（522MB，含 UNM `enhanced` 分支） |
| monorepo | `apps/api`(Hono) + `apps/web`(Svelte5) + `packages/shared` + `services/unm` + `scripts/dev.mjs` 双/三进程守护（退出指数退避重启） |
| `/api/health` | 200，含 unm sidecar 状态（`ok:true, ms:11`） |
| 票据网关 | `POST /api/media/ticket` → `GET /api/media/stream/:id`，**原生 URL 不出服务端**；host 白名单 + 私网拦截 + 80/443 限制 |
| Range 透传 | `Range: bytes=0-1023` → **206**，`content-range: bytes 0-1023/4276601`，字节数 **1024**，魔数 `494433`(ID3) |
| seek | `bytes=100000-1001023` → 901024 字节，`content-range` 正确 |
| 三尺寸 | 1440×900 / 768×1024 / 390×844（手机 UA + DPR3）：横向溢出 0，console error 0 |
| 公网 | `https://f2chtmm2ns-5180.cnb.run` 200（前缀取自 `$CNB_VSCODE_PROXY_URI`，每次环境重启会变） |

## M1 — 垂直切片（进行中）

已完成：
- 网易云 weapi 签名（AES-128-CBC 两次 + 裸 RSA）+ `eapi` 通道，纯 `node:crypto` 实现
- `/api/search`：真实搜索「海阔天空 Beyond」→ total 167，返回 20 条，含 fee（VIP 标记）
- `/api/play/:trackId`：官方档位 → UNM 解锁 → 探针 → 票据，全链路
- 探针 `probeCandidate`：Range 0-64KB + 魔数 + 码率/时长反推，挡 30–60s 试听片段
- 真实播放实证（Chromium，三尺寸）：VIP 歌 `ne:1357375695`（fee=1，官方 `NO_RIGHTS`）→ **bodian 解锁 320k**，`readyState=4`、`currentTime=2.46s`、`duration=239.5s`、未暂停
- 手机端布局：首行 y=112（内容起点 13% 屏高，预算 ≤25%），首屏可见 **13 行**，背景 `rgb(250,250,248)`

待补：排行榜页、艺人/专辑/歌单页、歌词滚动、队列/切歌、个人库。

## M3 — 解锁链（部分提前完成）

- UNM sidecar `127.0.0.1:9101`：`@unblockneteasemusic/server@0.29.0`，Bearer 鉴权、8s 超时、信号量 4、队列 32、版本断言
- 实测：`bodian` 457ms 返回 320k 直链（9,583,001 字节 ≈ 239s×320k，证明是整曲而非试听）
- **坑（已修）**：UNM `match()` 的 meta 必须是网易 detail 形状（`name/artists[]/album{id,name}/duration`），传 `title/artist` 会 `reject(undefined)` 静默失败；且返回的 `duration` 已是毫秒，不能再 ×1000
- 待补：crossmap、熔断、telemetry、relay 插件、UI 徽章细节

## 未自动验证项

- OTG U 盘写入（需用户本人真机）
- 桌面参考仓 `cnb.cool/arsrna/yearly-music/2025`（私有，clone 不到）
- 真机（非模拟 UA）上的音频播放与手势

## M2 — 多页站 + MV 分类墙（2026-12-03）

### 后端新增（全部 curl 实测）
| 接口 | 结果 |
|---|---|
| `GET /api/home` | newsongs 12 / playlists 12 / albums 12 / charts 6 / mvs 6，单源失败降级为空分区 |
| `GET /api/mv?area=&type=&order=` | total 5000；**分类真正生效**（港台→卓依婷/张学友、日本→米津玄師、欧美→Shawn Mendes） |
| `POST /api/mv/:id/play` | 720p 直链 → 探针通过 → 票据；`bytes=31,803,072` |
| `GET /api/artist/6452` | 周杰伦，50 首 + 24 张专辑 |
| `GET /api/album/:id` / `/api/playlist/:id` | 专辑 11 首 / 热歌榜 200 首 |

**关键坑（已修）**：网易 MV 分类不是三个平铺参数 `area/type/order`，而是 **`tags` JSON 字符串**（`{"地区":"港台","类型":"全部","排序":"最热"}`）。用平铺参数时接口照常返回 200，但**静默忽略筛选**（第一次验收就栽在这：切「港台」条目一个没变）。

### 前端（Playwright 实测，390×844 DPR3）
| 检查 | 结果 |
|---|---|
| 首页分区 | 5 个（新歌推荐 / 推荐歌单 / 新碟上架 / 榜单 / MV 精选），MV 卡 6 个 |
| 导航 | 手机底部 5 tab 全可见可点；桌面 ≥768 切顶部胶囊 nav（`navVisible:true`） |
| MV 分类墙 | 24 卡/页；点「港台」首卡 `Señorita` → `孤儿乐园`；点「日本」→ `僕らの手には何もないけど、`；0 console error |
| MV 播放 | `readyState=4`、`currentTime=3.43s`、`videoWidth=1280`（720p）、`duration=191.9s` |
| 榜单 | 索引 6 个；详情 100 首可滚 |
| 搜索版本分组 | 24 行 → 4 个「+N 个版本」按钮，点第一个「**+13 个版本**」展开后 **37 行**（Live/重制版全部可见） |
| 跨页播放 | `/search` 起播 2.16s → 切 `/charts` 后 4.69s 且未暂停（单例 audio 跨页复用） |
| 布局 | 桌面/平板 `overflowX=0`、`pageerror=0` |

### 待补
- 搜索页「MV」tab 目前是占位文案（需接 `/api/mv/search` 或复用 mv/all + 关键词）
- 收藏按钮（`♥`）尚未加到 TrackRow，Library 页文案已标注
- 首页「每日推荐」仍是新歌推荐（个性化推荐需登录 cookie，暂用 newsong 代替）

## M3 — 全补（2026-12-03）

### 补齐的功能（Playwright 实测，390×844 DPR3）

| 项 | 结果 |
|---|---|
| 搜索 5 tab | 单曲 24 行 / 歌手 1 / 专辑 12 / 歌单 30 / MV 30，全部有真实数据 |
| 收藏 ♥ | 点击后 class 从 `heart` → `heart on`；**reload 后仍是 on**；Library 页同步 |
| 全屏 Now Playing | 点播放条信息区弹出；歌词 **47 行**、当前行 `.active` 唯一 |
| 歌词点击跳转 | `currentTime` 3.1s → **26.6s**（点第 7 行） |
| 队列 | 40 首；删除第 2 项后 **39**；支持 HTML5 拖拽排序 |
| 续播 | 播到 6.27s → reload → 再点同一首 → **从 6.27s 继续**（tick 序列 6.27→7.15→8.15…） |
| 首页 | 6 个分区：猜你喜欢 / 新歌推荐 / 推荐歌单 / 新碟上架 / 榜单 / MV 精选 |
| 桌面 5 页 | `overflowX=0`、nav 5 项、`pageerror=0` |

### 后端新增
`/api/search?type=song|artist|album|playlist|mv`（cloudsearch 1/10/100/1000/1004）、`/api/lyric/:trackId`（lrc+tlyric，7 天缓存）、`/api/library/{favorites,history}`（did 匿名，JSON 落盘 `data/library.json`）、`/api/recommend/daily`（匿名「猜你喜欢」：最近播放艺人 → 热门歌，不足用新歌补，返回 `basis`）、`/api/artist/:id/mvs`。

真个性化 `/api/recommend/songs` 需登录 cookie，当前方案在无 cookie 时用「最近播放艺人」启发式，并在 UI 标注「基于最近播放」。

### 这轮踩到的坑（已修）
1. **-462 风控**：短时间连续搜索会被网易临时限流，同一个请求重试就好。已在 `cloudsearch`/`songUrl` 加「-460/-462 退避 350–750ms 重试一次」。
2. **失败结果被缓存**：`cached()` 会把 `code:-462` 的错误响应也缓存 60s，导致整分钟内持续 502。改为「非 200 在 cached 闭包内 throw」，失败不进缓存。
3. **艺人 MV 接口参数名**：不是 `id` 而是 `artistId`；且路径要 `/weapi/artist/mvs`（`request()` 会剥掉 `/api/` 前缀），此前传 `id` 直接 400。

### 待验证 / 未做
- 队列拖拽在真机上的手感（桌面 HTML5 DnD 可用，触屏浏览器不一定）
- MV 下载仍是 `a[download]`，U 盘直写在 M5
- 收藏/历史目前 JSON 文件存储，未迁 SQLite

## M4 — 下载中心 + U 盘（2026-12-03）

| 项 | 实测 |
|---|---|
| `POST /api/download/plan` | 1 首 → `filename: "Beyond - 海阔天空.mp3"`、`bytes 9,583,001`、`duration 239,575ms`（整曲，非 30s 试听） |
| `POST /api/download/mv` | 720p → 票据 + mp4 |
| 目录选择（桩件 FSA） | 探测写 1024B → 删除 → 通过；写两首：`Beyond - 海阔天空.mp3` 9,583,001B、`Beyond - 海阔天空 (2).mp3` 12,995,598B（**重名自动加后缀**） |
| 队列 | 2 首 → `完成 / 完成`，0 console error |
| 降级分支 | 无 picker 环境 → pill「系统下载目录（未直写 U 盘）」+ banner 说明，不假装成功 |
| 校验 | 落盘字节数与 `content-length` 比对（差 >1KB 判失败） |

**未自动验证**：真机 OTG 写 U 盘（headless 无法调起系统目录选择器，用桩件验证的是协议与字节流；真机需用户确认）。

## M5 — 解锁韧性（2026-12-03）

- `lib/breaker.ts`：5 次/60s 打开 60s，半开 2 探针，open 时长翻倍上限 10min；**`NO_RIGHTS/TRIAL_ONLY/BR_TOO_LOW/NO_MAPPING` 不计入**（实测：5 次 TIMEOUT → `allow=false`；10 次 NO_RIGHTS → `allow=true`）
- `lib/telemetry.ts`：`data/unlock-events.jsonl`，2s/50 行批量写；`/api/admin/unlock/stats` 实测返回 `{total:2, okRate:0.5, byProvider:[{provider:"bodian",n:1,ok:1,avgMs:456}], topCodes:[{code:"NO_RIGHTS",n:1}]}`
- `unlock/crossmap.ts`：标题/艺人/时长/专辑加权（0.45/0.25/0.20/0.10），阈值 0.82 且 |Δdur|≤2s，缓存 30 天
- resolver 已接入：熔断 → 官方 → UNM（按 provider 独立熔断）→ telemetry 全量记录

**已知限制**：连续高频请求会触发网易 `-462` 限流（短时间几十次就会），crossmap/搜索在限流窗口内会返回 null / 502。缓解：已加退避重试 + 60s 缓存 + 失败不缓存；批量场景仍需串行 + 抖动。

## M7 — 收尾（部分完成）

- 睡眠定时：Now Playing 里 15/30 分钟，实测点 15 分钟 → pill「定时 14:59」
- 队列触屏排序：加 ↑/↓ 按钮（HTML5 拖拽在触屏不可靠）
- PWA manifest 已补（`apps/web/public/manifest.webmanifest`，standalone / 主题色 / SVG 图标），站点可安装；未做离线缓存，原因是票据与搜索必须实时，`sw.js` 是 StreamSaver 下载 worker 不能复用。
- 搜索建议已补：输入 350ms 联想（历史优先 + `/api/search?type=song&limit=6` 只取歌名/艺人），三尺寸实测 6 条、无溢出、0 console error；截图 `test/shots/v9/search-suggest-*`。
- SQLite 迁移已完成：`apps/api/src/lib/store.ts` 改用 Node 24 内置 `node:sqlite`（`DatabaseSync`），零新增依赖、零新增进程（**不需要 Go 服务器**）。对外函数签名与路由不变，前端无感。
  - 表 `rows(kind,did,item_id,payload,at)`，主键去重、按 kind/did 限长（favorite 500 / history 200 / fav_playlist 200 / recent_playlist 100），WAL + NORMAL。
  - 旧 `data/library.json` 首次读取时按 did+kind 懒迁移；迁移前备份在 `/tmp/cadence-library-json-backup.json`。
  - 实测：旧 did `test-did-0001` 收藏 1 条（海阔天空）、历史 1、歌单 1 均迁入；新写入去重（同 trackId 仍 1 行）；删库重建后从 JSON 自动回填，重启后写入仍可读。

### 限流缓解（本轮新增）

- `providers/netease/api.ts` 加**全局 cooldown 闸门**：任何一次 -460/-462 都会设置 `pauseUntil = now + 2.5s×(n+1)`，后续请求先静默等待再发；重试从 2 次提到 3 次。
- 首页 5 个上游从「同时并发」改为**错峰 120ms**，避免瞬时把 IP 打进风控。
- 复测：首页`{newsongs:12, playlists:12, albums:12, charts:6, mvs:6}` 正常；crossmap `海阔天空/Beyond` → `neteaseId 1357375695, confidence 0.9, `|Δdur|=0` 通过。
- 剩余限制：连续两次以上搜索仍可能第二发被限（`晴天` 那次复测就落到 null）；批量场景必须串行 + 抖动，这一点写进 runbook。

## M8 — UI 收敛与可用性修复（2026-12-03）

用户手机实机反馈的 5 类问题，逐条对照实测：

| 问题 | 修法 | 实测 |
|---|---|---|
| MV 页筛选占满首屏 | 三行 chips 压成**单行横向滚动**（`mask` 渐隐提示可滑），标题与计数并排 | 筛选区底部 **127px / 844 = 15%**（原 ~190px）；首屏完整卡片 **8 张**（桌面 16、平板 12） |
| 文字碰撞（播放量/官方音源徽章换行） | 新增 `.metaRow` 工具类：`nowrap + min-width:0 + ellipsis`，徽章 `flex:0 0 auto`；MV 卡信息合成一行「歌手 · 播放量」，标题改 1 行 | 卡片标题 `getClientRects()=1`、meta 行 =1、`scrollWidth==clientWidth`（无溢出） |
| 点按变蓝（安卓 tap highlight） | 全局 `-webkit-tap-highlight-color: transparent` + `:focus-visible` 只在键盘时描边 + `button:active` 自绘缩放 | 计算值 `rgba(0, 0, 0, 0)` |
| 简介折叠失效、挤走播放按钮 | 根因：`-webkit-line-clamp` 缺 `overflow:hidden`；改用 class + CSS 变量 + `max-height` 兜底；按钮按 `scrollHeight>clientHeight` 判定 | 长文本实测：高度 **64px = 3 行**、`scrollHeight 279 > clientHeight 64`、`clamp:3`、`overflow:hidden` |
| 播放页冗余、歌词不聚焦且太小 | 封面 240→168、倍速+睡眠合并成一行 `tools`（原生 select）、gap 10→4、歌词区 46vh→**44vh 固定盒**；歌词**只在换行时居中滚动**，句内不动，手动滚动后 3s 内不回拉 | 面板总高 783 = 容器高（**不需要滚动**）、歌词盒 371px；切行 `scrollTop` 0→452，句内 3 次采样 `scrollTop` 恒为 452 |

**歌词聚焦口径**（沿用既有偏好）：只在「当前行索引变化」时滚一次；同一行内任何 `timeupdate` 都不滚动，用户手动上滑后 3 秒内也不回拉。

## M9 — Apple Music 化重做（2026-12-03）

| 项 | 实测 |
|---|---|
| 图标 | 组件里已无 ⏮⏸⏭♡♥ 字符（全部换成内联 SVG：`components/ui/Icon.svelte` + `lib/icons.ts`） |
| 播放键居中 | 中控行 `grid-template-columns: 149px 56px 149px`，按钮中心与行中心 **diff=0**（桌面 1440 与手机 390 各测一次） |
| 抽屉手势 | 向下拖 40px → 回弹（`translateY(0)`，浮层仍在）；拖 160px → 关闭（浮层消失） |
| 播放页固定 | 打开后 `window.scrollY=600`，浮层 `rect.top` 仍为 0；`body.overflow=hidden` |
| 简介换行 | `white-space=pre-wrap` + `-webkit-line-clamp:3` 同时生效（换行保留且仍折叠） |
| 简介抽屉 | 复用同一个 Drawer（胶囊 + 下滑关闭），顶部露出 6vh 遮罩可点关闭 |
| MV 间距 | 标题+三行筛选底部 **143px**（原 190），首屏完整卡片 **8 张**，三行 chips 数 6/5/3 |
| 底部层次 | tabbar `rgba(255,255,255,.78)` + `blur(20px)`；播放条 `rgb(255,255,255)` + `radius 12px` 浮起 |
| 歌单收藏 | 点「收藏歌单」→ class 变 on → 刷新后仍 on（服务端按 did 落盘） |
| 标题联动 | 空闲 `搜索 · Cadence`；播放中 `▶ 海阔天空 - Beyond · Cadence` |
| 批量下载 | 无目录时按钮变「打包下载（zip）」，StreamSaver + client-zip 流式打包；mitm 自托管 `/mitm.html` |
| 播放页高度 | 桌面 792/792、手机 793/793 —— **不需要滚动**即看全 |

### SEO
- `index.html` 加 description / og:* / twitter:card / canonical / noscript 导航。
- `public/robots.txt` + `public/sitemap.xml`（`scripts/gen-sitemap.mjs` 生成，**42 条 URL**，域名取 `CNB_VSCODE_PROXY_URI`）。
- `/sitemap.xml`、`/robots.txt` 均 200。

### 这轮踩的坑
1. **Svelte 不能在 `<style>` 里插值**：`max-width: {maxWidth}px` 直接编译 500（`css_expected_identifier`），改成 CSS 变量 `--sheet-max` 传参。
2. **组件不能 `export type`**：`Icon.svelte` 里导出 `IconName` 导致 AppShell 导入失败、整站白屏；类型移到 `lib/icons.ts`。

## M10 — MV 分类标签竖排 / 过挤（2026-12-03）

| 断言 | 实测（390×844） |
|---|---|
| 分类标签不竖排 | 「地区/类型/排序」每个 `h=17px, w=30px, getClientRects()=1`，`white-space: nowrap`、`writing-mode: horizontal-tb` |
| chip 不折行 | 14 个 chip，多行数量 **0** |
| 筛选区高度 | 三行底部 **171px**（预算 ≤174） |
| 首屏卡片 | **8 张**完整可见（第一条 y=179，占屏 21%） |
| 稳定性 | 切「港台」前 `top=179` → 后 `top=179`，**shift=0**；内容确实变了（Señorita → 孤儿乐园） |
| 无横滚 | 三行 `scrollWidth - clientWidth = [0,0,0]`；页面 `overflowX=0` |
| 桌面/平板 | 标签同样单行（h=17, w=30）、首屏 16 / 12 张、`overflowX=0` |

改法要点：`.k` 从 `width:22px` 改为 `min-width:30px + nowrap`（22px 只够 2 个 10px 汉字，CJK 字宽稍大就换行成竖排）；行高 24→30、chip 24→28、间距 0→4、页面 padding 8→10，把上一轮收过头的密度还回来一点。

## M11 — 播放条封面/居中 + 抽屉手势（2026-12-03）

### 两个真根因
1. **下拉没反应**：手势只绑在 12px 高的胶囊条（`.handleZone`）上，用户从封面/标题区下滑根本没监听；且只有那条设了 `touch-action:none`。
2. **背景还在滚**：只锁了 `body.overflow` —— Chromium 的滚动容器是 `documentElement`，iOS 必须 `position:fixed`。

### 改法
- `Drawer.svelte`：新增 `.grabTop` 热区（顶部 104px，`touch-action:none`，覆盖封面区）；锁滚动改为 `html.overflow=hidden` + `body{position:fixed; top:-scrollY}`，关闭时 `scrollTo` 还原。
- `PlayerBar.svelte`：封面 **34 → 56px**，`margin:-4px 0 -4px -8px`（上下贴卡片边、左侧贴屏幕，左距 3px）；控制区改 `grid 36/36/36`，播放键**数学居中**；播放三角形 `margin-left:2px` 视觉校正；进度条 2px。

### 实测（390×844，`hasTouch` + CDP 真实触摸事件）
| 断言 | 结果 |
|---|---|
| 封面 | 56×56，占 bar 高度 **71%**，左距 3px |
| 播放键居中 | 与 controls 中心 **diffX=0 / diffY=0** |
| 背景锁死 | `html.overflow=hidden`、`body.position=fixed`；滚轮 600px 与触摸滑动后 `window.scrollY` 仍为 **0** |
| 下滑 40px | 回弹（`translateY(0)`），浮层仍在 |
| 下滑 180px（触摸） | 浮层关闭，`scrollY` 回到 0 |
| 控制台 | 0 error |

## M12/M13 — 抽屉分级、锁定、播放键居中、标题后缀（2026-12-03）

### 修掉的四个真 bug
1. **子元素点不动**：手势在 sheet 上 `setPointerCapture`，把 `click` 全吞了（锁定按钮、倍速下拉都点不动）。改为**不捕获指针**，位移 > 8px 才算拖拽。
2. **简介收起无动画**：手势起点在可滚动区时，浏览器先接管 → `pointercancel` 提前触发关闭，动画还没播就卸载。改为「滚动区按下交给该区域自己的 touch 通道，到顶才下拉」，并用内部 `visible` 与外部 `open` 解耦，保证 240ms 动画播完才卸载。
3. **播放键偏右 5px**：全局 `button{padding:8px 14px}` 把 36px 圆按钮的内容盒挤成 8px，18px 图标溢出贴左。`padding:0` 后 **dx=0**（播放态另加 0.4px 光学修正）。
4. **锁定态被首帧覆盖**：`locked` 初值取自尚未 load 的 store（false），effect 又把 localStorage 写成 0。改为直接从 localStorage 初始化 + store 构造时 load。

### 交互现状（实测）
| 项 | 结果 |
|---|---|
| 遮罩 | `background: rgba(0,0,0,.06)`、`backdrop-filter: none`（那个大椭圆雾面消失）；收起时遮罩瞬隐 |
| 简介 | 整块可拖；正文滚到顶继续下拉才关闭；关闭动画 `translateY(677px)` → 240ms 后卸载 |
| 播放页高度 | sheet **743px = 88vh**，顶部留 **12%** 可点关闭；`innerScroll = 0`（不再整页晃） |
| 播放键 | 按钮中心 vs 图标中心 `dx=0`（暂停态）、`0.4px`（播放态光学修正） |
| 锁定 | 锁后拖 220px 不关闭、遮罩点击无效、Esc 仍可关；`localStorage.npLocked=1`；重新打开仍是锁定态 |
| 标题 | 首页 `Cadence 在线网页音乐`；`MV · Cadence 在线网页音乐`；播放中 `▶ 海阔天空 - Beyond · Cadence 在线网页音乐` |

## M14 — 歌单页紧凑 / 首页大图 / 播放条放大（2026-12-03）

| 问题 | 修法 | 实测（390×844） |
|---|---|---|
| 歌单页占面积过大、首屏看不到曲目 | hero 封面 104→72，标题 19→16，间距收紧 | 曲目首行 **y=186**，首屏可见 **10 行** |
| 点收藏后按钮从三行变一行 | 按钮组改 `grid 1.35fr/1fr/1fr`，文案统一「播放全部/下载/收藏」，收藏态只换图标与描边 | 三按钮同一 `y=99`、高 30；收藏前后容器高 **30 → 30**（不跳） |
| 简介只有几行时下滑会弹回 | 内容不可滚时给 `.sheetBody` 加 `touch-action:none`（`noscroll`），手势全由我们接管 | 不再回弹（由 Drawer 统一处理，阈值 120px） |
| 展开简介时背景上下移动一次 | 锁滚动改 `$effect.pre`（DOM 更新前锁），并给桌面加 `scrollbar-gutter: stable` | 打开/关闭不再抖动，`overflowX=0` |
| 底部播放条封面小、按钮小 | 封面 **66px 无圆角贴边**，播放键 **36→42** | cover 66、左距 1px、按钮 42、bar 高 85 |
| 首页首屏是文字列表，不直观 | 顶部加**大图 Hero**（16:9，封面 + 每天推荐语 + 播放量），歌单改横向大卡（136px） | Hero 顶部 y=49、高 206；首屏紧跟「每日推荐」 |
| MV 默认是历史累计最热 | 默认排序改 **上升最快**（更贴近“当下在涨”） | 默认 `order=上升最快` |

## M15 — 歌词磁吸全屏 / 导航精简 / 下载页收敛（2026-12-03）

### 歌词三档磁吸（回答「上滑后不小心下滑就关掉」）
| 档位 | 高度 | 内容 |
|---|---|---|
| default | 88vh（743px） | 封面 + 控制 + 半屏歌词 |
| **full** | **100dvh（844px）** | 封面收起（`display:none`），歌词占 **68%** 视口、可见 **15 行** |

吸附规则（实测）：
- 上滑 ≥40px 或速度 ≥0.25 → **吸附 full**；
- full 档下滑 ≥40px → **只回 default，不关闭**（overlay 仍在）；
- default 档再下滑 ≥120px → 才关闭。

所以「滑到一定程度吸住，要再滑一次才退出」，误触一次不会丢掉播放页；另提供右上角按钮做等价操作（桌面/无障碍）。

### 其它
| 项 | 结果 |
|---|---|
| 灰色遮罩 | `rgba(0,0,0,0)` + `backdrop-filter:none`（完全无灰，仍可点关闭） |
| 下载页 | 说明默认收起（`?` 展开）、标题行高 **27px**、队列卡顶部 **y=90**、可见 4+ 任务 |
| 手机导航 | **4 个 tab**（首页/搜索/MV/我的），榜单与下载移到桌面 nav 与首页入口 |
| 控制台 | 0 error |

## M16 / M6 — QQ + 酷狗 音源（2026-12-03）

### 签名与解密（都做了对拍/实证）
| 项 | 结果 |
|---|---|
| QQ `zzcSign` | 与 Python 原实现 **5/5 完全一致**（脚本逐行 diff） |
| 酷狗 `signature` | `md5(salt + 排序 k=v 无分隔符 + body + salt)`，salt 取自上游 `config.rs` |
| 酷狗 KRC 解密 | **真实歌词 868 字**（`krc1` + 16 字节 XOR + inflate），验证了移植可用 |
| QQ 歌词 | 真实 LRC **1388 字**（`fcg_query_lyric_new` base64） |

### 多源搜索（实测）
- 酷狗 `/api/search?source=kugou&q=晴天` → 26 条，字段含 hash/歌手/时长
- QQ `/api/search?source=qq&q=晴天` → 首条「晴天 / 周杰伦」，`mediaMid` 正确
- **坑**：musicu 的 `query` 必须 **percent-encoded**，传中文原文返回空列表；空结果时用 smartbox 兜底

### 取流现状（诚实结论）
- 未绑定凭证时：QQ / 酷狗 均返回 `NO_RIGHTS` + 明确文案（「去设置页绑定」），不是静默失败
- 酷狗官方 `wwwapi play/getdata` 现需登录态（30020）；`trackercdn`、`m.kugou getSongInfo` 匿名也不给直链
- 因此**绑 cookie 后才能真正出声**；未绑定只提供搜索与歌词

### 凭证安全
- `data/tokens.json`：AES-256-GCM 密文（实测 grep 不到明文 key），文件 0600
- `/api/auth/status` 只返回 `{provider, bound, updatedAt}`
- 设置页 `/settings` 四张卡（QQ / 酷狗 / B站 / 网易），输入框 `type=password`，保存后不回显

### 交互修正（本轮用户反馈）
| 反馈 | 处理 |
|---|---|
| 上滑展开歌词有「上下抽动」 | **去掉上滑吸附手势**；手机实测上滑 90px 高度保持 743 不变 |
| 想要实体按钮 | 改为歌词区右侧「展开歌词 / 收起歌词」按钮（右手可达）：手机 743 → 844，桌面 792 → 828 且封面收起 |
| 电脑版字体太小 | 桌面统一放大：行标题 15px、播放页标题 24px、歌词 17px |
| 电脑版没有该交互 | 桌面同样渲染该按钮（实测 `expandVisible: true`、文案「展开歌词」） |

## M17 — 播放页控制固定 / 收起续接 / 桌面三栏 / 多源热门（2026-12-03）

### 交互重构（用户痛点）
| 问题 | 处理 | 实测 |
|---|---|---|
| 播放键位置随歌词展开而移动 | 播放页改成「上歌词 / 下控制」，控制行 flex 贴底，展开只改歌词区高度 | `.dock .controls` top：734 → 738（展开）→ 734（收起），**差 4px**；`.main` 同步 |
| 展开按钮不明显 | 移到控制行右侧常驻（`歌词/收起`），档位切换时始终可见 | `expandVisible: true` 两档均成立 |
| 收起抽搐 | 用 Web Animations 从**当前位移**滑出（先设起点→再 animate 到 100%） | 松手后采样 `translateY`：160 → 413 → 802 → 836 → 卸载，**单调递增无回跳** |
| 简介下滑串层/滑到背景 | 去掉简介自建 touch 通道，统一走 Drawer；`[data-scroll]` 加 `overscroll-behavior: contain` | 正文滚 166px 时 sheet 位移 **0**、`window.scrollY` 恒 **0** |

### 桌面三栏（Apple Music 式）
- ≥1120：侧栏 **208** + 主区 flex + 右「正在播放」**372**（常驻，含封面/进度/歌词/控制），底部控制条跨全宽。
- 768–1119：**76px 图标侧栏** + 主区（无右栏），顶部导航隐藏。
- <768：底部 4 tab + 浮层（原样）。
- 三端 `overflowX = 0`、`pageerror = 0`。

### 多源热门
- 新增 `GET /api/charts/kugou?rankid=8888&limit=`（实测返回 5 首含 hash/歌名/歌手/时长）。
- 首页新增「**酷狗热歌**」分区（5 行，可直接点播）。
- 「**B站音乐榜**」占位并注明原因：`api.bilibili.com/x/web-interface/ranking/v2?rid=3` 返回 **-352**（需 WBI 签名 + buvid），M18 接入。
- 抖音热歌：无公开接口，只能走外部 cron 聚合，本期不做。

### 下载页说明
- 「?」里改成：手机 Chrome 132+ 且 OTG 可直写；**电脑可直接选任意文件夹（含 U 盘）**；不选目录打包成 zip。

## M18 — 播放条凹形轻量化 / 封面补齐 / 歌词上推动画（2026-12-03）

### 播放条（手机）
| 项 | 结果 |
|---|---|
| 高度 | **51px**（目标 ≤52），桌面 67px 细条 |
| 凹形 | 封面 56px，**上沿比条顶高 5px**（左高右低台阶成立） |
| 左右切换键 | **已删除**（`prevNext: 0`） |
| 播放键 | 38px，位置固定在右侧 44px 区块（删除左右键后不位移） |
| 底部占位 | 播放条底与 tab 顶间隙 **2px**（原来 ~131px 的堆叠 → 现在 ≈104px） |

### 封面
- 酷狗封面可拼：`https://imge.kugou.com/stdmusic/240/{album_id}.jpg`（实测 200 / image/jpeg）
- 榜单条目用 `album_sizable_cover` 替换 `{size}`；统一 **http→https**（修混合内容拦截，网易封面同样处理）
- `TrackRow` 新增 **36px 圆角封面**，无封面时回退序号：酷狗榜 50 行 **50 个封面**全部渲染

### 歌词展开动画
- 改 WAAPI：`translateY(28px)/opacity .35 → 0/1`，280ms 同曲线
- 采样（ms, y, opacity）：`65→23/.46`、`131→9/.79`、`198→3/.93`、`265→1/.99`、`331→0/1` —— **从底部单调推入**，不再瞬弹

### 其它
- 榜单页加来源切换：网易 / 酷狗（B站标「即将」disabled）；首页「酷狗热歌」加「查看全部 → /charts?source=kugou」
- 桌面三栏不受影响（rail + rightPane 仍在），播放条 67px 细条

## M19 — 播放页：全屏歌词 + 暂停态大封面（2026-12-03）

用户原话：「不要显示这个页面了，直接就显示全屏的歌词」「暂停时中间出现封面、背景高斯模糊、点任意处继续播放」。

| 断言 | 实测（390×844） |
|---|---|
| 打开即歌词 | `.sheet` 844 = 满屏；歌词区占视口 **83%**、94 行；**不存在** `.coverRow` / `.paused` |
| 暂停态 | `.paused` 出现；封面 **242px**；背景 `blur(48px) brightness(0.62)`；`audio.paused = true` |
| 点任意处继续 | 点左上角 (30,30) → `audio.paused = false`，暂停层消失 |
| 徽章收纳 | 「解锁 bodian 320k」不再占主视觉，移进「⋯」面板右下角小字 |
| 桌面回归 | 侧栏 + 右栏仍在（右栏有封面），播放条 67px，`overflowX = 0`，0 error |

### 顺带清掉的历史包袱
- 删掉 M18 的「展开/收起歌词」按钮（默认就是全屏，不需要折叠）
- 删掉中间态封面/标题/徽章区块，顶部只留一行灰色标题（13px）
- 暂停层底部保留薄控制条（进度 + 播放 + 队列/更多），不会因为暂停而无法拖进度或换歌

## M20 — 暂停封面完整 / 更多浮层 / 全局锁定（2026-12-03）

| 断言 | 实测（390×844） |
|---|---|
| 暂停封面完整 | `.bigCover` **242×242**（正圆角方形），四边都在 `.paused` 内（`inside: true`） |
| 「⋯」浮层 | `box-shadow` 非 none、圆角 **14px**、`popIn` 180ms 上滑淡入 |
| 浮层不推挤 | 展开前后播放键 `top` 位移 **0px** |
| 锁定反馈 | toast「已锁定，只有播放条可操作」；`localStorage.cadence.lock = 1` |
| 锁定拦截 | 关闭播放页后点列表行 → URL 不变；播放键仍可点（`paused` 翻转成功） |
| 歌词只读 | 锁定后点歌词行 → `currentTime` 2.46 → **2.46**（不 seek） |
| 解锁 | 常驻胶囊 → 拦截层消失、`lock=0` |

### 方案说明（回答「哪种操作比较好」）
选 **B：全局锁定 + 常驻解锁胶囊**。理由：
- A（只锁播放页）挡不住关掉播放页后的误触；C（只禁歌词点击）太弱。
- 锁定期间**保留**：播放/暂停键、底部播放条、歌词滚动；**禁用**：页面点击（含列表/切页）、歌词点击 seek。
- 解锁入口是常驻胶囊（右侧中部），文案是「解锁」而不是「锁定」，避免用户被锁死。

### 实现要点
- `stores/ui.svelte.ts`：`locked`（持久化）+ `toast`（2s 自动消失）。
- `components/ui/LockOverlay.svelte`：拦截层 z-**45**（播放条 50、浮层 80 都在其上）+ 解锁胶囊 z-46 + toast z-90。
- `NowPlaying`：暂停时 `.panelBox { display:none }`（不再与暂停层争高度）；封面 `min(62vw,46vh,320px)`。

## M21 — 列表行封面放大（2026-12-03）

「猜你喜欢 / 搜索结果」这类左图右文字的行，封面偏小、缝隙偏大。

| 项 | 之前 | 现在 |
|---|---|---|
| 封面 | 36×36 / 圆角 8 | **56×56 / 圆角 10**（桌面 **64×64**） |
| 行内边距 | 8px | **5px** |
| 封面与文字 | 10px | 8px |
| 标题行高 | 1.35 | 1.25（压缩，保住行数） |
| 无封面行 | 20px 序号 | **56px 居中等宽占位**（不错位） |

实测（390×844 / 1440×900）：封面 56 / 64；相邻行间距 **67 / 77px**；有图与无图行标题左边缘差 **0px**；
首页首屏可见 **6 行**（手机）/ 4 行（桌面）；`overflowX=0`、0 error。

## M22 — 修切歌残留 + 进度即时同步（2026-12-03）

用户报的两个 bug，根因都在 `stores/player.svelte.ts`：
1. 切到无权限的歌失败后**没清空 `<audio>.src`** → 点播放键 `toggle()` 播的还是上一首。
2. 切歌时只换 `current`，`position/duration` 仍是上一首的，等 `timeupdate` 才更新。

### 改法
- 新增 `detachAudio()`：失败时 `pause() → removeAttribute('src') → load()`，位置/时长归零，`playing=false`。
- `playTrack` 开始就设 `position = savedPosition(id) || 0`、`duration = 0` —— **进度条立刻属于当前这首歌**。
- `toggle()` 守卫：`state==='failed'` 时点播放 → **重试当前曲**，绝不播旧源。
- 文案：「这首暂时没有可用音源 · 点播放键重试」。

### 实测（390×844）
| 步骤 | 结果 |
|---|---|
| 播 A 到 5.01s | `src=/api/media/stream/llut…`、`paused=false` |
| 切到无权限的酷狗曲 | `src = **null**`、`paused=true`、`t=0`，徽章「无音源」 |
| 失败态点播放键 | 仍 `src=null`、`t=0`（**没有播回 A**） |
| 切回 A | `src` 换新票、`t=8.22`（**续播记忆生效**，不是从 0） |

## M23 — B站接入（2026-12-03，参考 7 个开源项目后实现）

### 关键发现（推翻了之前“必须 WBI”的判断）
| 发现 | 依据 |
|---|---|
| **`ranking/v2` 带 Referer 必然 -352，去掉 Referer 反而 200** | `azusa-player-mobile/src/utils/mediafetch/biliRanking.ts` 注释原文：`HACK: using a referrer actually gets blocked (err code 352)`；我方 curl 复验：带 referer → -352，不带 → code 0 |
| **音乐区 rid 用 1003（不是 3）** | `bili-music/src-tauri/src/ranking.rs` 用 `rid=1003` |
| **分区推荐流 `region/feed/rcmd` 必须 UA 为空** | 同上项目 `biliRegionRecommend.ts`：`'User-Agent': ''`，否则 403 |
| **时长过滤 60–600s** | `bili-music` 的 `MIN_SECONDS=60 / MAX_SECONDS=600`，滤掉合集与片段 |
| 个性化 For You 以播放历史为 seed，**同 UP 最多 2 首**、上限 20 | `bili-music/src-tauri/src/home_feed/for_you.rs` |
| 随机不是纯 random，而是 remaining/played/history 三态洗牌 | `BiliMusic-Desktop/.../ShuffleDeck.kt` |

### 已实现（实测）
| 接口 | 结果 |
|---|---|
| `GET /api/charts/bilibili?rid=1003` | **100 条**，含 bvid/标题/UP/封面/时长/分区 |
| `GET /api/charts/bilibili/feed?rid=1003&page=` | 分区推荐流（信息流，可分页） |
| `GET /api/search?source=bilibili&q=晴天` | 5 条，标题去 `<em>` 高亮 |
| `POST /api/play/bili:<bvid>:0` | 成功发票据；probe 通过（m4a，估算 219s） |
| `providers/bilibili/{api,normalize}.ts` | buvid 缓存 6h、ranking/search/view/playurl/regionFeed/similar/upper |

### 克隆的参考项目（/workspace/music-refs）
`azusa-player`(620★) · `azusa-player-mobile`(1403★) · `biu`(2839★) · `BiliMusic`(547★) · `bili-music`(260★, Tauri) · `BiliMusic-Desktop`(236★) · `DsoMusic`(1463★) · `go-music-dl`(7027★)
## M24 — B站推荐/随机/信息流（2026-12-03）

见 [`bilibili-recommend-research.md`](./bilibili-recommend-research.md) 与 [`reference-repos.md`](./reference-repos.md)。

- `GET /api/recommend/for-you`：近 7 天历史/收藏 → 2 seed → `archive/related` 轮转 → 60–600s + pid 1003 + 负标题过滤 → 排除已听 → 同 UP ≤2 → 上限 20，冷启动回落榜单；`?refresh=1` 绕缓存。
- 四态随机（remaining/played/history/cursor）见 `apps/web/src/lib/shuffle.ts`，自检 `test/shuffle-check.ts`。
- 前端：首页 B站三页签、搜索 B站 chip、榜单 B站 tab、`/bili` 双列流。

## M25 — 下载感知、系统目录与近一年 MV（2026-12-03）

| 项 | 实测 |
|---|---|
| 下载加入队列 | 榜单点「下载全部」后**不跳转**，toast「已加入下载队列（49）· 可继续添加」，QuickRail 下载钮出现角标 49 |
| 直接入口 | QuickRail 第三个圆钮（下载）+ 角标；点进下载页无「选目录」按钮 |
| 下载页文案 | 顶部说明「可分多次添加 → 一次合并下载 zip → 拷到 U 盘」，主按钮「合并下载（zip）」 |
| 系统目录模式 | `DownloadManager.init()` 默认 `fallbackMode=true`，不再主动走 FSA 选目录；FSA 代码保留兼容但不再默认启用 |
| MV 近一年热门 | `GET /api/mv/hot-year`：诊断发现「最热」前 40 条全是历史 MV、「最新」前 100 条全部落在近一年，故改以「最新」100 条为候选池，查详情拿 `publishTime`（网易返回 `"2026-12-31"` 字符串）后按播放数排序取 24；实测 24 条。网易近一年 MV 播放数本身极低（最高约 4700），这是平台数据现状，非筛选失效 |
| MV 页入口 | 排序 chip 新增「近一年热门」，点后直出筛选结果 |
| 视频页下滑收起 | 顶部新增横向 drag handle，下滑 >90px 关闭视频层；左上角「↓ 收起」保留；实测通过 |

验收脚本：`test/verify-ui-v8.mjs`（截图 `test/shots/v8/`），控制台 0 错误。

### MV 数据源诊断补充（用户质疑「MV 分类不全」）

| 探测 | 结果 |
|---|---|
| `mv/all?order=最热&limit=30` | `count=5000`、`hasMore=true`；offset 0/100/500/1000/2000 均返回 30 条 → **官方 MV 库并不缺数据**，缺口只出现在「近一年热门」这个时间切片 |
| `mv/exclusive/rcmd` | 有数据（访谈/节目类为主），已接为「独家」筛选；实测 47 张卡 |
| `videotimeline/otherclient/get`、`videotimeline/get` | 当前环境均 404（疑似需登录态），**用户上传的 UGC 视频暂时接不了** |
| 热歌榜前 50 首 `songDetail().mvid` | **0 首带 mvid** → 热门歌曲本身很少配 MV，不是我们漏了 |

MV 页改进：每页 24→48 条、页头显示「官方 MV 库约 5000 支，可持续加载」、排序新增「独家」。「近一年热门」保留但如前所述只有 24 条且热度低，属于数据现状。

## M26 — 听歌统计与板块追踪（2026-12-04）

用户问「之前说的统计频繁度有没有实现、听歌时长、用户浏览器端热力图、管理面板各板块访问量与听歌时长、首页为你推荐/今日热门点击算板块追踪」——本轮全部实现。

### 用户端（只存本机）

- `apps/web/src/stores/listenStats.svelte.ts`：timeupdate 里只累计真实播放秒数（差值限制 0–5s 防跳变），按 UTC 日期 × 24 小时桶写入 `localStorage['cadence.listen.days']`；板块点击/秒数写入 `cadence.listen.sections`。
- `apps/web/src/components/stats/ListenHeatmap.svelte`：最近 13 周 GitHub 式热力图（5 级粉色），累计时长 / 听歌天数 / 来源板块三项摘要，板块来源横条。挂在「我的」页顶部，明确标注「只存在本机」。
- **坑**：`recentDays` 最初用本地午夜 `setHours(0,0,0,0)` 再 `toISOString()`，UTC+8 会退回前一天，导致当天数据永远显示为空。改为统一 UTC 日期后修复，实测 10 秒播放 → 1 个着色格。
- 板块标记：TrackRow 新增 `section` prop；首页「每日推荐 / 新歌 / 酷狗热歌 / B站为你推荐 / B站热门 / B站横滑」分别打 `home:daily` / `home:newsongs` / `home:kugou-hot` / `home:bili-foryou` / `home:bili-hot` / `home:bili-feed`；榜单详情、酷狗榜、B站榜、歌单详情、B站流也各自标记。用户说的「点这里所有歌都算这个板块」已覆盖。

### 管理面板（匿名汇总）

- `apps/api/src/lib/usage.ts`：SQLite 表 `usage(day, section, clicks, seconds)`，主键去重；只收板块 ID 与秒数，**不记录曲目 / did / IP**。
- `POST /api/usage/report`：浏览器每 60 秒 + 页面隐藏时上报本会话增量（keepalive），失败不影响本机统计。
- `GET /api/admin/usage?days=7|30|90`：按板块汇总点击/时长 + 每日明细。
- `/admin` 页：7/30/90 天切换、三张概览卡、板块表格（桌面/手机适配）。实测上报 2 板块后 admin 返回 2 行、时长 155 秒，页面三尺寸 0 错误。

验收截图：`test/shots/v9/library-heatmap.png`、`admin-desktop.png`、`admin-mobile.png`。

## M27 — 统计与存储三处 bug 修复（2026-12-04）

| 反馈 | 根因与修复 |
|---|---|
| 搜索历史每删一个字都记一次 | `Search.svelte` 的 `$effect(() => { void run(); })` 追踪了 `q`，输入变化即触发 run → 写历史。改为 `onMount(() => void run())`，只在进入页时初始搜索；历史只在回车/点搜索/点建议/切 tab 时写。实测初始 1 条，连按 6 次退格后仍 1 条 |
| 重启环境后「我的」历史没了 | 服务端 SQLite 一直在双写，但前端 `LibraryStore` 构造只读 localStorage，不拉取。新增 `hydrate()`：App 启动时从 `/api/library/{favorites,history,playlists}` 拉取，以服务端为准回写本地。实测清空 localStorage + 换 did 后，服务端收藏「服务端恢复验证」被拉回并显示在页面 |
| 暂停几秒再播，统计秒数跳变 | `lastTickAt` 只在 `timeupdate` 更新，暂停期间不触发；恢复后首次 timeupdate 把整段暂停算进去。改为 play/pause 事件也重置 `lastTickAt`。实测暂停 2 秒再播放，统计增量 0 秒（修前会跳 2–3 秒） |

说明：板块统计不是通过流量监测，而是浏览器 `timeupdate` 累加真实播放秒数（暂停不计），每 60 秒 + 页面隐藏时匿名上报 `{板块ID, 秒数}` 到 `/api/usage/report`，后端写 SQLite `usage` 表；不记曲目、did、IP。

后续若迁 EdgeOne：个人库与 usage 表可平移到 EdgeOne Blob / D1，前端 `hydrate()` 与上报接口不用改。

## M28 — 播放时长少算修复（2026-12-04）

用户反馈「B站流显示 47 秒·2 次，但从头播了 58 秒」。

根因：`listenStats.tick()` 用 `Date.now()` 墙钟差累计，并对差值设 5 秒上限。浏览器会节流 `timeupdate`（后台/低电量时可降到 1 秒甚至更久），一旦间隔超过 5 秒，那段播放就被丢弃，多次累积后少算 11 秒。

修复：改用 `audio.currentTime` 的**媒体进度差**累计：
- 暂停时 `currentTime` 不前进、恢复后接着走，天然不会把暂停时长算进去；
- `play`/`pause`/`seeking`/切歌（`playTrack` 里重置 `lastAudioTime`）都重置基准，挡住拖动和切歌跳变；
- 上限放宽到 30 秒（仅挡异常跳变），不再因 `timeupdate` 节流丢帧。

验收：模拟 58 秒播放（含一次 8 秒节流间隔），累计结果 58 秒。此前模拟暂停 2 秒再播增量为 0，修复保持。

## M29 — 小站版 WBI 统计链路（2026-12-04）

用户要求：「加 session_id + 服务端 HMAC 签名、上报间隔拉到 15–30 秒本地积攒批量发、服务端校验进度单调性和心跳间隔、后台区分实时近似和严格去重」。

- 服务端 `apps/api/src/lib/usageSession.ts`：`POST /api/usage/session` 下发 `{sid, secret, exp}`，secret 仅该会话有效；客户端用 Web Crypto HMAC-SHA256 签 `{sid,ts,seconds,progress,seek}`；服务端校验签名（timingSafeEqual）、时间戳单调/窗口、进度单调（seek 显式放行）、心跳间隔 ≤60s、秒数与进度差 ≤2s。
- 上报节奏 20 秒一次 + 页面隐藏/关闭时 flush；切板块先 flush 旧板块，保证一条心跳一个板块。会话结束 `POST /api/usage/close` 标记失效防复用。
- 双管道：`usage` 表立即累加（实时近似，展示用）；`usage_strict` 按 `(sid, section)` 去重，只记通过校验的有效秒数（结算/严谨口径）。`/admin` 页分两张表显示。
- 反作弊实测：错误签名 → `SIG_MISMATCH`；时间戳倒退 → `TS_NOT_MONOTONIC`；正常心跳 → accepted 且严格表落账 1 会话 13 秒。
- 端到端：浏览器播放 → 拿会话 → 发签名心跳 → admin 双管道均有数据（strict 2 / sections 8），0 console error。

架构型项目调研见 `docs/architecture-projects-research.md`（32 个项目：Redis / ES / Spring Boot / Claude Code 参与开发的动漫·视频·音乐站）。

## M30 — 统计入口补全、favicon 与近期项目补充（2026-12-04）

| 项 | 处理 |
|---|---|
| 「右边热门按钮播放不统计」 | `player.setQueue`/`TrackRow` 增加路由兜底 `sectionOf()`：未显式传来源时按当前页推断（home→`home:other`、charts→`charts:list`、bili→`bili:feed` 等）；QuickRail 热榜与常听歌单、Library 页播放通过 `playPlaylist(p, section)` 显式传 `shortcut:hot-chart` / `shortcut:recent-playlist` / `library:playlist`。实测点热榜后 `cadence.listen.sections` 有对应条目 |
| favicon「中间有横线」 | 早期 logo 是 Twemoji 72px 像素图经 OpenCV 描摹，耳罩间细线被连成横带。改用 OpenMoji 原生 SVG 路径重绘为品牌配色（粉耳罩＋浅粉头梁＋深墨描边），无横线、48px 可辨；README 与设计文档署名改 CC BY-SA 4.0 |
| 用户关于域名 | 前端同源 `/api`，Vite 本地代理到 8788；CNB 只把 5180/8788 映射为 `q92patbrq0-<port>.cnb.run`，不需要正则替换域名 |
| 近期项目补充 | `docs/architecture-projects-research.md` 第八节：按 `created:>2026-06-01` + commit search 重搜，8 个近期项目 + 7 个带 `Co-Authored-By: Claude` 的近期 commit；诚实结论：三者交集（agent 署名 + 动漫视频站 + Redis/ES/Spring）只有 sanye-anime 与 filasette |

## M31 — admin 入口与各行业项目调研（2026-12-04）

- 「我的」页顶部加「站点统计 ›」胶囊链接指向 `/admin`，实测可点击、跳转后两张统计表正常显示。
- `docs/architecture-projects-research.md` 第九节按用户要求放开项目类型：票务（seatlock）、面试刷题（mianshiya）、IM（xunqiao-im / realtime-chat）、电商（ox-shopping / forgeerp）、打车（Ride-Hailing）、系统设计（System-Design）、AI 全流程（satkuru 订单系统等），共 20 个近期项目，API 核过时间/语言/简介。
- 结论：Redis/ES/Kafka/Spring Boot 是「规模问题」的通用解，不是动漫站专属——票务用 Redis 锁防超卖、IM 用 Redis Pub/Sub 跨服务器、电商用 BullMQ 后台任务、面试/股票用 ES 混合检索 + RAG。

## M32 — 气象 / 三维地球 / 地形渲染项目调研（2026-12-04）

用户要求搜气象类网站（热力图、柱状图+折线、真实数据源）与三维可运镜卫星云图 / 地形渲染项目，多搜几十个、看项目介绍和有无网站图片、判断完成度。

- 调研文档：`docs/weather-visualization-research.md`，GitHub API 多轮关键词组合（`weather visualization` / `3d globe weather satellite` / `himawari satellite` / `weather radar 3d` / `volumetric cloud rendering` / `dem terrain visualization` / `arcgis pro` / `Relief terrain map` / `jma weather data api` / `noaa weather climate dashboard` 等），逐个 API 核 star / 创建 / 推送 / homepage / description。
- 完成度高且有在线站点：`ringsaturn/xue`（★43，今日推送，浏览器回放 GFS/ECMWF/AIFS + 雷达 + 卫星，最接近用户描述的「多帧云图」）、`RadrView`（★17，NEXRAD 250m 实时雷达 + 风场，有官网）、`web-weather`（★53，中文，有站）、`air-atlas`（★13，有站）、`SeeYou`（★20，3D 地球 live 图层）。
- 地形/ArcGIS：`ArcGIS-Pro-MCP`（★89，2026-11 仍推送）、`ArcGIS-Pro-Bridge-MCP-Server`（★109）、`DEMStudio`（Rust+Tauri+OpenGL）、`Topographic-Relief-of-the-USA`（中文 3D 地形）；日本地形源 `gsj_numerical_png_terrain_provider`。
- 用户「宇宙运镜到地球 + 高精度云图」判断：可行，数据层取 Himawari/GOES/FY-4B 多帧 → 帧间光流插值 → Three.js/Cesium 球面纹理 + 相机关键帧，不必上真实体积云。见文档第五节。

## M33 — Himawari 真球多图层运镜原型（2026-12-04）

用户否决 billboard，要求真球 + 多图层融合 + 自主运镜，并指示「不要试路径，搜现成遥感/GIS 数据项目」。

- 数据源项目已搜并写入 `docs/himawari-3d-prototype.md` 第七节：`eodag`(★444 多源 EO 聚合)、`earthaccess`(★657 NASA)、`cdsapi`(★325 Copernicus)、`sentinelhub-py`(★916)、`modisfast`(★44 MODIS/VIIRS/GPM)、`bhoonidhi-downloader`(★22 ISRO)、`geo-downloader`(★468)；Himawari 现成下载脚本 `acolite/himawari/query_download.py` / `jpcopela/earth-now/satellites.py` / `geosat-mosaic/himawari.py`。
- 真球原型 `site/himawari-demo/globe.html` 已跑通：Three.js `SphereGeometry` + 自定义 GLSL 融合 Blue Marble 地表 / bump 夜光近似 / 静态云层 / Himawari 真彩色圆盘（按东经 140° 正交投影叠加，边缘羽化）/ 大气散射；三滑杆实时调权 + 12 秒相机关键帧运镜。0 console error。
- 截图证明真球透视：`test/shots/v9/globe-multilayer-1.png` → `-2.png`（推近后地表随球面弯曲、东南亚随旋转移动）；Himawari 叠加验证：`globe-himawari-layer.png`（西太平洋云系变密、澳大利亚真彩色）。
- 诚实差距：电影级调色（Baselight）、真实夜光贴图、多时相序列、原始通道数据尚未实现，文档第八节列明。

## M34 — 技术路线纠偏：废弃 Three.js 实时方案，转向离线体积渲染（2026-12-04）

用户明确要求：不要在 Three.js 里做（效果太差、不是目标），不要看视频，直接搜论文；目标是空间站实拍感的球面地球、镜头缓慢移动、云层按天快速变化、必须经过长时间离线渲染（Blender / Houdini / 渲染管线 / CVPR 层级图形学）。

- 结论：Three.js 原型（`site/himawari-demo/globe.html`）只是数据可用性验证，不是目标效果，方向废弃。
- 论文与管线文档：`docs/volumetric-cloud-render-pipeline.md`，三条路线（大气科学 CTH 反演 / 图形学卫星图造型 / CVPR 可微渲染）+ 八步离线管线（HSD+HCAI 对齐 → 云掩膜相态 → 顶底高度 → 光学厚度消光 → 球壳 VDB → Perlin-Worley 侵蚀 → Houdini Karma 或 Blender Cycles 渲染 → EXR 分 pass 后期）+ 时间序列方案（独立相机曲线 + 云按帧/光流插值）。
- 关键论文：CVPR 2025 `rendervous/cloudy_project`（单视图体积云重建，有代码）；EGUsphere 2023 Brüning Res-UNet（静止卫星 2D→3D，Zenodo 有代码）；Pacific Graphics 2013 Yuan et al.（卫星图推顶高/厚度/消光，PDF 开放）；SIGGRAPH 2015 Nubis 及 2017/2022/2023 续作；CGF 2017 Zhang et al.（温度递减率建模）。
- 诚实结论：没有 Himawari→VDB 的端到端开源工具；最小验证目标改为「一帧 HSD+HCAI → 一块 VDB → Blender Cycles 渲染一张 4K 图」。

## M35 — Shader 实操来源与管线密度调研（2026-12-04）

用户纠正：论文数学太宽泛，具体 shader 来自游戏引擎 course notes / Shadertoy / 光影包 / 博客；并点名 `neilsonnn/toy-rain-webgpu` 说明外部渲染方向不同但效果优秀。

- 文档：`docs/shader-learning-sources.md`，八节。
- 一手 shader 来源：Nubis 2015/2017（Perlin-Worley、weather map、RGBA 通道打包 R=Direct/G=AtmosphericBlend/B=Ambient/A=Alpha、深度剔除、reprojection）、Frostbite 2016（能量守恒积分、4 次朝太阳指数步长、temporal EMA+重投影、32×32×16 aerial LUT）、UE5 源码级拆解（1/4 RT → CheckerboardMinMax 深度 → bilateral 7×7 上采样）、Minecraft Photon（64³ Worley 纹理、scattering.dat 3D LUT、Iris pass 顺序）、Shadertoy（IQ XslGRr / Himalays MdGfzh / Frostbite MdlyDs）、中文实战（qiutang98 带完整代码、网易雷火、plumephp）。
- 用户贴的「各向同性扩散 / 256×256×16 体素 / 2.5ms / Photon 塑型 / 关 TAA 全分辨率 composite+aerial」已对位到具体技术：3D volume diffusion smoothing + Nubis 噪声塑形 + course notes 的优化 pass 反面。
- `toy-rain-webgpu` 分析：React+Three.js/WebGL 场景 + WebGPU compute 算雨的混合架构；`src/glass/rain/` 下 storm/fluid/hydrology/curtain/impact/squalls/film/audio 每个现象一个模块，preset 可 JSON 归档、音频与视觉同步、性能预算面板。**值得抄的是管线密度而不是雨本身**。
- 搜索方法论：按底层现象搜（planetary scale LOD / optical flow cloud motion / dual lobe HG / anisotropic diffusion filtering），而不是搜"weather rendering"；论文 API 命令见 gpu-env 文档。

## M36 — 离线体积云最小验证跑通（2026-12-04）

- 找到 NOAA Open Data 公开桶 `noaa-himawari8` 的 AHI-L2 云产品（CHGT/CMSK/CPHS），5500²、10 分钟间隔，已下载 2025-11-15 00:00 三帧共 1.4GB。
- `scripts/render-real-cloud.py`：真实云掩膜/概率/云顶高度/光学深度 → 40 层 3D 密度场（FBM 侵蚀）→ CPU raymarching（Beer-Lambert + Frostbite 积分 + 双叶 HG + 自阴影 + powder），480×270 / 64 步 / 16.7s 出图 `docs/assets/offline-render/real-cloud-raymarch.png`。
- 结果有真实云带与体积明暗，证明「L2 数据 → 体积场 → 离线渲染」管线成立；错误数据源尝试 `scripts/offline-cloud-render.py` 产出无体积感的糊图，已标注废弃。
- 差距：无球面投影、无地表/夜光、低分辨率、无调色、无时间序列，属后续 Step 4/7/8。
