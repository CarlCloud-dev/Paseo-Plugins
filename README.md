# Paseo 插件

这里收录自研和修改过的 Paseo 插件。每个子目录都是一个独立的插件项目。下表的启用状态记录整理时的本机配置，其他主机以实际安装结果为准。给维护 agent 的说明见 [AGENTS.md](AGENTS.md)。

| 目录和运行 ID | 用途 | 源码入口 | 当前状态 |
| --- | --- | --- | --- |
| [paseo-temporary-chat](paseo-temporary-chat/) | 工作区右侧的临时聊天 | [面板注册](paseo-temporary-chat/index.client.tsx) · [聊天界面](paseo-temporary-chat/client/temporary-chat.tsx) · [会话创建](paseo-temporary-chat/client/conversation.ts) | 启用 |
| [token-tally-cn](token-tally-cn/) | 中文 Token 用量、缓存和额度统计 | [菜单和界面注册](token-tally-cn/index.client.tsx) · [统计服务入口](token-tally-cn/index.server.ts) · [用量聚合](token-tally-cn/server/usageSummary.ts) | 启用 |
| [claudette-usage](claudette-usage/) | 通过 Claudette 查询 Claude 订阅用量 | [额度查询和解析](claudette-usage/index.server.ts) · [Claude 图标](claudette-usage/claude.svg) | 启用 |
| [muse-magpie](muse-magpie/) | Paseo 的 Muse Code (Magpie) Provider | [Provider 注册](muse-magpie/index.server.ts) · [Provider 实现](muse-magpie/server/provider.ts) · [用量处理](muse-magpie/server/usage.ts) | 启用 |
| [antigravity-cli](antigravity-cli/) | Antigravity CLI 的本地修改版 | [客户端入口](antigravity-cli/index.client.tsx) · [服务端入口](antigravity-cli/index.server.ts) · [模型发现](antigravity-cli/server/catalog.ts) · [Magpie 集成](antigravity-cli/server/magpie.ts) | 停用 |
| [claude-local-bridge](claude-local-bridge/) | 旧版 Claude Local Bridge 的 Paseo Provider | [服务端入口](claude-local-bridge/index.server.ts) · [原说明](claude-local-bridge/OVERVIEW.md) | 历史源码 |

## 本机使用

```powershell
paseo plugin ls --host 127.0.0.1:6767
paseo plugin reload paseo-temporary-chat --host 127.0.0.1:6767
paseo plugin logs paseo-temporary-chat --host 127.0.0.1:6767
```

重载其他启用的插件时，替换上面的运行 ID。从 Paseo 的本机菜单或 Provider 设置复验对应功能。

`token-tally-cn` 的清单 ID 是 `token-tally`。本机生命周期命令使用运行 ID `token-tally-cn`。如果在另一台机器从此目录安装，并希望继续用同一个 ID，安装时传入 `--id token-tally-cn`。

## 依赖和原项目

- `claudette-usage` 依赖本机 [Claudette Windows](https://github.com/CarlCloud-dev/Claudette-Windows) 及其 [Paseo Provider 配置](https://github.com/CarlCloud-dev/Claudette-Windows/blob/windows-native/docs/windows-native.md#paseo-provider)。本机开发环境的 `integrations\paseo-usage` 通过目录联接复用这里的源码。
- `antigravity-cli` 的本地源码以 npm 发布的 `0.13.1` 为基础。已有停用注册通过旧安装目录联接到这里。Paseo 当前使用的 `antigravity` Provider 与此插件是两个独立条目。 [上游项目](https://github.com/lefos13/paseo-plugin-antigravity-cli)
- `claude-local-bridge` 保留旧实现供参考。旧项目中的 `paseo-plugin` 目录联接到本目录。
- `token-tally-cn` 是 Token Tally 的本地汉化和 Token 优先展示版本，原项目的许可证及第三方声明随源码保留。 [Token Tally 上游项目](https://github.com/matchy233/paseo-token-tally)

Paseo 的账号、运行状态和会话数据由各自的应用目录管理。仓库保留各插件的依赖清单、已有锁文件、许可证和第三方声明。开发时从对应的插件子目录开始，按需安装依赖。
