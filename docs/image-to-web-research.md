# 截图 → 网页 / SVG 精准复刻：项目调研与思路（2026-12-03）

起因：用户质疑「多模态模型只会用自然语言描述图中有什么，不会精准复刻」；希望探索 SVG 矢量中间表示 + 渲染回比的路子，并问 GitHub 上 Image-to-Web / AI Agent 项目能不能用。

## 一、结论先说

有两条成熟路线，且它们解决的是同一个问题的两半：

1. **Agent 闭环路线**：多模态模型直接生成 HTML/CSS，但**必须渲染回来看**——`screenshot-to-code` 用 Playwright 截自己的渲染结果，再让模型对比原图修正，并跑多个候选让用户挑。
2. **结构化中间表示路线**：先出布局 JSON / 组件树 / SVG，再合成代码——`ScreenCoder`、`UI2Code^N` 和百度的 `Unlimited SVG` 都属于这一类。

**SVG 的价值不是「逐像素描边」，而是给模型一个可渲染、可回比、可编辑的结构化心智空间**：每个形状都有坐标和颜色，渲染出来就能和原图算误差，不再只是「描述」。但 SVG 是绝对坐标的静态画布，**不携带 flex/grid/响应式语义**，所以整页直接 SVG 化得到的是「一张能缩放的图」，不是可维护的网页。合理分工是：SVG 负责图形与视觉资产，DOM/布局树负责语义与响应式，代码阶段再合成。

## 二、具体项目

### 1. `abi/screenshot-to-code`（MIT，GitHub ~7.4–8.1 万 star）

- 输出 HTML+Tailwind / 原生 CSS / React / Vue / Bootstrap / Ionic / SVG；输入支持截图、Figma 导出图、≤30s 录屏。
- 核心是 `engine.py` 的 **AgentEngine，最多约 30 轮 tool-calling**：
  - `extract_assets`：从原截图**裁出真实 logo/图片素材**直接复用，避免占位图——这是提升还原度最直接的一招；
  - `screenshot_preview`：用 Playwright 渲染自己生成的页面，按桌面 1280×832、移动 342×684 两个视口截图回传模型自查，修间距、换行、溢出、颜色偏差；
  - 还有 `generate_images`/`edit_image`/`remove_background` 等补素材工具。
- 新建页面默认**并行生成 4 个 variant**，更新 2 个，WebSocket 流式输出，用户挑最像的继续迭代。
- 边界：产出单文件前端原型，不恢复后端逻辑与交互状态；生产仍需二次拆分。

### 2. `ScreenCoder`（CUHK，arXiv:2507.22827）

模块化多智能体：**Grounding Agent** 用 VLM 检测侧边栏/header/nav 等，输出边界框 + 语义标签（去重、冲突消解、回退恢复）→ 布局字典 → **Planning Agent** → **Code Synthesis**。官方称 WebUI 基准 CLIP 得分比 GPT-4V 高 38.6%。本质是把「看懂布局」显式化成中间结构，再交给代码阶段。

### 3. `UI2Code^N`（zai-org，ICML 2026，github.com/zai-org/UI2Code_N）

把 UI-to-code 定义为**交互式视觉优化**：`C(t+1) = Fθ(I, C(t), R(t))`，其中 `R(t)=Render(C(t))`，目标 `C* = argmin D(I, Render(C))`。由于渲染不可微、VLM 绝对打分噪声大，提出 **RVPO**：采样 N 个候选做两两比较（锦标赛式）算胜场优势，接 GRPO 训练。9B 模型（GLM-4.1V-9B-Base）在 drafting/polishing/editing 上 SOTA，且**迭代轮次越多效果越好**（test-time scaling）。

### 4. `Design2Code`（NAACL 2025，评测基准）

484 个真实网页，平均每页 31,216 token、158 个 HTML 标签、DOM 深度 13。指标分两层：**CLIP 相似度**（遮蔽文本区，只看布局结构）+ 元素级匹配（块检测 → Jonker-Volgenant 最优匹配 → block-match、字符级 Sørensen-Dice 文本相似度、位置相似度、**CIEDE2000 颜色差**）。关键结论：模型短板主要在**视觉元素召回**和**布局正确性**，不在写 CSS。

### 5. 百度 `Unlimited SVG`（MIT，2026-12-01）

