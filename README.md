# DSH Session Delete

为 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) 增加永久删除会话的本地插件。

DSH 内置界面只提供归档和取消归档。该插件会在会话的更多操作菜单末尾新增“删除会话”，用于删除不再需要的本地会话记录。

## 功能

- 在会话更多菜单中提供带垃圾桶图标的“删除会话”操作
- 删除前要求二次确认
- 只允许删除已经归档且不活动的会话
- 删除会话的持久化日志目录，并从 DSH 的归档索引移除记录
- 删除后自动刷新界面

## 重要说明

删除不可恢复。请先确认不再需要该会话的记录、附件引用或上下文。

为了避免删掉仍可能写入的会话，插件会拒绝删除：

- 未归档的会话
- 仍有活动实例的会话

## 安装

### 从 GitHub 安装

在终端执行：

```bash
git clone https://github.com/LuckyXYJ/dsh-session-delete.git
```

然后在 DeepSeek Harness 中打开 **Plugins**，选择添加本地插件目录，并选择克隆得到的 `dsh-session-delete` 目录。

### 从本地目录安装

如果已经下载或修改了插件源码，也可以在 **Plugins** 中直接添加该目录。

插件依赖会由 DSH 的插件管理器自动安装。安装或更新客户端代码后，请完整退出并重新打开 DeepSeek Harness，使新的菜单代码加载。

## 使用

1. 在侧栏中找到要移除的会话。
2. 先选择“归档会话”。
3. 打开该会话的更多操作菜单。
4. 在菜单最下方选择“删除会话”。
5. 在确认对话框中确认永久删除。

## 开发

```bash
pnpm install
node --check index.js
node --check client.js
```

插件由 Host 端的删除逻辑和 Client 端的菜单扩展组成：

- `index.js`：验证会话状态、关闭持久化写入句柄并删除会话存储目录。
- `client.js`：在 DSH 会话菜单中注册删除操作。
- `cordis.patch.yml`：将插件接入 DSH 的 Cordis 配置。

## 许可证

未单独声明许可证。使用或再发布前，请根据你的需求补充许可证文件。
