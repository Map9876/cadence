# 播放页歌词交互与常听入口设计（2026-12-03）

## 1. 设计意图：看词 / 练唱与「听」要分开

用户的真实场景不是「暂停看一眼歌词」，而是**跟着歌词练唱、背表演歌词**：这时人往往还在播放，或者需要反复暂停在同一句上。所以不能把「看歌词」和「暂停」绑成一个动作。

三种方案对比：

| 方案 | 做法 | 问题 |
|---|---|---|
| A. 点字幕区上弹全屏字幕 | 常规态点歌词区 → 全屏字幕 | 可用，但暂停态封面把歌词完全遮住，练唱时进不去 |
| B. 左上角「看歌词」= 暂停 | 点按钮暂停并显示歌词 | 语义绑死：想跟着唱的人被迫暂停；且会挤掉用户明确要求保留的暂停态大封面 |
| **C. 保留暂停封面 + 歌词条上弹（采用）** | 暂停态保留大封面+高斯模糊，封面下放独立歌词条；点歌词条上弹全屏字幕，字幕页自带播放/暂停，暂停不退出 | 无。「封面＝听，歌词条＝读」靠空间位置表达，设计意图不靠文字解释也看得懂 |

### 落地

- 暂停态：`apps/web/src/components/player/NowPlaying.svelte` 的 `.paused` 拆成 `.coverHit`（点封面继续播放，保留 `blur(48px) brightness(.62)` 背景与 pop 动画）和 `.lyricEntry`（看歌词 · 练唱）。
- 播放态：右上角「歌词 ↑」按钮同样可进入。
- 全屏字幕：`.lyricsOverlay` 整页上弹（`sheetUp` 360ms），内部 `<LyricsPanel full />`；自带上一首/播放暂停/下一首。**暂停时浮层不关闭**，可静音看词、停在某一句跟唱。
- 右上角锁按钮热区从 `4px padding + 16px 图标` 放大到 `min 40×40 + 20px 图标`（`.iconBtn.lockBtn`），全屏字幕页同样放大。
- 动画参数：`apps/web/src/components/player/LyricsPanel.svelte` 的 `.panel.full`：每行 `stackIn` 420ms（translateY 22px→0，stagger 16ms/行，最多 40 行），容器 `gapShrink` 460ms（行距 15px→2px），即「向上堆叠、字幕往上移、间距变小」。`prefers-reduced-motion` 下关闭。

## 2. 热歌榜只存 ID，不需要爬虫

`https://<前缀>-5180.cnb.run/charts/3778678` 的 `3778678` 是网易云官方「热歌榜」的**固定榜 ID**；每天变化的是榜内歌曲，不是 ID。实测：

```
GET /api/playlist/3778678 → { ok: true, name: "热歌榜", tracks: 200 首 }
```

所以持久化只需存一个数字 `3778678`，点一下由现有 `/api/playlist/:id` 拉当前榜单。年度/季度榜同理有各自的固定 ID，用户想要历史榜时切换 ID 即可；不需要服务端每日 cron 爬虫，也不该把每天重复的榜单全量存下来。

## 3. 常听入口：右侧竖排圆钮

用户痛点：听完一组榜单后，再去别的页面就找不回来了；想要「随处可摸到、能当后台歌单挂机」的入口。

- `apps/web/src/components/layout/QuickRail.svelte`：屏幕右侧边缘竖排两个圆形按钮。
  - 红色「榜单」钮：一点直接把今日热歌榜 3778678 按顺序放进队列播放（toast 确认）。
  - 「歌单」钮：展开最近听过的歌单（最多 8 个），点名字直接播放整单；底部可去「我的」看全部。
  - 桌面端位置右移到 `right: 380px`，避开 372px 正在播放栏；手机端 `right: 8px`。
- 与「歌单播放历史」不重复：历史是被动记录，这里是**主动、常驻、一点即播**的快捷方式；数据仍来自 `library.recentPlaylists`，同一份数据两种用途。
- 整单播放逻辑抽在 `apps/web/src/lib/playlist.ts` 的 `playPlaylist()`，个人页与快捷栏共用。

## 4. 个人页与设置入口

- `apps/web/src/pages/Library.svelte`：删除「账号与音源」入口块；首屏改为横滑的「听过的歌单」和「我收藏的歌单」，**点歌单名字即按顺序播放整单**；下方保留最近播放单曲与收藏单曲。
- 账号与音源绑定仍在 `/settings`（内容不动），入口移到右上角：
  - 手机/中屏：`AppShell.svelte` 顶部 header 右侧齿轮按钮；
  - 桌面 ≥1120px：`right: 388px` 的固定齿轮按钮，不遮挡正在播放栏。

