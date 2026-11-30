# 搭子智能功能结果动态排版规范

## 1. 目标

在搭子空间（尤其是自定义搭子的「智能功能」）中，AI 返回的网页结果不应固守单一版式，而要**根据内容本身的类型和结构，自动选择最合适的排版**。核心原则是：

- **内容表达清楚**：把用户真正需要的信息放在视觉重心，减少阅读负担。
- **交互最简化**：用户只需要最少的点击/输入就能完成目标；复杂的展开、勾选、来源核对都按内容语义就近呈现。

## 2. 适用范围

- 自定义搭子的「智能功能」结果卡（`FeatureArtifact`）。
- 任何通过 `/api/buddies/:id/agent` `mode=feature/expand` 返回的 `artifact` 结构。
- 未来新增的内置搭子专业板块，如果同样采用 `artifact` 数据驱动，也应遵循本规范。

## 3. 布局决策机制

### 3.1 单一入口

前端布局由 `src/lib/buddyLayouts.js` 中的 `inferLayout(artifact, featureMeta)` 统一推断。

```js
import { inferLayout, LAYOUTS } from "@/lib/buddyLayouts";

const layout = inferLayout(artifact, { mode: featureMode });
```

该函数**不依赖** `artifact.layout` 单字段，而是综合判断：

1. `featureMeta.mode === "language"` 或存在 `phrases/feedback` → `language`
2. 卡片 `kind` 含法条/案例，或存在大量法律关键词 → `law`
3. 存在 `abstract/method/conclusion` 等学术字段，或关键词 → `paper`
4. 存在 `knowledge_points/exercises/common_mistakes` 或学习关键词 → `study`
5. 存在 `timeline/events` 或阶段/流程关键词 → `timeline`
6. 存在 `comparisons/options` 或对比/选型关键词 → `comparison`
7. 步骤多且可操作 → `checklist`
8. `artifact.layout === "list"` 或长条目 → `list`
9. 默认 → `guide`

### 3.2 布局类型表

| 布局 | 适用内容 | 核心区块 |
|---|---|---|
| `guide` | 通用可执行方案 | 结论 + 卡片/列表 + 步骤 + 提醒 |
| `cards` | 菜单、选项、训练计划 | 横向滑动的候选卡片 |
| `list` | 需要逐项展开的长条目 | 整行横条 + 同屏展开详情（默认布局） |
| `law` | 法条、案例、法律检索 | 法条 → 效力状态 → 关联案例 → 来源 |
| `paper` | 论文、文献、研究 | 摘要 → 问题 → 方法 → 结论 → 引用 |
| `study` | 学习、备考、知识点 | 知识点 → 例题 → 易错点 → 步骤 |
| `language` | 口语练习 | 双语表达 + 纠错反馈 + 跟读 |
| `checklist` | 以可勾选步骤为主 | 进度条 + 步骤清单 |
| `timeline` | 流程、日程、阶段 | 时间线 + 节点详情 |
| `comparison` | 方案对比、选型 | 维度标签 + 逐项优劣势 |

## 4. 数据契约（artifact 字段）

后端 `sanitizeFeatureArtifact` 已保证以下字段都会被清洗并截断到安全长度，前端可放心消费。

### 4.1 通用字段

```ts
{
  title: string;        // 结果标题（≤32 字）
  subtitle: string;     // 副标题（≤80 字）
  layout: "list" | "cards"; // 旧版提示，优先以推断布局为准
  badges: string[];     // 顶部标签（≤5 个，≤16 字）
  actions: { label: string; prompt: string }[]; // 可点击动作
  tips: string[];       // 关键提醒（≤6 条，≤120 字）
  followups: string[];  // 继续提问建议（≤4 条，≤60 字）
  references: { title?: string; url: string; image?: string }[]; // 来源
}
```

### 4.2 法条布局建议字段

```ts
{
  cards: [
    {
      title: string;      // 法条名称/条号 或 案例标题
      subtitle: string;   // 案号、法院、适用场景
      kind: "法条" | "案例" | "同类案例" | "司法解释";
      status: "现行有效" | "已修订" | "已废止" | "待核实"; // 法条必填
      body: string;       // 结论/要旨（≤260 字）
      detail: string;     // 展开后的完整内容（≤900 字）
      source: string;     // 来源名称
      source_url: string; // 来源链接
    }
  ],
  steps: [
    {
      title: string;
      detail: string;
      action: {
        label: string;
        type: "open_source" | "verify" | "ask";
        prompt?: string;
        url?: string; // open_source 时使用
      };
    }
  ]
}
```

> `source_url` 必须是能直接打开该案例/条文全文的详情页；首页、栏目页、搜索结果页和数据库入口页会在后端被过滤，前端也会隐藏旧结果里的这类链接。

### 4.3 论文布局建议字段

