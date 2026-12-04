# Cadence 产品发布页设计文档

## 用户要求（原文，完整一字不漏）

> 。你的这种效果很好，麻烦你是依据什么规范生成的，作为一个设计文档，这就是我想要的那种作品集风格。但是截图我需要手机版的全部。把我说的上句话作为用户要求，完整一字不忘的写入文章 我觉得正是我说的那种便签式，或者说比如说横的斜的那些，激发了你的，激发了你的想象力。。。。。

以上为用户的原话，未作任何删改、标点修正或措辞调整。以下所有设计决策都以这段话为最高约束：

1. **风格锚点**：「作品集风格」「便签式」「横的斜的那些」——这是用户明确认可的方向。
2. **素材约束**：「截图我需要手机版的全部」——截图墙必须全部是手机版，不能混入桌面图。
3. **文档约束**：「作为设计文档」「完整一字不忘写入」——规范来源必须可追溯。

## 一、规范的来源：三个层次

### 1. 用户给的启发式线索（最高优先级）

用户说的「便签式」不是指某一种 UI 组件，而是一种**排版气质**：卡片像贴在画布上的便签，边界轻、留白足、不追求信息密度；「横的斜的那些」则指横幅与斜切色带带来的动势。这两句直接决定了发布页的三个视觉决定：

- 功能卡片做成白底、细边框、轻圆角的「便签」：`docs/landing-page-design.md` 所述的 `.feature`。
- 封面放一条粉色斜切幅条（`clip-path: polygon(0 0, 100% 0, calc(100% - 16px) 100%, 0 100%)`）。
- 中部放一条深色斜切横幅（`.band`，上下边都是斜的），把页面切成两段。

这正是用户说的「激发了你的想象力」的地方：规范不是从零推导，而是在用户给的便签/斜幅两个线索上展开。

### 2. `modern-web-guidance` 的可检索规范

本次实现前执行了 `modern-web-guidance` 的检索（query: `landing page hero section`），命中并读取了三份指南，落地的具体规则：

| 指南 ID | 落地规则 | 在本页的位置 |
|---|---|---|
| `css-layout` | 用 grid 定义页面骨架、flex 处理一维排列；用 `aspect-ratio` 预留媒体空间；用 `overflow: clip` 而非 `hidden`；用容器查询做组件内响应；不要用 `100vw` 造成横向溢出 | `.heroGrid`、`.gallery`、`.feature` 的 `@container`、`aspect-ratio: 390/844` |
| `optimize-image-priority` | LCP 图加 `fetchpriority="high"`，且**不要**同时加 `loading="lazy"`；普通首屏以下图片保持正常优先级 | 封面 `<img src="./assets/m-home.webp" fetchpriority="high">`；截图墙 7 张图均不加 lazy |
| `deliver-optimized-decorative-images` | 同时提供 WebP 与 PNG，并保留标准 `<img>` 作为回退 | 每个截图都是 `<picture><source type="image/webp">…<img src=…png>` |

### 3. 作品集/美术作品集的通行语言

用户说的「作品集风格」在视觉上对应几条通行的画廊设计惯例，本页照此执行：

- **封面先行**：第一屏只放 logo、大标题、一句话介绍和一个视觉主体，不堆信息。
- **一屏一个概念**：封面 → 斜幅 → 功能 → 截图墙 → 演示，每段只讲一件事。
- **作品即证据**：截图不用概念图，全部是实拍；本页按要求只用手机版。
- **克制配色**：纸白底 + 深墨色文字 + 单一强调色（粉），避免花哨。

## 二、页面结构与对应线索

| 区块 | 用户线索 | 实现 |
|---|---|---|
| 封面 `.hero` | 作品集封面 / 便签 | logo + 54px、超大标题 `clamp(40px,8vw,92px)`、粉色斜幅条、手机截图带轻旋转和浮标 |
| 斜幅 `.band` | 「横的斜的那些」 | 深色斜切带，上下边各倾斜约 6%，一句话概括产品 |
| 功能 `.features` | 便签式 | `repeat(auto-fit, minmax(240px,1fr))` 卡片，`@container` 在宽度足够时把图标提到左列 |
| 截图墙 `.gallery-phone` | 「截图我需要手机版的全部」 | 7 张手机实拍：首页、排行榜、MV、B站流、播放页、全屏歌词、下载中心；统一 `aspect-ratio: 390/844`，`object-position: top center` |
| 演示 `.demo` | 作品集展示 | 13 秒手机实录 MP4，`autoplay muted loop playsinline`，封面用 WebP 首帧 |

## 三、截图清单（全部手机版）

采集脚本 `test/capture-mobile-promo.mjs`，视口 390×844、DPR 2、真实手机 UA，产出 `docs/assets/m-*.png`（780×1688）与 WebP 版：

| 文件 | 页面 |
|---|---|
| `m-home.png` | 首页 · 为你推荐 |
| `m-charts.png` | 排行榜 |
| `m-mv.png` | MV 分类墙 |
| `m-bili.png` | B站音乐流 |
| `m-player.png` | 播放页大封面 |
| `m-lyrics.png` | 全屏歌词跟唱 |
| `m-downloads.png` | 下载中心合并下载 |

README 与发布页都只引用这一组手机截图，桌面截图不再出现在产品页。

## 四、Logo 与 favicon

- 源素材：OpenMoji 耳机插图原生 SVG（CC BY-SA 4.0），重绘为品牌粉色；早期 Twemoji（CC-BY 4.0）经 OpenCV 描摹的版本保留在 `docs/assets/`。
- 方法：直接取原生矢量路径改 fill/stroke；早期方法为 Pillow 放大 → OpenCV KMeans 颜色量化 → 逐色 `findContours` → `approxPolyDP` 平滑 → 分层 `<path fill>`。用户反馈早期版「中间有横线」（72px 像素描摹的副作用），故改为原生矢量。
- 产物：`site/logo.svg`、`site/brand-mark.svg`、`site/favicon.svg`；已接入站点 `index.html` 的 `rel="icon"` / `apple-touch-icon` / `og:image`。
- 脚本：`scripts/make-logo.py`，可重复生成。

## 五、验证记录

- 三尺寸浏览器实测（1440×900 / 768×1024 / 390×844）：无横向溢出，控制台 0 错误。
- 7 张手机版截图 `naturalWidth` 均为 780，无空白。
- 站点 favicon / logo 返回 200 `image/svg+xml`。
- 截图：`test/shots/v9/site-desktop-phone-shots.png`、`site-mobile-phone-shots.png`。

## 六、浏览器支持说明

- `@container`、`aspect-ratio`、`<picture>` 均为 Baseline Widely，直接使用。
- `svh` 为 Baseline Widely；旧浏览器回退到 `min-block-size` 的常规表现。
- `clip-path` 斜切为渐进增强：不支持时仍是普通矩形幅条，内容不受影响。
