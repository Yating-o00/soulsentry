# 管理员 AI 运行监控运维说明

此功能把 AI 调用的安全元数据建立为独立 SQLite 索引，供「管理员空间 → AI 运行监控」只读查询。代码交付不表示生产已启用采集、配置留存、完成线上验收或开启告警。留存天数、容量预算和后续告警策略仍需确定；模板默认关闭采集。

## 数据流与权限边界

```text
soulsentry-backend stdout/stderr → systemd journal
                                       ↓ 独立采集进程
                            清洗后的元数据 SQLite 索引
                                       ↓ 后端只读 worker
                          /api/admin/ai-monitor/* → ADMIN 页面
```

- 采集进程按 `AI_MONITOR_SERVICE` 筛选 journal，分批清洗后写索引；不依赖管理员是否打开页面。
- 索引只保存字段白名单：发布身份、请求/逻辑调用/尝试 ID、时间、入口模板、供应商/模型、结果、耗时、安全错误码及覆盖缺口。不会持久化原始 journal 行、提示词、对话或回复正文、Key、认证头、任意错误正文。journal 游标和 boot ID 仅留在私有索引中，不通过监控 API 返回。
- 此索引独立于业务数据库。不要把 `AI_MONITOR_DB_PATH` 指向业务 SQLite、代码 release 目录或网页静态目录；索引不包含用户业务数据的备份。
- 每个 API 都调用现有 `requireAuth`：验令牌后从业务数据库重新读取当前用户，随后要求数据库角色为 `ADMIN`。因此撤销角色后，旧令牌也不能继续查询。前端收到 401/403 会停止查询并清理该账号的监控缓存。
- 产品 `ADMIN` 与阿里云 RAM 权限相互独立。RAM、服务器登录、GitHub 写权限都不会自动授予产品管理员权限，也不会替代 API 的身份校验。
- 后端使用 `node:worker_threads` 中的只读 SQLite 连接，查询、清洗和聚合不会在 Express 主线程直接扫描 journal。后端不执行 `journalctl`，也不应获得 journal 读取权限。当前 worker 查询超时为 3 秒、排队上限为 8；API 同时限制在途查询和单管理员请求频率，过载可能返回 429/503。

## 运行要求与环境变量

采集器与已配置索引的后端需要 **Node.js 22.13 或以上**，以使用不依赖额外启动标志的 `node:sqlite`。确认 systemd `ExecStart` 指向的实际 Node 版本；交互终端的 Node 版本不能证明服务运行时一致。索引未配置时，后端不会加载 SQLite reader worker。

后端环境变量示例在 [`backend/.env.example`](../backend/.env.example)。采集器使用独立的 [`config/ai-monitor.env.example`](../config/ai-monitor.env.example)，不需要复制模型 Key、数据库密码或 JWT 密钥。

| 变量 | 所属进程 | 行为 |
| --- | --- | --- |
| `AI_MONITOR_ENABLED` | 采集器 | 只有精确值 `1` 才启动采集；默认未设置或 `0` 时退出且不创建索引 |
| `AI_MONITOR_DB_PATH` | 两者 | 采集器要求绝对路径；两者必须指向同一私有索引文件。后端空值表示采集未配置 |
| `AI_MONITOR_RETENTION_DAYS` | 采集器 | 必须显式填写整数 `1..90`；没有已批准默认值 |
| `AI_MONITOR_MAX_BYTES` | 采集器 | 必须显式填写整数 `1048576..1073741824`，即 1 MiB..1 GiB；没有已批准默认值 |
| `AI_MONITOR_SERVICE` | 采集器 | 默认 `soulsentry-backend`；只接受服务名，不接受 journalctl 参数 |
| `AI_MONITOR_FRONTEND_IDENTITY_PATH` | 后端 | 可选，只读前端发布身份文件；默认 `/var/www/soulsentry/release-identity.json` |

采集器开启后，路径或容量/留存无效会失败退出，不会自行选择生产值。单次采集最多读取 500 条，正常循环间隔为 5 秒；没有业务事件也会更新心跳。后端超过 30 秒未见心跳时显示快照过期。网页默认前台 10 秒刷新，可暂停，后台标签页不轮询；这不是后台告警调度器。

满批次时立即继续追赶，持久标记 `catching_up`，直到确认读到尾部才清除积压；`--once` 不会声称已追平。恢复检查点前用只含游标/boot 元数据的有界读取校验原记录仍存在，失效则标缺口并回读。journalctl 的回读时间使用 `@Unix秒数` 兼容旧版 systemd。所有读取限定 `--system`；空服务结果还需独立证明至少一条系统 journal 记录可读，完全不可读或全空主机保守视为来源未知/错误，避免 quiet JSON 隐藏权限不足。

