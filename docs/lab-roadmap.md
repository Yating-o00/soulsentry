# 开发路线图

授权成员登录心栈网页版后，从侧栏进入「开发路线图」，也可以打开 `/labroadmap`。手机网页版从首页左上角打开侧栏。页面显示最近一次导入的快照，支持按批次查看、跳转到前置任务、展开场景和验收条件。审批和评论仍留在实验室。

## 服务端配置

后端和管理命令使用同一服务账号、数据库和私有目录。可设置绝对路径 `LAB_ROADMAP_DIR`，默认使用 `SHARED_DIR` 下的 `lab-roadmap`，常规部署对应 `/opt/soulsentry/shared/lab-roadmap`。确保目录仅限后端服务账号读写，禁止通过静态站点、上传目录、版本库或发布包分发。多实例使用同一个支持原子重命名的共享目录。

在部署的 backend 目录运行以下命令。输入文件均由操作者在代码仓库外准备，账号文件只含一个已确认归属、已注册的邮箱。导入只更新路线图，不改变成员权限。

```sh
node scripts/lab-roadmap.js import < "$PRIVATE_DIR/roadmap.json"
node scripts/lab-roadmap.js grant < "$PRIVATE_DIR/member.txt"
```

邮箱须与已核实的账号完全匹配，区分大小写。若存在仅大小写不同的多个账号、邮箱含非 ASCII 字符或找不到精确匹配，命令会拒绝写入。此时核实账号归属及内部 ID 后，可用仅含该 ID 的私有文件运行 `node scripts/lab-roadmap.js grant --by-id < "$PRIVATE_DIR/member-id.txt"`，撤权时同样使用 `revoke --by-id`。授权会将现有用户的内部 ID 记录在私有目录中。上线日志协作者、管理员和其他用户默认都不能查看。授权后刷新页面重新获取账号信息。撤权时使用该账号当前邮箱运行 `node scripts/lab-roadmap.js revoke < "$PRIVATE_DIR/member.txt"`。服务端从下一次读取起拒绝访问，已经打开的页面在刷新或切回标签时重新验证。已看过的内容无法远程收回。

## 数据和验收

实验室按 [快照定义](../backend/src/services/labRoadmap.js) 导出版本 1 的 JSON。仅包含更新时间和任务字段，禁止在这些字段中填写敏感内容。导入前检查字段、编号与依赖关系，失败时保留上次有效文件。客户端仅通过带登录凭据的 `GET /api/admin/lab-roadmap` 获取快照。未登录返回 401，未授权返回 403，已授权但数据不可用时返回 503。

使用 Node 22.13 或更高版本，在 backend 目录生成 Prisma Client 后运行 `node --test src/routes/labRoadmap.test.js`。部署后使用已授权与未授权的账号分别确认侧栏、直达链接和接口。若需回退，可先撤销权限再回退提交，无数据库迁移。私有目录独立于发布目录，回退代码不会删除快照或撤销授权记录。
