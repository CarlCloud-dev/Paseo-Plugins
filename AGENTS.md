# Paseo 插件维护入口

先读 [README.md](README.md) 的插件索引，核对任务要改的目录和运行 ID。每个插件的 `paseo-plugin.json` 定义清单 ID 和兼容版本，`index.client.*` 注册界面，`index.server.*` 注册服务端能力。项目自带的说明、依赖锁文件和许可证随各插件一起维护。

## 常见修改从哪里开始

- 临时聊天的入口在 `paseo-temporary-chat/index.client.tsx`。侧栏、输入区和浮窗布局在 `client/temporary-chat.tsx`，工具栏控件在 `client/composer-controls.tsx`，模型菜单在 `client/model-picker.tsx`。Provider 模式和图标来自 Paseo，逻辑见 `client/providers.ts`。首次发送、上下文和后台 Agent 创建在 `client/conversation.ts`。
- Token 统计的导航在 `token-tally-cn/index.client.tsx` 和 `client/UsageSidebarItem.tsx`。页面显示从 `client/UsageScreen.tsx` 开始，统计从 `server/usageSummary.ts` 开始。生命周期操作使用 ID `token-tally-cn`。
- Claudette 订阅额度和 Claude 图标在 `claudette-usage/index.server.ts` 与 `claude.svg`。Windows 到 Debian 的连接由 Claudette 项目维护。
- Muse Code (Magpie) 的 Provider 行为从 `muse-magpie/server/provider.ts` 开始。Antigravity CLI 的 Provider 和账号解析从 `antigravity-cli/server/provider.ts`、`server/catalog.ts` 和 `server/acp/` 开始。
- 旧版 Claude Local Bridge 的入口在 `claude-local-bridge/index.server.ts`，目前用于查阅历史实现。

## 修改后核对

先用 `paseo plugin ls --host 127.0.0.1:6767` 核对实际加载路径和启用状态。按当前任务授权使用插件已有的检查命令。要应用启用中的本地插件源码，重载对应运行 ID，再核对 `running` 状态并打开相关界面或调用对应功能。服务端报错可用 `paseo plugin logs <运行 ID> --host 127.0.0.1:6767` 定位。

跨客户端的界面修改沿用 Paseo 的主题与组件接口。权限、账号、使用量和历史记录由对应的 Provider 或 daemon 管理，源码改动按任务范围处理。
