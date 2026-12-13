# DSH Session Delete

Adds a **Delete session** item to the sidebar session menu of [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness), which otherwise only offers archive and unarchive. Deleting removes the stored session log for good, behind a confirmation dialog.

> Only stored sessions that the running app has **not loaded** can be deleted. Sessions opened since the app started stay in memory for the whole process; quit and reopen DeepSeek Harness, do not reopen the session, then delete it — or use archive instead. This is a limit of the current DSH API (see [Why loaded sessions are refused](#why-loaded-sessions-are-refused)).

## What changed in 2.0

| | 1.x | 2.0 |
|---|---|---|
| Browser ↔ Host transport | Typert Remote + a hand-written `typertRemote`, or a `webServer` `resource` route | An owner-only channel on `ctx.connection.rpc` (`probe` + `delete`) |
| Runtime dependencies | Vendored `@deepseek-ai/cordis@4.1.0` and `dsh-typert-protocol@0.2.2-rc.5` | None — the Host half imports only `node:fs/promises` and `node:path` |
| Loaded sessions | Deleted anyway (row returned, later writes broke) | Refused before the confirmation, with an explanation |
| List refresh | `handleRemoved()` plus a full `connection.reconnect()` | The Host's own `api-session/removed` event; the row drops in place |
| Non-JSONL backends | Guessed a path and reported success | Refused: nothing is silently left behind |
| Confirmation | Native `window.confirm` / `alert` | A DSH-styled dialog with a preflight check, pending state, and inline error |
| Versioned entry files | `index.runtime-1.0.8.js` style, to dodge the ESM cache | Plain `index.js` / `client.js`; restart the app after an edit |
| Version gate | None | `engines.dsh: ^0.3.0-rc.1` |

## What it does

- **Delete session** at the end of the session menu, with a trash icon and danger color
- A DSH-styled confirmation dialog with a pending state and an inline error
- The Host probes the session first, so a session that cannot be deleted explains why **before** asking for confirmation
- Deletes the session directory, then clears the archive and pin sets
- Emits the Host's own `api-session/removed` notification, so the row leaves the list in place — no reconnect, no page reload
- A success toast after deletion
- Owner-only: the RPC channel rejects any non-owner peer

## Limits

- **Loaded sessions are refused.** DSH keeps every opened session's Agent and write handle for the process lifetime. If its log were removed anyway, the session would still be listed and its writes would either fail (already materialized) or recreate the directory (not yet materialized). Archives are the graceful answer; a real fix needs an upstream delete/release API.
- **JSONL persistence only.** The bundled `dsh-session-persistence-sqlite` backend has no per-session directory; the plugin detects that and refuses rather than reporting a false success.
- **One Host per profile.** The plugin assumes the usual desktop setup; it does not coordinate with a second Host process holding the same profile.
- Shared attachments, the logs of subagent conversations, and the regenerable projection cache in `storages/session_projcache` are left alone.
- The workspace record's `sessionIds` keeps the deleted id: no public API removes it. The list filters it because the summary is gone; the Host may log a missing header at the next start.
- Only English and Chinese UI strings ship; other DSH locales fall back to English.

## Install

**From GitHub:**

```bash
git clone https://github.com/LuckyXYJ/dsh-session-delete.git
```

Then in DeepSeek Harness open **Plugins** and add the cloned `dsh-session-delete` directory as a local plugin.

**From a local checkout:** open **Plugins** and add this directory.

There are no runtime dependencies, so no `node_modules` install is needed. After the first install or any edit to `index.js`, **quit and reopen** DeepSeek Harness: the Host half is an ES module cached per process, so reloading the page does not pick up a new copy.

Upgrading from 1.x: this package keeps the same `@local/session-delete` name, so the existing profile entry updates in place — restart the app to load 2.0. No old and new copy will both appear.

## Verify

- `node --check index.js`, `node --check client.js`
- Open an old session, then try to delete it: the dialog explains that it is still loaded, its log is untouched
- Restart without opening a session, delete it: confirm, the row disappears at once, `~/.dsh/sessions/<project>/<sessionId>/` is gone, and it stays gone after a restart
- Delete an archived or pinned session: its id disappears from `archivedSessionIds` / `pinnedSessionIds` in `storages/workspace.json`

## Why loaded sessions are refused

`sessionPersistence` offers only `create` / `open` / `flush` / `stat` / `list` — no delete. Worse, the Host's session list is `persistence.list()` **plus** `ctx.sessions.list()`, and `ApiSessionAgentController.resumeObserved` discards the returned `AgentHandle`, so nothing ever disposes a session opened in this run. A plugin cannot release one. Removing the log underneath it produces exactly the inconsistent states above, which is why this plugin refuses.

The only sound deletion is an unloaded, JSONL-backed session. For loaded sessions, ask upstream for a `SessionPersistence.remove(id)` or a way to release a live Session.

## Structure

- `index.js` — Host half: an owner-only channel on `ctx.connection.rpc` with `probe` and `delete` endpoints
- `client.js` — Client half: the session menu item, the confirmation dialog in `shell.overlay`, and locale dictionaries
- `cordis.patch.yml` — inserts the Loader row
- `locale/*.json`, `icon.svg` — plugin-page metadata

The Host half imports no `@deepseek-ai/*` package, so it does not carry a second copy of Cordis or the Typert protocol that could drift from the running DSH. Calls travel over the page's existing authenticated Connection as POST + JSON, fenced by the Host/Origin policy and then checked explicitly for `peer.principal.kind === 'owner'`.

---

# 删除会话

为 DeepSeek Harness 的侧栏会话菜单增加**删除会话**：DSH 只提供归档与取消归档，本插件在确认对话框之后永久删除本机会话日志。

> 只能删除当前运行**未加载**的已存储会话。DSH 启动后打开过的会话会在整个进程生命周期内保留在内存中；请完全退出并重新打开 DeepSeek Harness、期间不要打开该会话，再执行删除，或改用归档。这是当前 DSH API 的限制（见下文）。

## 2.0 改了什么

| | 1.x | 2.0 |
|---|---|---|
| 浏览器 ↔ Host 传输 | Typert Remote + 手写 `typertRemote`，或 `webServer` 的 `resource` 路由 | `ctx.connection.rpc` 上的 owner-only 通道（`probe` + `delete`） |
| 运行时依赖 | 自带 `@deepseek-ai/cordis@4.1.0`、`dsh-typert-protocol@0.2.2-rc.5` | 无：Host 半只导入 `node:fs/promises` 与 `node:path` |
| 已加载会话 | 照删（列表又出现，后续写入损坏） | 在确认之前拒绝并说明原因 |
| 列表刷新 | `handleRemoved()` + 整页 `connection.reconnect()` | Host 自己的 `api-session/removed` 事件，行就地移除 |
| 非 JSONL 后端 | 猜路径并报告成功 | 明确拒绝，不留假成功 |
| 确认交互 | 原生 `window.confirm` / `alert` | DSH 风格对话框：预检、进行中状态、行内错误 |
| 版本化入口文件 | `index.runtime-1.0.8.js` 这类命名，用来绕过 ESM 缓存 | 普通 `index.js` / `client.js`；改完重启应用即可 |
| 版本闸门 | 无 | `engines.dsh: ^0.3.0-rc.1` |

## 功能

- 会话菜单末尾的「删除会话」，垃圾桶图标 + 危险色
- 使用 DSH 风格的确认对话框，带进行中状态与行内错误
- 删除前先由 Host 探测：无法删除的会话会在**确认之前**说明原因
- 删除会话目录，并清除归档 / 置顶索引中的残留记录
- 复用 Host 自己的 `api-session/removed` 通知，列表就地移除该行，不重连、不刷新页面
- 删除成功后显示提示
- 仅 Host 所有者可用，非所有者 Peer 会被拒绝

## 限制

- **已加载会话拒绝删除**：DSH 会让打开过的会话及其写句柄常驻内存；若强行删除日志，会话仍留在列表里，后续写入要么失败（已落盘），要么把目录重新创建出来（未落盘）。正确做法是归档；彻底支持需要上游提供删除/释放接口。
- **仅支持 JSONL 存储后端**：`dsh-session-persistence-sqlite` 没有按会话的目录，插件会识别并拒绝，而不是假装成功。
- **假定同一 profile 只运行一个 Host 进程**（桌面端默认如此），不与第二个 Host 协同。
- 不删除跨会话共享的附件、子代理会话日志，以及可再生的投影缓存 `storages/session_projcache`。
- 工作区记录里的 `sessionIds` 仍保留已删除的 id：没有公开 API 可以移除它。列表因摘要缺失而不再显示该行；Host 下次启动可能记录一条 header 缺失日志。
- 界面文案只有中英文，其他 DSH 语言回退到英文。

## 安装

**从 GitHub 安装：**

```bash
git clone https://github.com/LuckyXYJ/dsh-session-delete.git
```

然后在 DeepSeek Harness 的 **Plugins** 中添加克隆得到的 `dsh-session-delete` 目录。

**从本地目录安装：** 在 **Plugins** 中添加本目录。

本插件没有运行时依赖，无需安装 `node_modules`。首次安装或修改 `index.js` 后，请**完整退出并重新打开** DeepSeek Harness：Host 半是 ESM 模块，进程内会缓存旧文件，只重载页面不会换代码。

从 1.x 升级：包名仍然是 `@local/session-delete`，profile 中的安装条目会原地更新——重启应用即可加载 2.0，不会出现新旧两份。

## 验证

- `node --check index.js`、`node --check client.js`
- 打开一个旧会话再删除：对话框说明其仍被加载，日志原样保留
- 重启后不打开某会话直接删除：确认后该行立即消失，`~/.dsh/sessions/<project>/<sessionId>/` 被删除，重启后不再出现
- 删除已归档 / 已置顶会话：`storages/workspace.json` 的 `archivedSessionIds`、`pinnedSessionIds` 不再包含该 id

## 为什么拒绝已加载会话

`sessionPersistence` 只有 `create` / `open` / `flush` / `stat` / `list`，没有 delete；而 Host 的会话列表是 `persistence.list()` **加上** `ctx.sessions.list()`，且 `ApiSessionAgentController.resumeObserved` 直接丢弃了 `AgentHandle`，所以本次运行打开过的会话永远不会被释放，插件也无从释放。在它下面删日志只会留下上述坏状态，因此直接拒绝。

安全的删除对象只有「未加载 + JSONL 后端」的会话。要支持已加载会话，需要上游提供 `SessionPersistence.remove(id)` 或释放活动会话的入口。

## 结构

- `index.js`：Host 半，在 `ctx.connection.rpc` 上提供 `probe` 与 `delete` 端点，仅所有者可用
- `client.js`：Client 半，会话菜单项、`shell.overlay` 中的确认对话框、本地化字典
- `cordis.patch.yml`：插入 Loader 行
- `locale/*.json`、`icon.svg`：插件页元数据

Host 半不导入任何 `@deepseek-ai/*` 包，因此不会在进程里多带一份可能与运行版本漂移的 Cordis / Typert 协议副本；调用走页面已有的认证连接，以 POST + JSON 传输，先经 Host/Origin 策略校验，再显式检查 `peer.principal.kind === 'owner'`。