## 5. B站分区流：卡片放大 + 双列瀑布流

- 首页 `.feedRail` 卡片宽 132px → 180px，`aspect-ratio: 16/9` 不变，所以宽高同时变大；下方加「进入双列瀑布流 · 慢慢刷 ›」。
- 新页 `/bili`（`apps/web/src/pages/BiliFeed.svelte`）：默认双列瀑布流（768px 起 3 列、1120px 起 4 列），下滑由 IntersectionObserver 自动翻页 `display_id`，点卡片把整页加入队列播放。侧栏与手机 tabbar 新增「B站流」入口。

## 6. 验收口径

- 暂停后封面与模糊背景仍在；点封面续播；点歌词条上弹全屏字幕；字幕页点暂停后浮层不消失、歌词仍可见；「↓ 收起」回播放页。
- 锁按钮可点区域 ≥40×40。
- 右侧红色钮一点播放热歌榜；歌单钮展开后点名字播放整单。
- 「我的」页无账号入口；右上角齿轮进设置页。
- `/bili` 双列、下滑加载、点卡片播放。
- 三尺寸 1440 / 768 / 390 无横向溢出、无竖排、无控制台错误。

### 实测结果（脚本 `test/verify-ui-v2.mjs`）

| 项 | 结果 |
|---|---|
| 暂停态 | 桌面/手机均保留大封面 + `blur(48px)` 背景 + 歌词入口条；锁按钮实测 40×40 |
| 全屏字幕 | 两尺寸均可上弹；字幕页点播放再点暂停后浮层不消失；「↓ 收起」正常返回 |
| 设置入口 | 桌面齿轮与手机 header 齿轮均进 `/settings` |
| 快捷栏 | 热歌榜一点播放（实测标题「海屿你」）；歌单展开 1 项，点名字播放整单 |
| B站流页 | 手机 2 列 / 桌面 4 列 / 平板 3 列，各 20 卡；点卡片可播放 |
| 三尺寸 | 1440×900 / 768×1024 / 390×844 均 `scrollWidth === clientWidth` |
| 控制台 | 0 错误（复跑确认；此前一次 `/api/play` 404 是 API 热重启时序，单独 curl 与复跑均成功） |

截图在 `test/shots/v2/`（`desktop|mobile-paused/lyrics`、`desktop-quick-hot`、`desktop|mobile-bili-feed`、`tablet-home`），机器可读结果在 `test/shots/v2/report.json`。

## 7. 第二轮修正（用户实测反馈）

| 反馈 | 处理 |
|---|---|
| 下拖字幕会带动背景网页 | `.lyricsOverlay` 和歌词 `.panel` 加 `overscroll-behavior: contain`，切断滚动链（Drawer 原本已锁 body，这层补的是浮层内部滚动） |
| 点「跟唱」后歌词从最顶开始，不是当前句 | `LyricsPanel.svelte` 首次定位改为 `behavior: 'instant'` 且忽略 `userScrolledAt`；后续换行才 smooth。两个歌词页（内嵌/全屏）都用「当前句垂直居中」，所以同一句在两种页面高度一致 |
| 暂停点歌词条时也要显示正在跟随的句 | 同上：浮层是新建组件，`instantOnce` 从 true 开始，歌词加载完立刻定位到 `activeIdx` |
| 右侧按钮太高 | `QuickRail.svelte` 垂直位置改 `bottom: 22%`（桌面 26%），水平 `right` 不变，落在单手拇指弧线内 |
| 长按要有说明 | 两按钮加 `pointerdown` 450ms 定时器，向左弹出「今日热榜」「常听歌单」深色小气泡，`pointerup/leave/cancel` 收起 |
| 榜单也要进常听 | `ChartDetail.svelte` 打开榜单即 `pushRecentPlaylist({ id, name: '榜 · ' + name, cover })`。上游未标注统计周期，**不编造「日榜/周榜」**，只用「榜 ·」区分歌单；ID 固定所以只存 ID |
| 观看历史想加站点 logo，怕花哨 | 采用纯色单字徽章：网 / Q / 酷 / B，统一 `var(--surface-2)` 圆底 + `var(--muted)` 文字，不引彩色 CDN logo。可辨识又不打破站内纯色体系 |
| 跟唱按钮位置 | `.lyricEntry` 从通栏收窄为 `min(72%, 330px)`，`align-self: flex-start; margin-left: 6%`，落在左半区偏中，拇指易触且不挡封面主体 |
| B站图片裂 | 新增 `GET /api/img?url=`：域名白名单 + 服务端带 `Referer: https://www.bilibili.com/` 取图 + 本地缓存 1 天；`biliCover()` 把首页分区流、双列页、For You、榜单的 B站封面统一改成同源代理地址，绕开浏览器旧 403 缓存 |