## 部署前准备

[`config/systemd/soulsentry-ai-monitor.service`](../config/systemd/soulsentry-ai-monitor.service) 是安装模板，不由应用启动或发布自动启用。使用前核对实际 checkout 路径、Node 路径、服务名和运维账号。

1. 确定留存天数和磁盘预算，并记录决定；保持示例的 `AI_MONITOR_ENABLED=0`，直到私有目录、读权限和实际配置均就绪。
2. 预建专用静态用户/组 `soulsentry-monitor`。模板以该用户/组运行采集器，`UMask=0027`，仅允许写 `/opt/soulsentry/shared/ai-monitor`。用专用配置文件 `/opt/soulsentry/shared/ai-monitor.env`，不把现有后端 `.env` 交给采集器。
3. 预建私有索引目录，属主/组为 `soulsentry-monitor:soulsentry-monitor`，访问权限为 `0750`；可以使用 `2750` 额外保持组继承。代码新建目录使用 `0750`、主 DB 使用 `0640`，不会修复已存在父目录的权限。不要让目录或 DB 对所有用户可读，也不要由 Web 服务器提供该路径。
4. 将**后端实际运行用户**加入该元数据共享组，或配置等效只读 ACL。检查所有父目录的穿越权限，以及 DB、`-wal`、`-shm` 的组/ACL：SQLite WAL 模式的只读连接也要能访问相应 sidecar 文件。在采集器运行时验证后端身份可以只读打开索引。不要只验证主 `.sqlite`，也不要通过放宽到全员可读来解决问题。组变更需要后端进程重新取得组列表。
5. 模板通过 `SupplementaryGroups=systemd-journal` 让采集器读取 journal。这个组赋予的是**整台主机的 journal 读取能力**；`journalctl -u soulsentry-backend` 只是程序筛选，不是内核权限隔离。只授予专用采集器，后端和产品管理员账号都不需要此组。如果主机策略不允许这种权限，应先设计受限日志转发/导出入口，不要把模板当作已经隔离的方案。
6. 确认 backend stdout/stderr 已进入 journal，且目标服务名正确。无日志、权限不足、游标过期与日志已被轮转都可能造成覆盖缺口。现有 [`config/journald/soulsentry-observability.conf`](../config/journald/soulsentry-observability.conf) 影响整台主机，不能为开启页面直接安装或重启 journald。

这些账号、组、ACL、systemd unit 和环境文件都需要由部署过程明确设置；本功能不会远程创建它们。

## 启用、检查与停止

配置文件填妥并检查上述条件后，才把采集器 `AI_MONITOR_ENABLED` 改为 `1`。安装/启动 unit、修改后端环境及所需进程重启属于独立的部署动作；不要把下面的本地检查视为生产已完成。

在 repo 根目录可先运行只读帮助与测试：

```bash
node --version
node scripts/observability/collect-ai-monitor.mjs --help
npm run test:observability
```

采集器不会自动加载 `.env`。systemd 通过 `EnvironmentFile` 注入变量；手工验证时也应由运维环境安全注入。`--once` 只处理一批，存在积压时不能作为已追平证明。持续进程会从检查点继续读取。

在已注入正确私有配置的受控环境中，入口为：

```bash
node scripts/observability/collect-ai-monitor.mjs --once
node scripts/observability/collect-ai-monitor.mjs
```

`--file PATH` / `--stdin` 可用于本地 fixture 验证，仍必须显式配置独立索引和上限。不要把测试文件导入生产索引；导入含游标的离线日志会改变该索引的检查点。

启用后的验证应记录真实时间、发布身份和请求 ID：

- ADMIN 页面能读取 overview、requests、detail、status；普通用户访问这些 API 得到 403，未登录为 401。回收测试管理员角色后复用旧令牌仍须被拒绝。不要在终端输出令牌。
- 无流量时心跳仍前进，模型样本为零并显示未知率；独立 `/api/health` 检查与采集状态分别呈现。
- 使用专用测试账号分别请求今日小助手、搭子文本聊天和心签文本分析；按请求 ID 核对实际模型尝试、最终业务结果及前端版本。不要通过线上故意制造扣费不足、限流或超时来测试。
- 在隔离环境暂停采集超过 30 秒，页面保留旧数据并标记过期/当前未知；应用健康不能因此直接显示宕机。恢复采集后检查心跳、缺口标记和重复记录去重。
- 索引缺失、不可读或 worker 超时时，页面应显示未知或读取错误；空数据不能记为调用正常。出现 `truncated` 时数量只代表已读样本。无时间记录不进入窗口统计，可用完整请求 ID 查找。

