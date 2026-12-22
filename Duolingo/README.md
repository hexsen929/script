# Duolingo Max 解锁增强版

本目录由 `hexsen929/script` 托管，提供两个入口。

- [Reka 原生模块](https://raw.githubusercontent.com/hexsen929/script/main/Duolingo/Duolingo-Max-Reka.rkmod)
- [Loon 插件](https://raw.githubusercontent.com/hexsen929/script/main/Duolingo/Duolingo-Max-Reka.plugin)

原作者是 Takagivegeta。原项目地址为：

- https://github.com/TAKAGIVEGETA/MyScripts/tree/main/lingoDuo
- https://github.com/TAKAGIVEGETA/MyScripts/blob/main/lingoDuo/lingoDuo-enchanced.plugin

适配内容保留原有功能开关。限时挑战和直接通关脚本不再使用会被 Reka 默认判定为 disabled 的 enable=false 外层条件，而是在脚本内部根据开关参数直接放行。三个脚本也改由本仓库托管，便于 Reka 获取并锁定脚本资源。

使用前请在客户端启用对应 Duolingo 域名的 MITM，并自行确认原作者项目的使用条件。