验收脚本：`test/verify-ui-v2.mjs`（截图 `test/shots/v2/`）。

### 第三轮实测（`test/verify-ui-v3.mjs`，截图 `test/shots/v3/`）

| 项 | 结果 |
|---|---|
| 歌词首帧 | 内嵌页与全屏页当前句都垂直居中，`centerDelta` 分别为 0px / -3px（同一高度）；全屏页 800ms 内完成定位，不会从顶部慢慢滑下来 |
| 滚动穿透 | 在字幕面板滚轮 700px，背景 `window.scrollY` 保持 0→0 |
| 跟唱入口 | 桌面在抽屉内左侧偏中（x≈493，宽 330），手机 x≈39、宽 255，仍在左半区 |
| 快捷栏 | 手机红钮 y≈562（844 高屏的 67%），桌面下移到 26%；长按 450ms 显示「今日热榜」气泡，抬起即收起 |
| 榜单常听 | 打开 `/charts/3778678` 后，常听列表出现「榜 · 热歌榜」 |
| 封面代理 | `/bili` 前 5 张封面全部走 `/api/img?url=...` 且 `naturalWidth > 0`；非白名单域名返回 403 |
| 站点徽章 | 最近播放列表出现纯色「网」徽章，未引入彩色 logo |
| 控制台 | 0 错误 |

首帧定位的关键坑：全屏字幕的 `gapShrink` / `stackIn` 动画会持续改变前面行的位置，早期算出的滚动目标在动画结束后就偏了约 120px；`locateNow()` 用视口矩形差计算，并在动画结束（520ms）后再钉一次才稳定。

## 8. 第四轮：仿 B站信息流与快捷栏细节

| 反馈 | 处理 |
|---|---|
| 长按右按钮时提示串到左按钮 | `QuickRail.svelte` 改成每个按钮独立 `{#if hint === 'hot'/'list'}`，`pointerdown` 先清空旧提示、按钮内 `stopPropagation`，点击时立即 `hideHint()` |
| 点按钮会触发浏览器原生「查看图片」 | `tokens.css` 给 `img` 加 `user-select:none; -webkit-touch-callout:none`，快捷栏整体加同样保护 + `touch-action: manipulation` + 阻止 `contextmenu` |
| 黑色提示气泡难看 | 改 Ant Design 浅色浮层：白底、`#f0f0f0` 描边、`0 6px 16px rgba(0,0,0,.08)` 柔和阴影、6px 圆角、小箭头 |
| 柱状图图标不直观 | 新增 `fire` 图标（双 path 火焰），热榜按钮改火焰；按钮底色用克制的 B站粉 `#fb7299` |
| 首页 B站卡片想直接看视频 | 新增 `POST /api/video/bili/:bvid`：拿 `fnval=0` 的 MP4 合并流 → 票据 → `/api/media/stream/:id`；`<video autoplay>` 打开即播（实测 2.1–2.6s 已推进）。B站 CDN 可能用非标准端口（如 `4483`）和 `mountaintoys.cn` 边缘域名，该端点用 B站专用 CDN 后缀白名单而非通用 80/443 校验；失败才回退官方 iframe |
| 布局要超级仿 B站 | `/bili` 页在手机/平板隐藏 Cadence 自带 header、tabbar 与快捷浮钮，页面自带仿站顶栏（直播/推荐/热门/动画/影视/新 + 搜索）、双列卡片（封面角标播放数/弹幕数/时长、标题两行、UP 标、粉色半透明看视频按钮）、仿站底栏（首页/关注/＋/会员购/我的）。粉色只用于小面积点缀，不铺满页面 |

验收脚本：`test/verify-ui-v4.mjs`（截图 `test/shots/v4/`）。三尺寸实测：提示归属正确且为白底、火焰图标存在、20 张仿站卡片、视频自动播放全宽、卡片正文仍可播音频、无横向溢出、控制台 0 错误。

图像转代码 / SVG 复刻路线的调研见 `docs/image-to-web-research.md`；SVG 骨架两轮迭代产物在 `docs/assets/bili-skeleton-v*.svg|png`。

