# 架构型开源项目调研：Redis / Elasticsearch / Spring Boot / AI 参与开发

起因（用户原话要点）：「我一直不懂 Redis/HLL 这些——看美团、B站文章里的系统架构觉得更高级更牛，写普通前后端网站局限性大。搜一下 GitHub，包括 redis AND claude / Codex，看看别人开发的项目介绍，几十个。」

## 一、先解释你最关心的：Redis/HLL 到底是什么，为什么"高级"

**Redis** 不是"数据库"那么简单，它是内存数据结构服务器：字符串 / 哈希 / 列表 / 集合 / 有序集合 / 位图 / HyperLogLog / 布隆过滤器（通过模块）都能直接在服务端做原子操作。普通网站把状态放 JSON/SQLite，读写要走磁盘和序列化；Redis 把这些变成一次内存操作 + 原子语义，于是能天然支持：

- **分布式锁**（Redisson / SET NX PX）——多进程写同一资源不打架；
- **限流**（Lua 脚本 + 令牌桶）——注解一下就给 IP/用户/全局三级限流；
- **缓存模式**（Write Behind / Cache Aside）——点赞先改缓存再异步落库，削掉数据库峰值；
- **排行榜 / 热搜**（ZSET）——`ZINCRBY` 一次调用就是实时热度；
- **收发件箱**（推拉结合）——大 V 发动态不遍历全部粉丝，粉丝登录时拉收件箱合并。

**HLL（HyperLogLog）** 是 Redis 的一种概率数据结构：固定 12KB 就能估算上亿 UV，误差约 0.8%。5000 万 UV 用精确 `SET` 存要 1.2GB，HLL 只要 12KB。这正是大站"展示数可以近似、结算数必须精确"的物质基础——两套管道各取所需。

**Elasticsearch** 是倒排索引搜索引擎：MySQL `LIKE '%xxx%'` 全表扫，ES 用分词 + 倒排表毫秒级返回，还能高亮、聚合、拼音/中文分词。**Spring Boot/Cloud** 是把这套东西粘起来的工程框架：分模块、自动配置、服务发现、熔断、网关。

你看到的"高级感"来自**架构决策**：什么时候用缓存、什么时候发消息、什么时候近似、什么时候精确。不是语法更复杂，是系统边界更多。

## 二、A 组：动漫 / 弹幕 / 视频（Spring Boot + Redis + ES + MQ 全套）