停止采集器只停止新增索引，已有快照会过期；后端查询和业务数据库相互独立。关闭 API 索引配置需要清空后端 `AI_MONITOR_DB_PATH` 并按部署流程重载进程；`AI_MONITOR_ENABLED` 只控制采集器。停止后不要在线删除或移动 DB/WAL/SHM。若需要清空索引，应先停止写入并关闭 reader，再按 SQLite 的备份/检查点流程操作。

## 留存、容量与恢复语义

- 留存按**采集入库时间 `received_at`** 计算，过期事件在下一批采集前清理。首次回填 journal 时只请求配置留存窗口；这不证明该窗口的 journal 曾完整保留。重新导入旧事件也不会把事件原始时间当成入库时间。
- `AI_MONITOR_MAX_BYTES` 同时用于估算逻辑预算（约 3 倍清洗 JSON 字节，加 128 KiB 预留）和 SQLite 主文件页数上限。它**不是 DB、WAL、SHM、journal、备份及整盘占用的硬配额**。WAL checkpoint 可能被活跃 reader 延迟，sidecar 会产生额外占用；删除过期行也不保证主 DB 立即缩小。主机仍需要独立磁盘空间监控和维护预算。
- 达到容量或每请求 512 事件上限时记录缺口，不能把被截断链路算成完整样本。API 时间窗口最多读取 5,000 个请求、20,000 事件；按 ID 查最多 100 个部署链路，请求详情最多 512 事件。页面明确提示截断，可缩小范围。
- 游标与同批清洗事件在一个事务提交；崩溃后从已提交检查点继续。清洗事件 SHA-256 用于重放去重。带有可读取游标的无关或被拒绝事件也会随事务推进游标，原文不进入索引。
- 首次建库、采集器重启、boot ID 变化、游标失效、来源错误、过大/坏事件、容量和留存清理都有缺口标记。游标失效后回读配置留存范围，能恢复多少取决于 journal 实际覆盖。始终保留 `journalCompleteness=unknown`；没有已知缺口不等于证明没有漏日志。
- 打开 writer 前验证数据库身份，拒绝修改无关业务库的权限、journal 模式或结构。索引字节预算增量维护，留存清理只重算受影响请求。一次查询的状态、缺口、请求计数和事件处于同一只读快照，不混用并发采集前后的数据。

## 统计与版本解释

新追踪使用 `schemaVersion: 3`，关联 `deploymentId → requestId → callId → attemptId`。同一业务请求可以包含多个独立或并行的逻辑调用；同一逻辑调用的 Kimi 重试和 DeepSeek 回退共享 `callId`。只有关联一致且时间顺序成立时才证明模型恢复；最终业务恢复还要求最终响应明确来自对应 DeepSeek 调用且业务成功。业务接管率的分母只包含已确认业务结果及最终归属的完整 HTTP 请求；缺少最终归属或结果时计入 `unknownRequests`，不伪装成精确的 0%。`modelSucceeded` 独立保留已证明的模型恢复次数。旧记录缺少 `callId` 时单列未知，不能凭同一个请求中同时出现两个供应商就声称精确接管。

业务完成率仅使用完整 HTTP 追踪、明确业务结果的样本，并同时保留未知和不完整数量。模型尝试成功率按已结束尝试计算，pending 单列。模板回复可能伴随成功分析；缓存和系统回执不增加模型成功次数。晚到尝试保留原请求关联，不改写已经返回的业务结果。缺最终时间时只展示观察时长，空分母和空耗时样本显示未知。

一个请求内有多个成功的独立模型调用时，最后成功的调用不能自动代表最终回复。若没有同请求已保存的明确回复归属快照，最终 `provider/model/callId` 保持空值；已观察到的各次模型尝试仍保留在时间线中。

版本页读取当前后端身份及前端发布文件；这不能证明每个用户都已刷新网页。请求详情中的 `frontendVersion` 来自该请求的安全版本头，用于识别旧前端。单独出现余额不足、超时等分类是排查证据，错误共现不能自动证明根因。

## 主动检测与管理员站内通知