## 9. 第五轮：音视频互斥、跳转、页面层级

| 反馈 | 处理 |
|---|---|
| 视频和音乐同时响 | `BiliFeed.svelte` 打开视频时记录 `player.playing`，在播则 `toggle()` 暂停；关闭视频后若之前在播则恢复。"只听音频"会清掉恢复标记，避免旧歌被重新唤起。实测 `before=false / during=true / after=false`（paused 状态） |
| 视频页要能跳 B站 | `BiliVideo.svelte` 底部加两个链接：`bilibili://video/<bvid>`（App scheme）与 `https://www.bilibili.com/video/<bvid>`（网页兜底） |
| 「看歌词·练唱」还是太靠右 | `margin-left: 6% → 0`、`width: min(72%,330px) → min(66%,300px)`，实测按钮左边缘与暂停封面区左边缘差 0px |
| 首页 B站页签点击后文字变两排 | `.biliTools` 及相关按钮加 `white-space: nowrap; flex-wrap: nowrap; flex: 0 0 auto`，按钮点击后高度仍 24.5px 单行 |
| 设置页像钉了张白纸 | `Settings.svelte` 重做独立页面壳：sticky 顶栏（返回 + 标题 + 副标题 + 底部分隔）、浅灰页面底 + 白卡片 + 1px 边框 + 阴影、绿色加密提示块、分组标题与分隔线、卡片头/脚分隔线、`pageIn` 右滑进入动画；该页隐藏 QuickRail |
| 火焰不直观 | 新图标 `hotTrend`：火焰 + 右侧三条递增长条（热度 + 榜单趋势），替代纯火焰 |
| 仿 B站还不够像 | 标题 13→14px、卡片圆角 6→4px、UP 行 11→12px、顶栏 44→46px/tab 15→16px、底栏 52→56px、弹幕专用图标，贴合用户截图 |

验收脚本：`test/verify-ui-v5.mjs`（截图 `test/shots/v5/`）。三尺寸中手机实测全部通过，控制台 0 错误；构建通过。

## 10. 第六轮：抽动根治、导航取舍与视频主题

| 反馈 | 处理与结论 |
|---|---|
| 简介下拉会抽动 | 根因：`ExpandableText.svelte` 的 `$effect` 把 `open` 一起追踪，抽屉打开时 body 被 `position:fixed`、宽度变化 → `recompute()` 重算 `truncatable` → 「展开」按钮反复出现/消失。拆成两个 effect：`text/lines` 才 recompute，`open` 只做 rAF 后的 `updateScrollable`；并把滚动判定绑定到抽屉自己的 `.sheetBody`。实测折叠区高度 96.3px → 96.3px → 96.3px，不再抖动 |
| 仿 B站的直播/会员购等假菜单没用 | **全部移除**。恢复 Cadence 自带顶栏与底栏，不再隐藏它们；页面只保留一个「关闭 ×」胶囊返回首页，以及真正有用的「推荐流 / 热门榜」两个分类。仿站只体现在卡片视觉（封面角标、UP 标、粉色看视频按钮），不伪造整套 App 导航 |
| 双列页没有分类 | `BiliFeed.svelte` 加 `tab: 'feed' \| 'rank'`：推荐流走 `region/feed/rcmd` 翻页，热门榜走 `ranking/v2` 一次性 100 条（无 `display_id`，不显示加载更多）。实测切换后 54 张卡、URL 不变 |
| 视频页别黑也别纯白 | `.videoLayer` / `.vfoot` 改 `#f3f3f3`（VSCode 浅色主题的灰白），顶栏文字与链接改深色，`webBtn` 用 `var(--line)` 描边 |
| 手机返回键应关视频而不是关页面 | 打开视频时 `history.pushState({cadenceVideo:true})`，`popstate` 只关闭视频层并恢复音乐；关闭按钮也走 `history.back()`，URL 始终停在 `/bili` |
| MP4 加载慢 / DASH 分块 | 用户明确不强求。结论：当前 MP4 合并流能播但首帧慢；B站原生 DASH 分块直链理论上可 `<video>` 直接吃、不经后端，但每个分片一次请求，部署到 EdgeOne 时 500 秒视频约 500 次 worker 请求，请求量与缓存收益需实测。已有 iframe 与 `bilibili://` scheme 兜底，不为「太像 B站」给源站加压；若以后要做，参考第三方 B站客户端的分块播放实现 |