| # | 项目 | 技术要点 |
|---|---|---|
| 1 | [ggggborn/SpringCloud-acimage](https://github.com/ggggborn/SpringCloud-acimage) | 动漫论坛；Redis+Lua 限流（注解式 IP/用户/总量三级）、浏览量定时持久化、ES 高亮搜索、Dhash 以图识图 |
| 2 | [itgeqian/gqvideo](https://github.com/itgeqian/gqvideo) | 微服务拆分最完整：gateway/web/admin/resource/interact 五模块；Nacos+Seata+RocketMQ+MinIO+ES；分片上传/HLS/弹幕 |
| 3 | [junske51/StreamHub](https://github.com/junske51/StreamHub) | 仿 B站六大微服务；Redis 布隆过滤器 + 分布式锁；ES 高亮补全；双 JWT 无感刷新；XXL-JOB 同步 MySQL↔ES |
| 4 | [xiaye0303/miniBili](https://github.com/xiaye0303/miniBili) | Redis 实时热搜词；ES+IK 分词智能推荐；RocketMQ 异步合并/转码/TS 切片；有微服务版 |
| 5 | [xunlu129/teriteri-backend](https://github.com/xunlu129/teriteri-backend) | 手搓仿 B站毕设（7 个月）；Netty 长连接弹幕；MySQL+Redis+ES 7.17；附 ES 笔记 |
| 6 | [davidwushi1145/Ailiaili](https://github.com/davidwushi1145/Ailiaili) | 四角色（用户/创作者/广告主/管理员）；RSA+MD5+AES JWT；Redis 缓存流；RocketMQ 异步；ES+Kibana 报表；Mahout 推荐 |
| 7 | [blackirlsama/EchoFrame](https://github.com/blackirlsama/EchoFrame) | 视频社区 + Agent 观测；**Canal 订阅 binlog 更新播放缓存**；弹幕四阶段：房间广播→MQ→DB→Canal 缓存 |
| 8 | [aigcbilibili/aigcbilibili](https://github.com/aigcbilibili/aigcbilibili) | 仿 B站微服务 + 讯飞星火大模型；xxl-job+Redis+RocketMQ+ES+布隆过滤器做数据同步；Zipkin 链路追踪 |
| 9 | [1871847400/mikufans](https://github.com/1871847400/mikufans) | 两年半大学项目；ES 7.17 IK+拼音双分词；ReactNative 手机端；GitHub OAuth；Docker 脚本齐全 |
| 10 | [Ocean-Tang/my-danmaku-video](https://github.com/Ocean-Tang/my-danmaku-video) | WebSocket+RabbitMQ 优化弹幕；ES 随机排序/高亮；两种协同过滤推荐；AOP 限流 |
| 11 | [zdzhai/giligili-new](https://github.com/zdzhai/giligili-new) | ES 分类聚合高亮；线程池同步 DB→ES；RocketMQ 弹幕削峰；Mahout 推荐；双令牌刷新 |
| 12 | [zhonghangAlex/AlexzhliBilibili](https://github.com/zhonghangAlex/AlexzhliBilibili) | 强调高可用；RocketMQ 4.9；大规模弹幕实时加载；观看记录同步 |
| 13 | [binhanchen25-arch/bilivideo](https://github.com/binhanchen25-arch/bilivideo) | 经典 MVC 三层；HLS 分片；WebSocket 弹幕；MD5 校验分片上传 |
| 14 | QualiTorque / imooc-bilibili（文档页） | **唯一带压测数据的**：动态发布 V1 同步 7.3s → V2 MQ 异步（用户 40ms）→ V3 推拉结合（~1ms，10 万粉丝临界点）。Redis 收发件箱教学范本 |
| 15 | [PuZhiweizuishuai/TikTube](https://github.com/PuZhiweizuishuai/TikTube) | Spring Boot 4 + Java 25；Redis 可选开关；TOTP 2FA；S3 兼容多存储；技术栈最前沿 |

## 三、B 组：Claude Code / Codex 参与开发的项目

诚实说明：公网检索中「AI 参与开发」标签集中在 AI 编程工具链本身（claude-code-java、codex-plugin-cc 等），**真正同时满足「Claude Code 开发 + Redis/ES/Spring Boot + 影视音乐站」的没有找到**。找到的影视/音乐类 AI 编写项目是：

| # | 项目 | 说明 |
|---|---|---|
| 16 | [zkeq/Self-Cinema](https://github.com/zkeq/Self-Cinema) | 作者自述 2 天半由 Claude Code 写出；Next.js + Shadcn/ui + 对象存储；无 Redis/ES/Spring |
| 17 | [zkeq/Self-Music](https://github.com/zkeq/Self-Music) | 9 天由 Claude Code 完成；批量从网易云抓元数据导入；Next.js；无后端中间件 |
| 18 | EchoFrame（见 #7） | AI 辅助 + 内置 Agent 运行追踪（权限/轮次/预算/记忆版本/Trace），唯一 Java 中间件栈 + Agent 结合体 |

同作者把与 Claude Code 的**完整对话记录**（User/Assistant/Tool Use/Results）做成检索站，比看成品代码更能学到「如何向 AI 提需求」。

## 四、C 组：动漫番剧服务端（Spring + Redis）

| # | 项目 | 说明 |
|---|---|---|
| 19 | [nnyrr/stella-rium-anime-backend](https://github.com/nnyrr/stella-rium-anime-backend) | Java 25 / Spring Boot 4；9000+ 番剧 / 200 万评论 / 3 万用户；Redis 热点+Session+排行榜；TensorFlow 推荐；WebSocket 一起看 |
| 20 | [antigenMHC/ErCiYuan](https://github.com/antigenMHC/ErCiYuan) | Spring Cloud Alibaba（Nacos+Sentinel）；Redis 首页缓存/Token 刷新；DPlayer-node 独立弹幕服务 |
| 21 | [openAnimeFlow/AnimeFlow_Service](https://github.com/openAnimeFlow/AnimeFlow_Service) | **请求签名**（与我们刚做的 HMAC 思路同源）；Bangumi 数据代理；Redisson 分布式锁同步离线包；Flutter 全平台客户端 |
| 22 | [Tejash38729/Aniflix](https://github.com/Tejash38729/Aniflix) | Spring Boot + Redis + SvelteKit；无广告动漫流；GPL-3.0；Traefik/Cloudflare 部署 |
| 23 | [open-ani/animeko](https://github.com/open-ani/animeko) + ani-api-server | Kotlin Multiplatform + Compose；自建弹幕服务 + 弹弹play 合并；Bangumi 缓存 |

## 五、D 组：音乐站（Redis / ES / Spring Boot）

| # | 项目 | 说明 |
|---|---|---|
| 24 | [flying-pig-z/CloudMusic](https://github.com/flying-pig-z/CloudMusic) | **Redis 用法最细**：网关白名单单账号单设备；ThreadLocal 上下文；点赞 Write Behind + 计数器区分"过期/不存在"；Redisson 解决竞态；XXL-JOB 排行榜 |
| 25 | 青听云音乐 | 四微服务；ES 搜索 + RabbitMQ 做 MySQL↔ES 异步双写（教科书式） |
| 26 | [lynnchencode/fanren_music](https://github.com/lynnchencode/fanren_music) | Spring Boot 3 双服务 + UniApp；ES IK+拼音插件，中文/全拼/首字母搜索；Docker Compose 一键拉全套 |
| 27 | [Cheung0-bit/TuneSurge](https://github.com/Cheung0-bit/TuneSurge) | MV 社区；自研 message-sdk + 本地消息表做分布式事务；发布→异步转码→缓存+ES+静态化三段式 |
| 28 | [Pavio6/JM_music](https://github.com/Pavio6/JM_music) | 功能极全：MV/歌词队列/私信/每日听歌时长；定时任务归档播放量；Redis 登录态+排行榜 |
| 29 | [whilsheep/vibe-music-server](https://github.com/whilsheep/vibe-music-server) | Spring Boot 3 + Redis 热点缓存 + MinIO；后端 API 干净 |
| 30 | [itgeqian/GQ-Music](https://github.com/itgeqian/GQ-Music) | 与 gqvideo 同作者；听歌时段分布、近 7 日 SVG 折线；30+ 优化记录 |
| 31 | [fanchaoo/netease-cloud-music-community](https://github.com/fanchaoo/netease-cloud-music-community) | 云村小程序社区；SpringBoot+MySQL+Redis 标准组合 |
| 32 | [Yin-Hongwei/music-website](https://github.com/Yin-Hongwei/music-website) | 被引用最多的音乐站模板；Redis+MinIO；无 ES/MQ；部署文档最全 |

## 六、按学习目标推荐阅读顺序

1. **理解"为什么要用 Redis"**：喵听 CloudMusic（Write Behind + 计数器 + 分布式锁）→ 次元印象（Lua 限流注解）。
2. **理解双管道/近似 vs 精确**：QualiTorque 推拉结合压测 → 本项目的 `usage` / `usage_strict` 双表（M29）。
3. **理解异步削峰**：miniBili（RocketMQ 转码）→ 青听云音乐（MQ 同步 ES）→ giligili（MQ 弹幕削峰）。
4. **理解微服务边界**：gqvideo → StreamHub → labilibili。
5. **理解请求签名/防伪造**：AnimeFlow_Service（Bangumi 请求签名）→ 本项目的 HMAC 小站版 WBI（M29）。
6. **理解 AI 参与开发的工程化**：Self-Cinema / Self-Music 的 Claude Code 对话检索站。

## 七、局限说明

- 未调 GitHub API 实时核对 star / 最近提交；清单按公开 README 摘要整理，规模判断仅定性。
- 部分仓库经镜像站转述，链接建议二次确认。
- 除 #16/#17/#18 外，没有确凿证据标注 AI 参与开发。

## 八、补充：最近几个月（2026-06 之后）＋ commit 有 agent 署名

用户反馈第一版「搜的这些比较老，好几年前的，commiter 都没有那些 agent」。这节用 GitHub API 按 `created:>2026-06-01` 和 commit search（`"Co-Authored-By: Claude" committer-date:>2026-06-01`）重搜。

### A. 近期（2026-08 ~ 12）动漫/视频/音乐 + Redis/ES/Spring，API 核过创建时间

| 项目 | 创建 | 最近 push | 栈 | 简介 |
|---|---|---|---|---|
| [sanye66/sanye-anime](https://github.com/sanye66/sanye-anime) | 2026-08-11 | 2026-10-26 | Java / Vue3 / Spring Cloud | PC Web 动漫发现 + AI 助手；**commit 有 Claude 署名**（`chore(github): 补齐仓库协作入口与专项门禁触发`） |
| [zhizhi0212/CheeseTV](https://github.com/zhizhi0212/CheeseTV) | 2026-11-20 | 2026-12-01 | Java / Spring Boot | 分片上传 + JWT + 评论，视频平台后端 |
| [iraelie251006/streammesh](https://github.com/iraelie251006/streammesh) | 2026-11-01 | 2026-12-01 | Java / Spring Boot | 事件驱动视频流：Kafka + Redis + PostgreSQL |
| [foorgange/VidFlow](https://github.com/foorgange/VidFlow) | 2026-08-21 | 2026-12-03 | Java | 长视频内容理解 + AI 解析总结与问答 |
| [SyedBurhanShahBukhari/animes-watch-ai-recommendations](https://github.com/SyedBurhanShahBukhari/animes-watch-ai-recommendations) | 2026-12-03 | 2026-12-03 | Gemini + Redis + PostgreSQL | AI 动漫推荐 + 语义检索（仓库当前空，仅 README） |
| [MickSlash/filasette](https://github.com/MickSlash/filasette) | 2026-11-30 | 2026-11-30 | Rust API + Remix + Expo | 影视动漫目录；**3 条 commit 有 Claude 署名**（Gitleaks/CI 相关） |
| [whispelyn-byte/LilacAnime-server](https://github.com/whispelyn-byte/LilacAnime-server) | 2026-10-10 | 2026-10-10 | JS / Vercel + Upstash Redis | 动漫观看记录跨设备同步 |
| [aniruthramidi/soundsphere](https://github.com/aniruthramidi/soundsphere) | 2026-09-27 | 2026-10-28 | JS | 社交音乐流 + 个性化推荐 |

### B. commit 明确带 `Co-Authored-By: Claude` 且近期活跃（不限动漫，架构可借鉴）

来自 GitHub **commit search**（不是 repo search——repo 搜索不索引 commit message）：

| 项目 | 日期 | commit 标题 | 可借鉴点 |
|---|---|---|---|
| [gitpancake/flashcastr](https://github.com/gitpancake/flashcastr) | 2026-12-03 | Harden live API routes: rate limit, redis error handling | 直播 API 限流 + Redis 错误处理 |
| [redis/docs](https://github.com/redis/docs) | 2026-11-30 | Iris: set up the CLI for Redis Cloud | 官方 Redis 文档由 Claude 参与 |
| [AlyMohamedd/reviewloop](https://github.com/AlyMohamedd/reviewloop) | 2026-12-01 | H-01: loopback-only ports and a required Redis… | Redis 安全基线与回环端口 |
| [jayson-odoo/foundryx-shared-service](https://github.com/jayson-odoo/foundryx-shared-service) | 2026-11-04 | sync Redis clients use bounded timeouts | Redis 超时治理 |
| [txloc1909/loxpp](https://github.com/txloc1909/loxpp) | 2026-11-10 | add the sorted-sets stages to the Redis… | ZSET 实战 |
| [sidchi/tax-engine](https://github.com/sidchi/tax-engine) | 2026-11-25 | Scaffold: Kotlin 2.1 + Spring Boot 3.5 | 现代 Spring 脚手架 |
| [jeka-dev/demo-springboot-simple](https://github.com/jeka-dev/demo-springboot-simple) | 2026-11-27 | Java 25 and Spring Boot 4 | 最新栈 |

**诚实结论**：最近 6 个月、明确带 agent 署名、同时又是「动漫/视频/音乐站 + Redis/ES/Spring Boot」的项目，只找到 `sanye66/sanye-anime` 和 `MickSlash/filasette`（后者是 Rust/Remix 不是 Java 中间件栈）。这个交集本来就小——多数 agent 署名集中在工具链/基础设施仓库，业务站用 agent 的不一定署名。第一版的老项目仍然是学习 Redis/ES/Spring 架构的主力素材；这一节的近期项目用来看「现在的人怎么组织这些技术」。

### C. 对你「认知边界」那段的回应（写进文档备查）

用户观点：只会 Python/Flask/Vue 这些关键词时，写出来的站再迭代也像个人项目、要缝缝补补；知道 Redis/ES/Spring Boot/HLL 这些关键词后，开发可能性才打开；AI 时代只要知道关键词就能让 agent 复刻架构，从零让 AI 用 Flask 写站效率太低。

这解释了为什么这份文档的用途不是「抄代码」而是**积累关键词与架构映射**：看到「热搜」想到 ZSET、看到「海量 UV 计数」想到 HLL、看到「发布动态给 10 万粉丝」想到推拉结合收发件箱、看到「MySQL 与 ES 双写」想到 MQ 异步、看到「播放量防刷」想到会话 + 签名 + 双管道。下一轮给 agent 的需求里出现这些词，它才能直接落到对应中间件，而不是拿 Flask+JSON 硬撑。

## 九、放开类型：各行业的近期架构项目（2026-06 之后）

用户补充：「不一定需要动漫音乐站，各种网站都可以」。以下按 GitHub API `created:>2026-06-01` 搜索，API 核过创建时间 / 语言 / 简介，覆盖票务、面试刷题、IM、电商、ERP、打车、系统设计与 Claude Code 全流程。

### A. Java 微服务 + Redis / Kafka / ES

| 项目 | 创建 | 类型 | 架构要点 |
|---|---|---|---|
| [NiranjanPT/seatlock](https://github.com/NiranjanPT/seatlock) | 2026-12-03 | 分布式电影票务 | Spring Boot 微服务 + React + Kafka + Redis + Jenkins；票位锁/超卖是经典 Redis 场景 |
| [superljx/mianshiya](https://github.com/superljx/mianshiya) | 2026-11-16 | 面试刷题 | Next.js SSR + Spring Boot + Redis + MySQL + **Elasticsearch**——中文技术站搜索的标准组合 |
| [sjh9714/realtime-chat](https://github.com/sjh9714/realtime-chat) | 2026-08-08 | 实时聊天 | Kafka + **Redis Pub/Sub** 多服务器聊天；对比我们用的 WebSocket 单进程 |
| [wwwaaaLu/xunqiao-im](https://github.com/wwwaaaLu/xunqiao-im) | 2026-12-02 | 分布式 IM | Spring Cloud + Netty + WebSocket + Kafka + Redis + MySQL；协议层与长连接最完整 |
| [Chuongpham2004/Ride-Hailing-Logistics](https://github.com/Chuongpham2004/Ride-Hailing-Logistics) | 2026-10-05 | 打车/即时配送 | Spring Boot 微服务 + PostgreSQL + Redis + Kafka；地理位置与调度 |
| [nileshgithub74/HelpDesk](https://github.com/nileshgithub74/HelpDesk) | 2026-11-17 | 企业 IT 服务台 | Spring Boot + Redis + **Elasticsearch** + AI；搜索与工单 |
| [juyoon0423/insight-stock](https://github.com/juyoon0423/insight-stock) | 2026-07-21 | 股票公告问答 | 混合检索 **BM25 + 向量 + RRF** + RAG；ES 的高级用法 |
| [Lakxhay95/talvix](https://github.com/Lakxhay95/talvix) | 2026-11-24 | 职业社交 | Java 可扩展社交平台 |

### B. TypeScript 全栈 + Redis / BullMQ / Prisma

| 项目 | 创建 | 类型 | 架构要点 |
|---|---|---|---|
| [iMENGiCHAO/ox-shopping](https://github.com/iMENGiCHAO/ox-shopping) | 2026-10-10 | 电商独立站 | Next.js 16 + React 19 + Prisma + PostgreSQL；**8 道 CI 门禁**，工程化范本 |
| [Unified-Control-Systems/Unified-CS](https://github.com/Unified-Control-Systems/Unified-CS) | 2026-09-30 | 多租户 ERP | **模块化单体（modular monolith）** + Next.js；不是微服务也能撑住复杂业务 |
| [mahabubone/forgeerp](https://github.com/mahabubone/forgeerp) | 2026-12-01 | 制造业 ERP | Redis + **BullMQ** 后台任务；队列与定时任务 |
| [cordiaz/open-antree](https://github.com/cordiaz/open-antree) | 2026-08-04 | 排队叫号 SaaS | 多租户 + Next.js；队列业务模型 |
| [AlbertoGRB/encurtai](https://github.com/AlbertoGRB/encurtai) | 2026-11-20 | 短链接 | Next.js + PostgreSQL + Redis 缓存；点击统计面板（跟我们的统计主题呼应） |
| [Omar08263/safqa](https://github.com/Omar08263/safqa) | 2026-11-18 | 电商价格追踪 | Redis + BullMQ 定时抓取；价格历史 |
| [elishabhatti/system-design](https://github.com/elishabhatti/system-design) | 2026-08-10 | 系统设计练习 | 可扩展视频流：FFmpeg HLS 异步转码（跟我们 B站视频那套对照） |

### C. 明确 AI 参与 + 架构学习

| 项目 | 创建 | 说明 |
|---|---|---|
| [satkuru/order-management-system](https://github.com/satkuru/order-management-system) | 2026-12-03 | 简介直写「developed with Claude code」的全栈订单系统 |
| [hussainahmad17/System-Design](https://github.com/hussainahmad17/System-Design) | 2026-10-26 | 真实电商 Scale Cart 上实践系统设计：Nginx 反向代理、Redis、队列 |
| [RameshBaddi/agnetic-fullstack-boilerplate](https://github.com/RameshBaddi/agnetic-fullstack-boilerplate) | 2026-11-29 | Next.js + AI agent 全栈 monorepo 脚手架 |
| [EitanPano/fullstack-dev-harness](https://github.com/EitanPano/fullstack-dev-harness) | 2026-10-20 | 用 AI agent 构建 Web App 的 GitHub 模板 |
| [orbyn-dev/orbyn-fullstack-skills](https://github.com/orbyn-dev/orbyn-fullstack-skills) | 2026-10-22 | 可移植到 Codex / Claude Code 的工程 skills 集 |

### 行业分布的意义

放开类型后能看出：你之前觉得「高级」的 Redis/ES/Kafka/Spring Boot 并不是动漫站专属，而是**任何有规模问题的网站都会收敛到同一批工具**：

- 票务 → Redis 锁防超卖，Kafka 削峰；
- 电商 → Redis 缓存 + BullMQ 后台任务 + ES 搜索；
- IM → Redis Pub/Sub + Kafka 跨服务器，Netty/WebSocket 长连接；
- 打车 → Redis 地理位置 + Kafka 事件流；
- 面试/股票 → ES 全文/混合检索 + RAG；
- 多租户 SaaS → 模块化单体或微服务 + 租户隔离。

所以学架构的正确顺序不是「找同类项目抄」，而是先看你的痛点属于哪一类（并发？检索？异步？多租户？长连接？），再找用了对应中间件的项目读它怎么落地的。