- GitHub `baidu/Unlimited-SVG`、HF `baidu/Unlimited-SVG`、ModelScope、HF Spaces demo。基于 **DeepSeek-OCR / DeepEncoder**，2048×2048 整图压成 **1024 个视觉 token**（不切块），MoE 解码**每 token 激活约 0.5B**，复杂图输出 >10,000 token、`max_new_tokens=30000`。
- 不是 potrace 式沿像素描边，而是**像画师一样按图层重画**：区分前景/背景、推理遮挡部分、按合理层级重建，输出带精确坐标、`<g>` 分组、图层顺序，每个元素可单独选中改色改尺寸。
- 温度：CAD/图表/示意图 0–0.3（保几何精确），自然照片 0.5–0.8（防重复笔画）。需 x86-64 Linux + BF16 GPU；transformers 4.46.3 或 vLLM 0.33.0。
- 第三方实测：卡通/图表强（29s 完成），写实人像和**低对比度小字**是短板（字幕错字、神态弱化）。技术报告「coming soon」，**无公开量化基准**。

## 三、用户说的「多模态只会描述」错在哪、对在哪

- 对的部分：自然语言 caption 确实锁不住形状/布局/字体/颜色，**也没法和原图核对**。这正是 Unlimited SVG 立论的核心。
- 不对的部分：工程上已经不靠「提示模型逐像素描」了，而是**生成 → 渲染 → 对比 → 修正的闭环**。screenshot-to-code 的 Playwright 回比、UI2Code^N 的 RVPO、Design2Code 的量化指标，都是这个闭环的不同形态。

## 四、对Cadence 这个项目的落地建议

1. **不要把整页 SVG 化**。B站流页的「超级仿站」主要靠布局约束：顶栏 tab、双列 grid、封面 16:9、角标定位、卡片间距——这些是 DOM/CSS 的活。
2. **SVG 用在图形资产**：站点图标（火焰、播放、B站风格小徽章）、装饰性矢量背景。需要高保真图形时可以把 Unlimited SVG 当图形子模块，而不是页面主体。
3. **自建轻量渲染回比闭环**（成本最低、收益最大）：
   - 用 Playwright 截自己页面的三尺寸截图；
   - 用 `ViewImage` 肉眼对比目标截图（本项目 memory 里已多次要求「不能只靠 eval 自证」）；
   - 迭代修改直到间距/颜色/元素召回都对上。这次仿 B站布局就是这么做的。
4. **多候选 + 相对比较**：UI 还原没有唯一答案，生成 2–4 个变体再挑，比让模型绝对打分更稳。
5. **量化补充**：必要时用像素差 + CIEDE2000 颜色差 + 块匹配做自动初筛，人工成对比较做终判。

## 五、SVG 迭代实验

用户要求「先通过 SVG 矢量的方式去组个像素符和图片试试，多次迭代 ViewImage」。
实验产物：`docs/assets/bili-skeleton-v1.svg` → `bili-skeleton-v2.svg`，用 Playwright 渲染为同名 PNG，每轮都用 `ViewImage` 与用户给的两张 B站截图肉眼对比。

- v1：复刻顶栏 tab（推荐粉色 + 下划线）、双列封面（16:9）、播放数/弹幕数/时长角标、标题、UP 行。
- v1 对比发现：卡片缺白底、两列间距 6px（目标 8px）、标题字号偏小、UP 行垂直位置偏高。
- v2：补白底卡片（`rx=6`）、间距改 8px、标题 13→14px、UP 行下移 6px；再对比发现左卡时长角标溢出，修正后收敛。

结论：SVG 骨架能在两轮内把**几何位置与配色**锁到肉眼接近，这比让模型用自然语言描述「有个粉色的推荐 tab」精确得多；但文字度量、响应式断点和动态效果仍需落到 HTML/CSS 后用浏览器回比（本项目已有的三尺寸 Playwright 验收就是这一步）。这印证了「SVG 负责图形/骨架，DOM 负责语义与响应式」的分工判断。


## 来源

- github.com/baidu/Unlimited-SVG、unlimited-svg.github.io、HF/ModelScope 模型页
- github.com/abi/screenshot-to-code（README 与架构拆解）
- github.com/leigest519/ScreenCoder、arXiv:2507.22827
- github.com/zai-org/UI2Code_N、PMLR v306（ICML 2026）
- Design2Code，NAACL 2025，aclanthology.org/2025.naacl-long.199
