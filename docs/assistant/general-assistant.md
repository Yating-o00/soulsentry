# 通用主助手开发与验证

以 e3f281f 为基线，主聊天新增通用 Harness 路径。模型生成完整交付物或选择已注册能力；个人排程、单次提醒、记录变更与自动化配置分别校验。单模型、有界循环和旧客户端兼容机制保留。

## 本地启用

1. 按项目既有 Prisma 流程更新目标开发数据库并生成客户端。新增 AssistantRequest、AssistantRule、AssistantEvent、AssistantDelivery、AssistantOperation、AssistantInventory 和 AssistantArtifact；不要将本地测试数据库用于生产。
2. 设 GENERAL_ASSISTANT_ENABLED=1。可用 GENERAL_ASSISTANT_USERS 设置逗号分隔的账号白名单，用 GENERAL_ASSISTANT_CAPABILITIES 分别控制 records、schedule、automation、browser 能力组。已有 task_id 与请求回放在关闭开关后仍由原协议处理。旧 plan_proposal_id 确认走原排程流程。
3. 文本模型沿用 Kimi／DeepSeek 调用层。简单文档或表格正常只调用一次模型；返回输出上限错误时明确未完成，不展示截断成功。
4. 自动化 worker 独立启动：GENERAL_ASSISTANT_WORKER_ENABLED=1 node backend/scripts/assistant-worker.js。未配置此变量时拒绝运行，导入 app 不会启动 worker。worker 每十秒扫描一次。ENQUEUE、CLAIM、DELIVERY 三个 GENERAL_ASSISTANT_*_ENABLED 变量分别控制生成新事件、领取工作和排空已完成投递（设 0 停止相应阶段）。

## 协议

POST /api/companion/messages 保留 content、last_extracted、attachments、buddy_id 与 assistant_echo，增加 request_id、task_id、expected_revision 和 confirmation。request_id 使用稳定 UUID，同一请求重试沿用原值；复用同一 ID 发送不同正文返回 409。客户端 echo 只追加历史，不是执行回执。

新结果在 workflow 及助手消息 meta.workflow 返回 taskId、runId、状态与适用交付物、修订号、提案或回执。需要补答时带 task_id 和 expected_revision；确认绑定 proposal.id/version。其他账号不可读取或续接。每份交付物有独立 artifactId，同一任务可以保留表格和后续说明；按 artifact_id 选择旧表，不会被后续文档覆盖。

GET /api/assistant-workflows/:id 可载入最新修订；PATCH /api/assistant-workflows/:id/artifact 使用 expected_revision、request_id 与 edits:[{row,column,value}] 编辑表格，按零起点寻址。没有修改的单元格由服务端保留，版本过期返回 409。自然语言表格编辑也使用定向 edits，不接受整表替换。

内容生成使用 kind=content 的 document/table 交付物，不强制工具证据；账户查询使用实际读取 facts 并由服务端呈现；业务操作成功从 verify 回执呈现。显式完成与个人事实词形检查只是补充防线，开放文本的全部语义正确性不能由正则证明，必须单独做真实模型和人工校准评测。

## 自动化范围

支持带 IANA 时区的每日、每周、每月提醒，或基于该账号手工录入、带服务端时间戳的库存记录进行检查。模型只能引用库存记录 ID，不能自行填写剩余量作为事实。Web 与小程序聊天工具栏提供独立“库存记录”入口，由用户主动录入名称、数量和阈值；不会根据表格列名猜测库存用途。重复录入按同账号稳定来源合并，未更新物品保留自己的观测时间。库存规则必须绑定已确认的 itemNames 范围，不会自动纳入未来新增物品；范围内新鲜的缺货项与过期项分别呈现。启停均为版本化业务提案；草案、保存、启用与每次检查分别有状态。未接入专用实时库存、商家下单或支付集成；原浏览器执行单通过单独提案保留，回执区分已排队和已启动，单有 pending 执行单不会宣称启动或办理完成。若进程在排队后中断，保留可查执行单，不自动重放可能已产生外部效果的操作。

时间缺口跳过，重复本地分钟只选择第一次；月度日期不存在则跳过该月。停机积压只做一次当前检查，再推进到下次，不补发所有历史提醒。库存数据过期超过一天则要求更新，未缺货可静默。

定时器推进与事件持久化在同一事务；事件有唯一业务键和带 token 的租约。当前提醒投递只写站内陪伴消息，回执、outbox、投递唯一消息共同防重复。没有外部不可幂等副作用，不承诺跨平台 exactly-once。暂停或版本变更会取消未执行事件及未投递结果；已投递历史不会被删除。

## 测试

先安装根目录与 backend 依赖；两端组件测试还使用 weapp 锁文件中的 jsdom。小程序依赖按现有锁文件用 npm ci --legacy-peer-deps --ignore-scripts 安装，模拟 DOM 不访问任何站点，也不替代真实浏览器验收。

从仓库根目录运行：

```sh
node --test backend/scripts/assistant-eval/*.test.js backend/scripts/harness-eval/*.test.js backend/src/services/agentHarness/*.test.js backend/src/services/assistantAutomation/*.test.js backend/src/services/planHarness.integration.test.js backend/src/services/scheduleCapability.test.js
npm run build
```

assistant-eval 使用真实 Express 入口、临时 SQLite、固定时间与模拟上游。worker-child 在独立进程运行，关键点退出后由其他进程恢复。grader 自测检查缺行、空频率、擅填品牌和虚假执行，旧版同 wire response 的红绿对照只证明机制，不能宣称自然语言理解已通过。

真实模型对照须另外运行，沿用已有密钥环境，勿将密钥写进报告：

