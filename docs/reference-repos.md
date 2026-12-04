# 参考仓库索引（/workspace/music-refs）

全部 `git clone --depth 1`，**只作参考，不当依赖**（唯一例外是 `services/unm` 通过进程边界调用 `@unblockneteasemusic/server`）。共 **29 个**，每个都记录了源地址、角色、以及我们具体抄了哪个文件/思路。研究结论的展开版见 [`bilibili-recommend-research.md`](./bilibili-recommend-research.md)。

## A. B站曲库 / 推荐 / 随机 / 信息流（本轮重点，8 个）

| 仓库（源） | 角色 | 我们抄什么（具体位置） |
|---|---|---|
| **wood3n/biu** <br>`github.com/wood3n/biu` | Web 端 B站接口封装 | `src/service/web-interface-region-feed-rcmd.ts`：分区信息流 `region/feed/rcmd` 的封装，明确 `useWbi: true`；类型里保留 `rec_reason`（推荐理由）、`goto`、`trackid`，提醒我们信息流项不全是视频 |
| **lovegaoshi/azusa-player-mobile** <br>`github.com/lovegaoshi/azusa-player-mobile` | B站源行为契约（最实用） | `src/utils/mediafetch/biliRanking.ts` 原文 `// HACK: using a referrer actually gets blocked (err code 352)`；`biliRegionRecommend.ts` 原文 `// HACK: user-agent has be NONE? otherwise its 403 forbidden`，`display_id` 翻页 + 按 bvid 去重；`biliAudioSimilar.ts` / `bilichannelAudio.ts` 证明音频区 `song/similar`、`song/upper` 的 `bvid` 恒为空串、`cid` 为 0，**不能**直接当可播轨道 |
| **Moriafly/DsoMusic** <br>`github.com/Moriafly/DsoMusic` | 安卓端随机播放对照 | `service/PlayQueue.kt:39` 的 `random()` 就是 Kotlin `shuffle()` 整队列一次性打乱，`MODE_RANDOM` 三态切换；`foyou/` 是随机文案（诗歌/句子），**不是**推荐算法——别误抄 |
| **HanversionOvO/BiliMusic** <br>`github.com/HanversionOvO/BiliMusic` | Apple Music 式 B站发现页 | `src/pages/Discover.tsx`：Hero + 前 3 张 Featured 卡 + 其余进 TrackList，播放全部只取前 12 首，带 RefreshCw 手动刷新；`videoToTrack()` 把 bvid/播放数映射成统一 Track |
| **Jmiao11/bili-music** <br>`github.com/Jmiao11/bili-music` | For You 算法母本 | `src-tauri/src/home_feed/for_you.rs`：近 7 天历史 + 收藏 → 2 个 seed（优先未用过、不同 UP）→ 交错拉 related → 排除已听 → 同 UP 最多 2 首 → 上限 20；`ranking.rs`：`MIN_SECONDS=60/MAX_SECONDS=600`、`pid_v2==1003`、负标题词表、`archive/related` 与 `new/music` |
| **licpp/BiliMusic-Desktop** <br>`github.com/licpp/BiliMusic-Desktop` | 四态随机播放母本 | `src/domain/shuffle.ts`：`remaining/played/history/cursor` 四态 + 4 次 Fisher–Yates 打分（近期播放/同歌手软惩罚）+ snapshot/restore；`native/{ios,android,ohos}` 同一份策略编译到 Swift/Kotlin/ArkTS；`tests/shuffle.test.mjs` 给了边界用例 |
| **kenmingwang/azusa-player** <br>`github.com/kenmingwang/azusa-player` | 桌面端 WBI 对照 | `biliRanking.ts` 同一条 `HACK: using a referrer actually gets blocked (err code 352)` 注释，佐证移动端不是个例；WBI 签名实现只作对照，我们当前用无签名接口 |
| **guohuiyuan/go-music-dl** <br>`github.com/guohuiyuan/go-music-dl` | 多源下载/音质回落 | `core/audio_quality.go` 的 `standard/higher/exhigh/lossless/hires/dolby/...` 回落链；B站 `dash.flac → dolby → audio` 优先级与我们的 `playurl()` 选择顺序一致；下载记录/去重的文件命名思路 |

## B. 服务端分层 / 曲库 / 解锁（12 个）

