# 删除会话（session-delete）

在侧边栏的会话行上点右键，选择 **删除会话…**，确认后永久删除该会话。

DeepSeek Harness plugin: right-click a session in the sidebar to permanently delete it and its DSH-owned files.

## 安装

需要 DSH `^0.4.0-rc.1`。

在 DSH 的插件页添加插件并粘贴：

```text
github:Eanrach/dsh-session-delete
```

或在终端运行：

```sh
dsh plugin --profile desktop add github:Eanrach/dsh-session-delete
```

把 `desktop` 换成你的 profile 名。安装后重启一次 DeepSeek Harness，让插件在会话被打开前注册右键菜单并开始捕获 Agent 句柄。

## 会删除什么

确认后，DSH 的正式删除流程（`ctx.workspaceRegistry.deleteSession(sessionId)`）会：

- 删除该会话的对话记录与会话文件
- 一并删除由它创建的子代理和侧边对话后代（`parentSession` 链上 `origin` 为 `subagent` 或 `side` 的会话）；普通 fork、`rewind` 子会话不在此列
- 清除该会话（及被一并删除的后代）的工作区归属、置顶和归档状态

插件另外清理官方删除流程不负责的数据：

- 该会话（及被一并删除的后代）的投影缓存（标题等缓存信息）
- 该会话（及被一并删除的后代）的 `dsh-workspace-mover` 迁移备份（`workspace-mover/backups/<id>.*`，若存在）

**不会**删除：工作区文件夹里的文件、DSH 共享附件库（`attachments/v1`），以及 `workspace-mover` 的回收站条目。

## 删除流程

1. 在侧边栏会话上点右键。
2. 在“归档”之前点 **删除会话…**。
3. 弹出确认框，列出将删除的内容与大小。由它创建的子代理/侧边对话会话会显示数量；有迁移备份时会单独列出其大小；会话仍在运行时提示会先停止运行中的工作。
4. 点 **永久删除**。成功后出现提示，会话从侧边栏消失；如果删除的是当前打开的会话，主区域会清空。

确认框打开时，按 Esc、点遮罩或点“取消”都会关闭对话框且不做任何修改。“永久删除”执行时不能取消。

如果预览或删除失败，对话框会保持打开并显示原因；可以关闭对话框，或用“重试”重新检查后再次确认。

## 不能删除的情况

- **子代理会话且创建者仍存在**：删除创建它的会话时，它会一并被删除。
- **存储后端不支持删除**（`capabilities().delete` 为 `false`）：无法通过本插件删除。
- **其他运行时拒绝**：例如会话被另一个进程占用写锁、停止/释放超时，或删除过程部分失败。对话框显示原因，可以重试。

## 实现说明

- Host 端通过 `/session-delete` RPC 通道提供 `preview` 和 `delete` 两个端点。`preview` 只读取 `sessionPersistence.stat/list` 等数据，不改动任何状态。
- Host 端直接调用 `ctx.workspaceRegistry.deleteSession(sessionId)`，由 DSH 负责：计算删除集合（含子代理与侧边对话后代）、派发 `workspace/session-stop`、取得每个成员的删除写锁、删除持久化历史、更新 Workspace 归属/归档/置顶，并派发 `workspace/session-deleted`。
- DSH 0.4.0-rc.1 的普通 `workspace/session-stop` 监听只取消正在运行的回合（`dsh-agent/src/archive-admission.ts`），不会 dispose 由 SessionController 通过 `agents.create/resume` 创建的 AgentHandle；写句柄仍在时 `deleteSession` 会在取得写锁时抛 `SessionAlreadyOwnedError`（本插件显示“此会话正忙或仍被占用”）。插件会捕获 `agents.create` / `resume` / `createFromData` 返回的句柄，在 `workspace/session-stop` 时按会话集合 dispose 这些 Agent（dispose 是幂等的），让官方流程继续。句柄表放在进程全局，普通热重载后仍保留；从旧版本升级或首次安装时需重启一次 DSH，启动时才会捕获之前已经存活的 Agent。
- **旧版本遗留的悬空工作区成员（v1.1.2 处理）**：此前中断的删除可能在 Workspace 记录、归档集合或置顶集合中留下已不存在的会话 id。插件在调用 `deleteSession()` 前先剔除不在会话头索引中的成员 id，并把它们从归档/置顶集合中移除。删除成功后再确认这些成员既不在 live `sessions` 中、`sessionPersistence.stat()` 也查不到，随后清理它们的投影缓存和迁移备份；这些悬空 id 会在下一次删除时一并清掉。
- **关于 `path` 字段**：DSH 0.4.0-rc.2 的存储层按 schema 解析记录时会剥掉未声明的 `path` 键，它不会进入内存中的 Workspace 表。历史 `workspace.json` 的原始文本可能仍保留该键（未重写的记录会原样留在磁盘上），但不影响运行中的注册表；插件保留对内存记录中 `path` 的防御性剥离。
- 插件还清理投影缓存条目和 `workspace-mover` 迁移备份。若删除部分失败且错误带有 `remainingSessionIds`，插件也会清理已确认删除的成员。
- 清理由 `session/disposed` 而来的 `api-session/removed` 由会话控制器负责；对冷会话（没有 live 句柄被释放），插件补发同样的 `api-session/removed` 事件，使侧边栏无需刷新即可移除该行。
- 只删除文件名严格匹配 `<会话 id>.<时间戳>.<十六进制指纹>.<扩展名>` 的 `workspace-mover` 备份；其他会话的备份不会受影响。
- 需要 DSH `^0.4.0-rc.1`。v1.1.2 使用 0.4 的 `WorkspaceRegistry.deleteSession` 官方删除 API；不直接删除会话目录。

## 验证

- 共 17 项进程内测试通过，其中 14 项覆盖 Host 逻辑（真实临时文件与模拟服务）：包括级联删除集、预览、运行中会话、子代理限制、能力不支持、Registry 错误映射、部分失败后的清理、会话移除事件、句柄释放（含“未捕获句柄时会 busy”的回归测试）、悬空成员清理与 `path` 字段的防御性剥离、热重载后句柄保留与并发保护。
- Client 注册、清单元数据、图标资源和中英文案键一致性由测试覆盖。
- 由于本环境没有浏览器控制，未对渲染后的界面做截图或点击验收。

## 许可

MIT
