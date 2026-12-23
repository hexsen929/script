# Duolingo Max 解锁增强版

原作者为 [Takagivegeta](https://github.com/TAKAGIVEGETA)。上游为 [TAKAGIVEGETA/MyScripts/lingoDuo](https://github.com/TAKAGIVEGETA/MyScripts/tree/main/lingoDuo)，[原插件源码](https://github.com/TAKAGIVEGETA/MyScripts/blob/main/lingoDuo/lingoDuo-enchanced.plugin)保持署名。

- [Reka / Loon 兼容插件](https://raw.githubusercontent.com/hexsen929/script/main/Duolingo/Duolingo-Max-Reka.plugin)
- [Reka 原生模块](https://raw.githubusercontent.com/hexsen929/script/main/Duolingo/Duolingo-Max-Reka.rkmod)

两个入口功能相同，选择一个安装。需要替换旧的上游模块，避免同时处理相同响应。

兼容插件使用三条经典 `http-response` 声明，并通过 `argument=[{参数名}]` 传递参数对象。限时挑战和直接通关的开关在脚本内部判断，默认关闭时原样放行。三个条目均登记为 HTTP 响应脚本，便于 Reka 的模块详情和运行时识别。

上一版仅将功能开关移入脚本，保留了表达式声明，而且没有替换手机上已安装的上游模块。该做法未解决详情页两条“其他类型 / 不支持”的问题。本版同时修正声明格式和两份脚本中位于函数外的 `return`。

全部插件和脚本从本仓库加载。`homepage` 指向本目录，原作者与原始源码地址保留在元数据、注释和本说明中。

可用功能沿用上游，包括 Max、经验加倍、课程关卡解锁、限时挑战时长和部分关卡直接通关。限时挑战和直接通关在参数中开启后才修改响应。
