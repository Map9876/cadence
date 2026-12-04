# Cadence 架构速览

## 两级音源

- **曲库源**（`apps/api/src/providers/*`）：网易云、B站（首期）→ QQ、酷狗（二期）。提供搜索/榜单/艺人/专辑/歌单/歌词/元数据。
- **解锁源**（`apps/api/src/unlock/*`）：酷狗、波点、咪咕（UNM 默认）→ QQ/酷我/转链池（可选）。只回答「音频字节从哪来」。

两者不混：解锁源挂掉只影响播放行状态，不影响曲库页面。

## 主链路

```
浏览器 ──POST /api/play/:trackId──▶ UnlockResolver（串行责任链，预算 9s）
                                     ├─ official  网易官方档位（level + cookie）
                                     ├─ unm       UNM sidecar 127.0.0.1:9101 /match
                                     ├─ unm-alt   换 sources 预设
                                     └─ relay     第三方转链池（默认关，不实例化）
                                          ↓ candidate{url, backupUrls, headers, actualBr}
                                   probeCandidate()  ← Range 0-64KB + 魔数 + 时长反推，挡 30s 试听
                                          ↓
                                   mintTicket() → 132bit 随机票据（SQLite 行，可撤销、可计数）
浏览器 ◀── {ticket, streamUrl} ───────┘
浏览器 ──GET /api/media/stream/:ticket──▶ 媒体网关（透传 Range/Referer，8192 chunk 流式）
```

## 不变量

1. 上游真实 URL **永不出服务端**；前端只见 ticket。
2. 任何 `br`/`level` 声明都不信，只信探针实测。
3. 未写出首字节前才允许 failover / 302；写出后断流由前端重新取票。
4. `NO_RIGHTS / TRIAL_ONLY / BR_TOO_LOW` 不计入熔断（曲目属性，非服务故障）。
5. 全链路流式，禁止整块 `arrayBuffer()`（防 m4s OOM）。
