# Claude Local Bridge

在 Windows Paseo 工作区内操作运行于自用 Debian 主机的 Claude Code。Windows 上的工具负责当前工作区的文件读写、搜索及可选的 PowerShell。Paseo 附加的 MCP 服务器由 Windows 端连接。

插件运行在 Windows Paseo 主机上，使用已安装的 Claude Local Bridge、Node.js 和 Bridge 配置中的 SSH 连接。Windows 项目目录由 Paseo 提供，Debian 普通用户保留官方 Claude Code 登录。读取工作区外指定的图片、文件变更、终端命令和外部 MCP 调用由客户端逐次确认。

会话内容通过 SSH 交给 Debian 的 Claude Code，模型请求由该进程发出。Bridge 记录少量文本供 ACP 客户端重开时显示，原始会话由 Debian Claude Code 保存。