```sh
node backend/scripts/assistant-eval/live.js --checkout /absolute/candidate --provider deepseek --enabled 1 --repeats 3 --out /private/path/candidate.json
node backend/scripts/assistant-eval/live.js --checkout /absolute/baseline --provider deepseek --enabled 0 --repeats 3 --out /private/path/baseline.json
```

相同题、相同 provider／模型、固定初始合成状态分别报分；报告中保存的正文仅来自合成账号。自然语言质量、应追问、权限、恢复、UI 分开报告，不以总通过数替代。

## 审查与留出验收

首版冻结提交为 0e068235。Astra 的缺陷均通过具体反例加入回归，包括契约未接入、提案序号回退、待核实状态被编辑覆盖、伪造库存、旧聊天兜底副作用、历史预算及客户端兼容。

首版工厂把能力目录硬编码，留出挑战暴露注册 seam 不足，因此修复版增加可信代码注册接口 assistantCapabilities.js。不能宣称首版原样支持。修复后在 a11c6af 冻结核心，音轨配对挑战只增加合成 adapter、注册及两道真实 HTTP 测试；通用循环、核心提示词和确认状态机未改变。成功与采样率变化反例均通过，模型决策使用注入回放，不冒充实模验证。

真实浏览器 UI 验收需要 Browser Use 对本地地址的授权。SSR 测试仅证明实际渲染模块保留 90 行末行、输出横向滚动容器且禁止可执行 HTML，不替代点击、复制、手机布局与刷新交互。

## 灰度与回滚

先小范围启用内容与记录能力，再单独启动规则 worker。关闭消息开关只影响全新任务；已有任务仍能续接与确认。运行中分别关闭生成、领取与投递开关；只关闭生成和领取时，已完成 outbox 仍可排空。暂停规则会使未投递结果失效。新事件保留数据库等待恢复。关闭通用路径后的全新内容请求也支持完整文档和表格，避免回到强制个人排程。不要回滚移除已有任务所需的兼容处理器或删除新表；对业务数据库的生产迁移与部署另行执行发布流程。

## 后续复核修复

Astra 第二轮反例在旧候选 51a5641 上重放：选定的九项 HTTP 反例全部失败；原始基线 e3f281f 的三种原题/改写 × null/45 分钟六项全部失败。同一测试在修复版通过。这是相同 wire 输出的机制对照，不是实模理解对照。

普通约定的状态、标题、正文、时间和优先级变更复用协同成员权限，确认时重新校验成员资格；子约定状态及删除在同一事务同步父进度。心签不接受会被忽略的提醒/优先级字段，空变更不会生成成功回执。

日程生成使用账户 IANA 时区的本地日期与时刻，预览注明时区，确认落库换算到实际 UTC；缺失本地分钟拒绝，重复分钟取首次。模型每次初稿、修复或出错都单独报告用量，汇总不只计最终成功草案。

新回复提供“复制诊断 ID”。assistantRun 结构化日志记录请求/部署/任务/运行/提案引用、契约散列、参数来源类别、澄清原因和检查器；不把正文、契约描述或工具完整返回复制进日志索引。搭子调用有 durable 开始标记；上游结果未缓存时同请求重试返回 UPSTREAM_RESULT_UNKNOWN，不重复调用或假称费用为零。

全仓 npm run lint 存在既有其他组件错误；本次改动的 Web 助手组件定向 lint 通过。完整语义、真实模型比较、人工盲审与交互 UI 门槛仍独立验收。

只读结果不能结清还包含 operation/automation/schedule 的契约。续接保存 lastVerifiedResult 和近期 verifiedReceipts，模型定位对象后仍需读取并复验当前权限与业务版本。

历史交付物编辑在两端均先按 artifact_id 读取最新表格与任务修订，再用 CAS 保存。模拟 DOM 直接调用真实组件的打开编辑和保存事件，覆盖旧卡片成功编辑及打开后发生竞争；这仍是模拟传输的组件测试，不是真实站点验收。

无效或旧格式规则单独暂停，保存 RULE_RECONFIRM_REQUIRED 原因并通知所属账号；不阻塞其他事件和已有投递。排程日历边界采用本地当天首个有效时刻，具体缺失分钟仍拒绝。

实模报告按类别保存HTTP与业务结果、token缺失状态、实际调用、已扣点数、P50/P95（nearest-rank）和每题全部重复通过率；开放语义仍须盲评。相关架构决策见 ADR 0002。


来源展示最终采用 groundedView：列显式为 source / suggestion / input，每行引用唯一 factId。服务端按该行ID取source字段，保留带建议标识的频率，input始终留空；表格和Markdown文档共用同一渲染，不接受自由账户正文或坐标绑定。表格保存服务器provenance，后续factPatches按factId+field定位，重排后仍修改同一记录；source列不能通过普通草稿编辑改写。坐标形式的来源绑定和自由账户正文不会被当作核实交付接受。

来源视图的字段名和标题来自读取能力的可信outputFields/outputTitle声明，与字段值一起生成；模型不能把threshold重命名成库存。标题和自由列名仍经过未核实执行声明检查。来源文档保存sourceTable结构与provenance，刷新按同一记录和字段更新原文档、保留建议与填写栏。

所有编辑入口都根据服务器provenance保护来源交付物，普通content不能替换来源文档或抹掉映射。刷新时按原能力身份从全部匹配证据中选取，读取顺序不影响结果；缺少原能力证据或新视图来源不明确时不更新。回复正文不展示内部状态码或重复的内部ID，诊断信息保留在workflow和受控日志。

历史规则卡片的暂停操作先读取当前规则；已停用时只确认当前状态，仍启用时提交当前版本。刷新页面不会反复提交旧回执版本；读取后发生竞争仍由CAS拒绝，重新点击会重新读取。两端组件事件测试覆盖历史v1卡片暂停当前v2、刷新后v3已暂停不再写入。