验收脚本：`test/verify-ui-v6.mjs`（截图 `test/shots/v6/`）。实测：简介不抖、导航回归、双分类、视频浅灰、返回键只关视频、音视频互斥，控制台 0 错误；构建通过。

## 11. 设置页设计判断 + 歌词跟随 bug

### 设置页：走 Apple Settings，不走 Apple Music

用户问「Apple 那种顶部下拉高斯模糊 vs 纯文字顶栏，到底怎么设计更好」。判断：**设置页是工具页，不是内容浏览页**，沉浸式模糊头图会降低表单对比度；Apple Music 顶栏的清晰感来自固定位置、明确色阶和纯文字层级，不是模糊强度。所以采用 Apple Settings 的 inset grouped list 语言：

- 页面底 `#f2f2f7`，与主页面 `#fafaf8` 明确拉开；
- 卡片纯白、无阴影、只用 `rgba(60,60,67,.08)` 细边框；
- 卡片头/脚各一条 `1px rgba(60,60,67,.1)` 分隔线，行内不再叠第三条线；
- 顶部 sticky 头 `rgba(242,242,247,.82)` + `blur(20px) saturate(160%)`（克制版，不放大图、不高强度），滚动时内容从下方穿过；
- **只保留一层抬头**：设置页隐藏 AppShell 顶栏，页面自带「返回 / 标题 / 完成」纯文字行；
- 去掉页面外框和 inset 高光——之前「纸贴纸」感正是三种边界语言（外框 + 阴影 + 高光）叠加造成的。

### 歌词跟随 bug（用户实测：点开底部播放条后进度旧、歌词永远不跟随）

两个独立根因：

1. **程序化滚动被当成用户手动滑开**：`LyricsPanel` 的 `scrollTo()` 自身会触发 `scroll` 事件，`onUserScroll()` 把 `userScrolledAt` 刷成当前时间；下一次切句时「3 秒内不跟随」保护生效，而这次跟随又触发一次 scroll……形成死锁，表现为「一直不追随」。修复：`programmatic` 标志位区分程序化滚动与真实用户滚动，程序化滚动期间不更新时间戳。
2. **打开播放页时 state 落后于 audio**：底部播放条常驻时，`player.position` 偶发未跟上真实 `currentTime`。修复：`player.syncNow()` 在播放页打开时从 audio 元素重新取值，`NowPlaying` 的 effect 调用它。

实测（脚本 `test/verify-ui-v7.mjs`，截图 `test/shots/v7/`）：audio 5.1s → 播放页显示 `0:05`；手动把歌词滑到顶部后跳到 120s，下一次切句自动回到当前句并居中（偏差 37px）；设置页单顶栏；控制台 0 错误。

## 12. 视频页关闭手势：修背景滚动 + 单手可达设计

用户反馈「上下滑滑的是背景主页」并问通用返回设计。

### Bug 根因与修复

`position:fixed` 的覆盖层并不会自动吃掉 `touchmove` 的默认行为，移动端仍会把滚动链传给背景。修复：在 `BiliVideo.svelte` 给覆盖层挂非 passive 的 `touchmove`/`wheel` 监听并 `preventDefault()`；`video`/`iframe` 区域放过，保证播放器进度条仍可拖。同时把下拉拖拽的命中区从 16px 的拖柄扩大到「拖柄 + 标题栏 + 下方空白」，视频控件区不参与。拖拽的 pointer capture 要排除 `button/a`，否则会吃掉按钮的 click。

实测（手机 UA + CDP 触摸）：在视频下方空白处上下滑，`window.scrollY` 0→0，背景不动；下拉 >90px 关闭视频层。

### 通用返回设计判断

移动端全屏模态页不该只靠左上角返回——那是桌面惯例，单手时左上是最远点。通用做法是把关闭做成**多条路径**：

1. **系统返回键 / 侧滑**：Web 用 `history.pushState` 接管，按返回只关视频层（已实现）；
2. **顶部拖柄下滑**：Bottom Sheet 模式，iOS/Android 通用（已实现并修好）；
3. **拇指弧线内的大按钮**：视频下方空白区放 48px 高的「关闭视频 ↓」按钮，左右手都够得到；
4. **左上角按钮保留但热区 44×44**，照顾习惯左上返回的人。

这四条并存，不靠任何单一入口；「屏幕中下部放大按钮」并不非主流，它就是第 3 条——把操作放进拇指自然弧线。

验收脚本：`test/verify-ui-v9.mjs`（截图 `test/shots/v9/`）。
