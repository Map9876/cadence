# Cadence — 多音源音乐站

产品发布页：`site/index.html`（纯静态，可直接双击打开或用任意静态服务器托管；GitHub Pages 需在仓库 Settings → Pages 选择 GitHub Actions 作为 Source 后生效）。设计依据与用户要求原文见 [`docs/landing-page-design.md`](docs/landing-page-design.md)。

手机优先的 Web 音乐播放器：网易云 / QQ / 酷狗 / B站多源搜歌与取流、解锁链、歌词练唱、下载合并、MV 分类墙。后端 Hono，前端 Svelte 5，pnpm monorepo。

## 预览（全部为手机版实拍）

| 首页 | 排行榜 | MV 分类墙 |
|---|---|---|
| ![首页](docs/assets/m-home.png) | ![榜单](docs/assets/m-charts.png) | ![MV](docs/assets/m-mv.png) |

| B站音乐流 | 播放页 | 全屏歌词 |
|---|---|---|
| ![B站流](docs/assets/m-bili.png) | ![播放页](docs/assets/m-player.png) | ![歌词](docs/assets/m-lyrics.png) |

[下载中心](docs/assets/m-downloads.png)

**演示**（手机端 13 秒实录）：

<video src="docs/assets/demo.mp4" controls poster="docs/assets/m-home.png" width="390"></video>

[下载 MP4 演示](docs/assets/demo.mp4)

Logo 基于开放素材 [OpenMoji](https://openmoji.org/)（CC BY-SA 4.0）的矢量路径，重绘为品牌配色；早期 Twemoji（CC-BY 4.0）像素描摹版见 `docs/assets/` 与 `scripts/make-logo.py`。

## 本项目抄袭或使用了以下项目

本项目在实现过程中参考、对照或借鉴了下列开源项目与模型。逐项说明见 [`docs/reference-repos.md`](./docs/reference-repos.md)；此处按用户要求完整列出。

### A. B站曲库 / 推荐 / 随机 / 信息流

| 项目 | 用途 |
|---|---|
| wood3n/biu | 分区信息流 `region/feed/rcmd` 封装与 WBI 用法 |
| lovegaoshi/azusa-player-mobile | B站接口行为契约（referrer 352、UA 403、display_id 翻页、音频区不可播） |
| Moriafly/DsoMusic | 安卓端随机播放对照（整队列 shuffle） |
| HanversionOvO/BiliMusic | Apple Music 式 B站发现页与视频到 Track 映射 |
| Jmiao11/bili-music | For You 推荐算法母本（seed、related、同 UP 限流） |
| licpp/BiliMusic-Desktop | 四态随机状态机（remaining/played/history/cursor） |
| kenmingwang/azusa-player | 桌面端 WBI 与 referrer 对照 |
| guohuiyuan/go-music-dl | 多源下载音质回落链与去重命名 |

### B. 服务端分层 / 曲库 / 解锁

| 项目 | 用途 |
|---|---|
| **uerax/Animaku**（原作者，<https://github.com/uerax/Animaku/>；我们参考的是 EdgeOne 分支 `Map9876/Animaku-edgeone`，其上游 forks 自 `a1m67/Animaku`） | Hono 分层架构母版、票据字段、CDN 缓存分级 |
| NeteaseCloudMusicApiEnhanced/api-enhanced | 网易云 weapi/eapi 签名与游客 cookie |
| UnblockNeteaseMusic/server（LGPL-3.0） | 解锁核心，仅通过独立进程 + HTTP 调用，不 import |
| pepe-home/Pterosaur | 手机 UI 主参考与 Range 流代理 |
| SPlayer-Dev/ncm-api-rs | 解锁非官方能力的契约对照 |
| sansenjian/qq-music-api | QQ 曲库与取流、文件名拼接、cookie 解析 |
| L-1124/QQMusicApi | QQ zzc_sign 签名算法 |
| bamboostrip/shiyin-music | 酷狗签名、会话与 KRC 解密 |
| CharlesPikachu/musicdl（PolyForm 非商用） | 转链池分层形态，仅借 URL 形态不复制代码 |
| lovesummersky/Solara | 自定义源切换与代理函数形态 |
| yancun189/cun-music | 代理与请求头透传函数形态 |
| XuBuYuan17/ZTMusic | B站曲库形态与 resolver 插件思路 |

### C. 播放器 UI / 多端一致性

| 项目 | 用途 |
|---|---|
| MCDFsteve/Enji | 队列与歌词排版、多端一致性 |
| LingyunStudio/RustMusic | 非会员音质回落与设置页挤压防护 |
| AritxOnly/MeloX-Overtone | 多端播放状态同步 |
| ColdP/AuraPlayer | follow-cover 主题与颜色过渡 |

### D. 歌词 / 加密格式

| 项目 | 用途 |
|---|---|
| skxxxkx666/Kugo-Music-Converter | QMC2/TEA-CBC/KGMusicV3 解密，本地 worker 永不上传 |
| tomakino/LyricProvider | QRC/KRC 逐字歌词编解码 |
| J0R6IT0/navidrome-lyrics-plugin | QRC 3DES+SBOX 与 KRC XOR+zlib 权威实现 |
| HRuiCcc/music-geshizhuanhuan | NCM/QMC/KGM/KWM 浏览器解密转码思路 |
| jayfunc/BetterLyrics | 逐字/双语歌词与偏移控制交互 |

### E. 截图转网页 / 视觉复刻调研

| 项目 | 用途 |
|---|---|
| abi/screenshot-to-code | 渲染回比闭环与素材裁切的 Agent 范式 |
| leigest519/ScreenCoder | Grounding → Planning → Code 中间表示 |
| zai-org/UI2Code_N | 视觉优化与相对比较（RVPO） |
| Design2Code（NAACL 2025） | 布局/文本/颜色量化评测口径 |
| baidu/Unlimited-SVG | 图片转可编辑 SVG 的中间表示思路 |

详见 [`docs/image-to-web-research.md`](./docs/image-to-web-research.md) 与 [`docs/bilibili-recommend-research.md`](./docs/bilibili-recommend-research.md)。

### 许可边界

- `UnblockNeteaseMusic/server` 为 LGPL-3.0：只走独立进程 + HTTP，不 import。
- `musicdl` 为 PolyForm Noncommercial：只借 URL 形态，不复制代码与常量表。
- 无 LICENSE 的参考仓库（Pterosaur / Solara / shiyin-music 等）只作设计参考，不复制源码。
- B站接口类项目只抄行为契约与算法口径，不复制源码。

## 运行

```bash
pnpm install
pnpm --filter @cadence/api dev    # API :8788
pnpm --filter @cadence/web dev    # Web :5180
```

## 安全

凭证与运行时数据不入库：`.env`、`.secret`、`tokens.json`、`unlock-events.jsonl`、验收截图均由 `.gitignore` 排除。凭证只放本机或私密仓。