用户已选择心栈内管理员通知。独立 `scripts/observability/run-ai-alerts.mjs` 进程按策略读取元数据索引并检查固定 loopback `/api/health`，不依赖页面或登录令牌。收件人来自发送事务中重新读取的当前产品 ADMIN；普通用户和已撤权账号不能通过通知 API 读取历史监控通知。只写已有 Notification 表，不调用微信、邮件、短信或 Web Push；没有业务数据库 schema 迁移。

推荐首版参数见 [`config/ai-alerts.policy.example.json`](../config/ai-alerts.policy.example.json)，可按实际流量调整，尚未在生产启用：

| 规则或参数 | 建议值 |
| --- | --- |
| 检测周期 / 统计窗口 | 每 30 秒 / 近 5 分钟 |
| Kimi、DeepSeek 分别检测 | 至少 10 次已结束尝试，错误率 ≥50% |
| 业务失败 | 至少 10 个完整且业务结果明确的 HTTP 请求，失败率 ≥20% |
| 采集中断 | 最近心跳超过 60 秒，或索引错误/未知/容量异常 |
| 应用不可用 | 独立健康检查失败、无法连接或超时 |
| 触发 / 恢复确认 | 连续两次；恢复门槛为模型错误率 ≤25%、业务失败率 ≤10% |
| 持续异常提醒 | 同一未恢复事件至少间隔 30 分钟 |

无流量、低样本、过期窗口、当前覆盖缺口或截断时，模型/业务规则保持未知，不能冒充恢复；采集与应用规则独立继续检测。覆盖检查不代表 journal 全部完整。Kimi 失败而 DeepSeek 最终成功可能触发模型异常，不会因此自动触发业务失败。建议值会忽略低流量下的孤立模型故障，这是首版限制噪音的取舍；需要更敏感策略时调整样本数并先测试。

规则状态与发送队列保存在独立私有 SQLite，原子提交、跨重启恢复，同一轮询时隙不重复推进次数。事件和收件人共同确定通知 ID，重试不会重复通知或重置已读状态。一次发送事务最多覆盖 100 个当前管理员；无管理员、超过上限或数据库暂不可用视为发送失败。最多尝试 8 次，30 秒起指数退避、最长 30 分钟；耗尽后保留失败状态，不标为送达。状态仅保存固定错误分类，通知只含规则、样本、比率与时间。

最多保存 2,000 个事件，送达历史最长 30 天，数量满时可提前清理已送达历史。待发送/失败事件不静默删除；它们占满容量时暂停新增事件并显示错误，同时继续处理已有待发送事件。修复发送问题后应备份并检查失败队列；不自动重置状态库。历史留存不是完整审计承诺，DB/WAL/SHM 需要独立磁盘预算。

启用使用 [`config/ai-alerts.env.example`](../config/ai-alerts.env.example) 和 [`config/systemd/soulsentry-ai-alerts.service`](../config/systemd/soulsentry-ai-alerts.service) 模板，默认 `AI_ALERTS_ENABLED=0`。设为 `1` 才运行，必须填写互不相同的索引、告警状态、业务数据库绝对路径（业务 DB 为绝对 `file:` URL）。可选绝对 `AI_ALERTS_POLICY_PATH` 指向有界数字 JSON；不填采用上述建议值。`AI_ALERTS_HEALTH_PORT` 只能配置本机端口，不能指定远程 URL。

采集器继续只写元数据、不持有业务 DB 权限。告警进程使用后端实际服务用户，获得业务通知写权限和元数据共享读权限，**不加入 systemd-journal 组**。systemd 的业务 DB 父目录为占位，部署前匹配实际文件及 sidecar 目录。后端配置 `AI_ALERTS_STATE_PATH` 仅让状态页只读检测器心跳、规则事件与发送计数，不启用发送。

```bash
node scripts/observability/run-ai-alerts.mjs --help
# 显式注入测试或已批准配置后：
node scripts/observability/run-ai-alerts.mjs --once
```

告警显示在「消息通知」，链接直接打开 AI 运行监控。应用或业务数据库宕机时，站内通知可能暂时写不进去或无法查看；检测和队列独立运行，恢复后重试。站内渠道不能替代站外可用性值守。等待、重试或失败不代表已送达。

## 当前交付范围

阶段一、二代码均已实现：独立采集、只读查询、管理员页面、独立检测和站内通知，带持久去重、冷却、恢复及失败重试。**生产采集与告警均未启用**。余额查询、SLS、站外通知不在本 plan 范围；生产留存与容量、权限和上线验收仍需部署准备。

现有日志导出、journal 留存与六组生产验收流程见 [`docs/llm-observability.zh-CN.md`](llm-observability.zh-CN.md)。