```ts
{
  authors: string[];           // 作者
  journal: string;             // 期刊/会议
  year: string;                // 发表年份
  keywords: string[];          // 关键词
  abstract: string;            // 摘要
  problem: string;             // 研究问题
  method: string;              // 研究方法
  findings: string[];          // 主要发现
  conclusion: string;          // 结论
  contribution: string;        // 贡献
  references: { title: string; url?: string }[]; // 引用
  cards: { title: string; body: string }[]; // 补充要点
}
```

### 4.4 学习布局建议字段

```ts
{
  knowledge_points: [
    { title: string; detail?: string; body?: string }
  ],
  exercises: [
    { title?: string; question?: string; answer?: string; detail?: string; solution?: string }
  ],
  common_mistakes: string[] | { title: string; text: string }[],
  cards: { title: string; body: string }[],
  steps: { title: string; detail: string; action?: {...} }[]
}
```

### 4.5 时间线/对比布局建议字段

```ts
// timeline
{
  timeline: [
    { title: string; time?: string; date?: string; detail?: string; body?: string }
  ]
}

// comparison
{
  criteria: string[],        // 对比维度
  comparisons: [
    {
      title: string;
      score?: number;
      tags?: string[];
      pros?: string[];
      cons?: string[];
      detail?: string;
      body?: string;
    }
  ]
}
```

## 5. 前端接入方式

### 5.1 新增一种专用布局

1. 在 `src/lib/buddyLayouts.js` 的 `LAYOUTS` 中新增键。
2. 实现对应的信号检测函数（如 `xxxSignals`）。
3. 在 `inferLayout` 中按优先级插入判断。
4. 在 `src/components/buddy/panels/FeatureLayouts.jsx` 中新增布局组件。
5. 在 `src/components/buddy/panels/FeatureArtifact.jsx` 中：
   - import 新组件；
   - 把新布局加入 `useSpecializedLayout`；
   - 在条件渲染分支中增加该布局的调用。

### 5.2 通用区块保持不动

以下区块在 `FeatureArtifact` 中保持通用，不因专用布局而重复实现：

- 顶部头图 + 标题 + badges
- 口语模式的双语表达 + feedback
- 底部 `followups` 继续提问
- 底部 `references` 参考来源
- 原文预览浮层 `preview`

专用布局组件只负责**中间主体内容**的差异化排版。

## 6. 后端配合

### 6.1 当前已有支持

- `backend/src/routes/buddies.js` 中的 `expand` prompt 已区分 `legalMode`，并产出 `kind=法条/案例`、`status`、`source_url` 等字段。
- `sanitizeFeatureArtifact` 会统一清洗并兜底：法条卡片无 `status` 时默认标为 `"待核实"`。

### 6.2 新增领域的最小改动

若要让模型更稳定地产出论文/学习/时间线/对比等布局的专属字段，可在 `expand` prompt 的 JSON schema 中增加对应字段说明，并给出示例。例如：

```json
{
  "abstract": "...",
  "knowledge_points": [...],
  "timeline": [...],
  "comparisons": [...]
}
```

**原则**：新增字段必须是可选的，旧版前端未升级时也能正常降级到 `guide`/`list` 布局。

## 7. 设计原则 checklist

新增或调整布局时，请逐条核对：

- [ ] 该布局是否只针对一类明确的内容结构？
- [ ] 信息的视觉重心是否与用户目标一致？
- [ ] 是否需要用户多次点击才能看到关键信息？（应尽量减少）
- [ ] 可执行步骤是否有明确的下一步动作？
- [ ] 来源/链接是否可核对，且不做编造？
- [ ] 是否保留了通用 followups 和 references 区块？
- [ ] 新增字段是否为可选，旧数据能正常降级？

## 8. 示例

### 8.1 法条场景

用户问："离职后公司拖欠年终奖，怎么主张？"

推断布局：`law`

渲染结果：

1. 顶部标题：「年终奖争议 · 已整理」
2. 法条区块：《劳动合同法》第 30 条、第 47 条，标注「现行有效」
3. 案例区块：2 个同类案例摘要，可展开看案号/法院/裁判要旨
4. 步骤：① 核对劳动合同/薪酬制度 ② 收集证据 ③ 先协商再仲裁
5. 底部 followups：「帮我写仲裁申请要点」「计算经济补偿金」

### 8.2 论文场景

用户问："帮我梳理这篇论文的要点"

推断布局：`paper`

渲染结果：

1. 期刊/作者/年份
2. 摘要
3. 研究问题
4. 方法
5. 结论与贡献
6. 引用列表

### 8.3 学习场景

用户问："给我讲下高中物理的牛顿第二定律"

推断布局：`study`

渲染结果：

1. 核心知识点（F=ma、方向、单位）
2. 例题与解析
3. 常见易错点
4. 可执行步骤：看例题 → 自己推导 → 做变式题