| 仓库（源） | 角色 | 我们抄什么（具体位置） |
|---|---|---|
| **uerax/Animaku** — 原作者，<https://github.com/uerax/Animaku/>；本项目实际参考的是 EdgeOne 部署分支 `Map9876/Animaku-edgeone`（GitHub API 显示它 fork 自 `a1m67/Animaku`；原地址当前 404，按用户口径仍署原作者） | 全站架构母版（Hono 分层） | `apps/server/src/routes|lib|db/repositories` 的分层口径；ticket 字段设计（自己重写）；`cdn-cache-headers` 分级 TTL；无 DB 时无状态降级 |
| **NeteaseCloudMusicApiEnhanced/api-enhanced** | 网易云 API 全量 + unblock 分支 | `module/song_url_v1.js`（`level` 全集 + `unblock` 语义）；`module/song_url_match.js`（`matchID`）；`module/register_anonimous.js`（XOR+MD5+Base64 游客 cookie）；`util/request.js`（weapi/eapi/xeapi 分派）→ `providers/netease/*` |
| **UnblockNeteaseMusic/server**（enhanced, LGPL-3.0） | 解锁核心 | `src/provider/match.js` 返回 `{url,br,size,md5,source,duration}`；`src/consts.js` provider 表与顺序；`src/hook.js` 触发条件 `freeTrialInfo || br<MIN_BR`。**只走 `services/unm` 进程 + HTTP，不 import** |
| **pepe-home/Pterosaur** | 手机端 UI 主参考 + 流代理 | `apps/server/src/audioFetch.ts`（Range 透传、206、候选 failover）；`packages/core/src/sources/netease*.ts`（weapi/eapi 签名）；`sources/bilibili.ts`（WBI、`rankAudioUrls`、`streamHeaders`）；`cli/login.ts` 设备码扫码。三处必须修：简介无展开、卡顿、无底部播放条 |
| **SPlayer-Dev/ncm-api-rs** | 契约对照 | `src/api/song_url_v1.rs` 的 500 占位——提醒我们「解锁不是官方能力」 |
| **sansenjian/qq-music-api** | QQ 曲库/取流 | `src/services/apis/music/getMusicPlay.ts`：filename 拼接 M500/M800/F000/A000/C400、guid 伪造、`isUnauthenticated`；`src/util/cookieResolver.ts` |
| **L-1124/QQMusicApi** | QQ 签名算法 | `qqmusic_api/algorithms/sign.py` 的 `zzc_sign`（SHA1→固定索引→异或 SCRAMBLE_VALUES→base64）；`modules/song.py` EVkey 分支 |
| **bamboostrip/shiyin-music** | 酷狗签名/会话 | `rust/src/kugou/signer.rs`：`md5(salt+排序 k=v+body+salt)`、V5 key；`session.rs`：`mid=u128(md5(dfid))`、`uuid=md5(dfid+mid)`；`crypto.rs` KRC 解密 |
| **CharlesPikachu/musicdl**（PolyForm 非商用） | 转链池形态 | `modules/sources/qq.py` 的 l1..l4 分层（svip/vip/仅 mp3/无效）；B站 `bilibili.py` 的 `dash.flac→dolby→audio`。**只借 URL 形态，不复制代码与常量表** |
| **lovesummersky/Solara** | 自定义源/转链 | `js/features/custom-sources.js`（可切换 API）；`functions/proxy-source.ts` |
| **yancun189/cun-music** | 代理函数形态 | `functions/proxy-source.ts`：上游 URL 代理与请求头透传；注意其仓库已移除含真实 Cookie 的逆向产物 |
| **XuBuYuan17/ZTMusic** | B站曲库形态 | `src/lib/auth/vip.ts` VIP 规范化；`docs/playback-source-plugins.md` 的 resolver 插件思路 |

## C. 播放器 UI / 多端一致性（6 个）

| 仓库（源） | 角色 | 我们抄什么（具体位置） |
|---|---|---|
| **MCDFsteve/Enji** | 播放器交互 | 队列与歌词排版；桌面多端一致性 |
| **LingyunStudio/RustMusic** | 播放器/降级 | `src-tauri/src/netease.rs`：`level` 非会员自动回落；设置页歌词偏移控件的挤压防护 |
| **AritxOnly/MeloX-Overtone** | 多端播放器 | iOS / Apple Watch / Siri 的播放状态同步；UI 一致性 |
| **ColdP/AuraPlayer** | 主题与播放器 | follow-cover 主题与平滑颜色过渡；audio/library 状态组织 |
| **uerax/Animaku**（原作者，同 B 节） | 同 B 节 | 首页瀑布流与卡片节奏参考（圆角收敛到 8–10px 的对照） |
| **licpp/BiliMusic-Desktop** | 同 A 节 | Apple Music 式页面壳 + 四态随机的完整组合 |

## D. 歌词 / 加密格式（5 个）

| 仓库（源） | 角色 | 我们抄什么（具体位置） |
|---|---|---|
| **skxxxkx666/Kugo-Music-Converter** | KGM 本地解密 | `backend/internal/algo/kgg/{qmc2,ekey,database}.go`：QMC2 MAP/RC4、TEA-CBC ekey、KGMusicV3.db 页解密 → `apps/web/src/lib/local/kgm.worker.ts`，永不上传 |
| **tomakino/LyricProvider** | QRC/KRC 逐字 | `common/codec/qrckit/.../QrcCodec.kt`、`krckit/.../krcDecryptor.kt` |
| **J0R6IT0/navidrome-lyrics-plugin** | QRC 算法权威 | `src/providers/services/qqmusic/qrc.rs`（定制 3DES + 自定义 SBOX）、`kugou/krc.rs`（XOR 16 字节 + zlib） |
| **HRuiCcc/music-geshizhuanhuan** | 加密格式转换（网页版） | NCM/QMC/KGM/KWM 解密转码的浏览器实现思路（二期） |
| **jayfunc/BetterLyrics** | 歌词可视化 | 逐字/双语渲染与偏移控制的交互参考 |

## 明确的边界

- `musicdl` 为 **PolyForm Noncommercial**：只读思路，禁止复制代码/常量表。
- `server`（UNM）为 **LGPL-3.0**：只通过 `services/unm` 进程 + HTTP 调用；`apps/api` 内出现 `@unblockneteasemusic` 即为违规（CI 静态检查）。
- `Pterosaur`、`Solara`、`shiyin-music` 仓库无 LICENSE 文件：只作设计参考，不复制源码进入本项目。
- B站接口类项目（`azusa-player*`、`bili-music`、`BiliMusic*`）只抄**行为契约与算法口径**（HACK 注释、过滤阈值、状态机），不复制源码。
