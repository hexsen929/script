# AgentRouter 自动签到

基于 [ddgksf2013 原脚本](https://github.com/ddgksf2013/Scripts/blob/203e38b7b8dd1082ececbd17de3aeb587ac2826c/agentrouter_checkin.js) 适配。通过账号密码登录触发站点签到，再查询额度和当天签到日志。支持单账号、多账号、定时运行和通知，无需 MITM、抓包或安装证书。

## 导入地址

| 客户端 | 插件 / 模块 | 使用的脚本 |
| --- | --- | --- |
| Loon 3.5.1 (983)+ | [AgentRouter.plugin](https://raw.githubusercontent.com/hexsen929/script/main/AgentRouter.plugin) | [agentrouter_checkin.js](https://raw.githubusercontent.com/hexsen929/script/main/agentrouter_checkin.js) |
| Egern，支持原生 `ctx` API 的版本 | [AgentRouter.yaml](https://raw.githubusercontent.com/hexsen929/script/main/AgentRouter.yaml) | [agentrouter_checkin.egern.js](https://raw.githubusercontent.com/hexsen929/script/main/agentrouter_checkin.egern.js) |

默认每天**设备本地时间 09:00** 执行，可在设置中修改 Cron。首次配置后请手动运行一次并查看通知。

## Loon

1. 在插件列表添加上表中的 `AgentRouter.plugin` 远程地址并启用。
2. 打开该插件的参数设置，在“单账号”填写 `邮箱#密码` 并保存；使用站点登录页接受的账号名也可以。
3. 在脚本列表运行“AgentRouter 手动签到”，查看通知及日志。
4. 需要调整时间时，修改“执行时间”；“定时签到”开关仅控制定时任务。

插件使用对象参数传递配置，密码中的引号、逗号、`&`、`=`、`#` 不需要 URL 编码。单账号只按第一个 `#` 分隔，密码内容原样保留。

## Egern

1. 在模块列表添加上表中的 `AgentRouter.yaml` 远程地址并启用。
2. 打开该模块设置，在环境变量表单的“单账号”填写 `邮箱#密码` 并保存。
3. 在脚本列表找到“AgentRouter 自动签到”，手动执行一次并检查通知。
4. 执行时间使用模块参数 `CRON`，默认 `0 9 * * *`。

模块调用 Egern 原生 `ctx.http`、`ctx.env`、`ctx.storage` 和 `ctx.notify`。如果客户端不支持这些 API 或看不到环境变量表单，请先更新 Egern。也可以在主配置中直接设置模块环境变量：

```yaml
modules:
  - url: https://raw.githubusercontent.com/hexsen929/script/main/AgentRouter.yaml
    enabled: true
    compat_arguments:
      CRON: '0 9 * * *'
    env:
      AGENTROUTER_ACCOUNT: '你的邮箱#你的密码'
      AGENTROUTER_VERIFY_LOG: 'true'
```

将这个条目合并进已有的 `modules` 列表，不要重复创建顶层 `modules` 键。

## 多账号与其他参数

在“多账号 JSON”中填写数组，例如：

```json
[
  { "name": "账号一", "email": "user-one", "password": "密码一" },
  { "name": "账号二", "account": "user-two#密码二" }
]
```

`email` 填写站点接受的登录账号。JSON 格式的密码中，双引号写成 `\"`，反斜杠写成 `\\`。多账号优先于单账号；切回单账号时清空多账号字段。无效配置会停止执行并提示，不会悄悄跳过错误的账号。

| 配置键 | 作用 | 默认值 |
| --- | --- | --- |
| `AGENTROUTER_ACCOUNT` | 单账号，`邮箱#密码` | 空 |
| `AGENTROUTER_ACCOUNTS` | 多账号 JSON 数组 | 空 |
| `AGENTROUTER_BASE_URL` | HTTPS 站点根地址 | `https://agentrouter.org` |
| `AGENTROUTER_POLICY` | 指定节点或策略组，留空按当前规则 | 空 |
| `AGENTROUTER_TIMEOUT` | 每次请求超时秒数，最大 60 秒 | `20` |
| `AGENTROUTER_VERIFY_LOG` | 核验当天签到记录 | `true` |

配置优先级为插件参数 / Egern 环境变量、原有同名持久化配置、脚本内 `CONFIG`。显式填写插件账号后，旧的持久化多账号不会覆盖它。需要彻底停用任务时，请关闭插件或模块。

账号在本次运行中依次处理，每个账号独立携带 Cookie。脚本执行上限为 600 秒；接近时间限制时会把尚未处理的账号标为待确认，此时请拆分账号运行。

## 如何判断结果

- ✅ 签到成功：服务端返回已签到，且核验到设备本地当天的签到日志。
- 🟡 今日已签到：本次登录未返回新增签到，但已查到今天的签到日志。
- ⚠️ 待确认：登录成功，但没有确认今天的签到；不会计入成功。请查看站点或日志。
- ❌ 失败：账号配置、登录、网络、超时、HTTP 状态或响应格式有误。

关闭日志核验后，成功仅表示服务端返回 `checked_in=true`。日期按设备时区判断；站点采用不同签到日界线时，可能出现待确认。日志接口默认读取最近 20 条记录，记录不足时同样提示待确认。

WAF / 验证码拦截会作为失败报告，脚本不会处理网页挑战。Loon 和 Egern 原生版均检查 TLS 证书并拒绝自动重定向。个人账号密码只需填写在设备设置中，不要提交到公开仓库或公开配置订阅。

## 维护与验证

Loon 脚本是源文件，Egern 脚本由同一份核心代码生成，避免两端逻辑不同步：

```sh
node scripts/build-agentrouter.mjs
node scripts/build-agentrouter.mjs --check
node --check agentrouter_checkin.js
node --input-type=module --check < agentrouter_checkin.egern.js
node --test tests/agentrouter.test.mjs
```

测试模拟客户端 API，覆盖参数、请求格式、Cookie 隔离、超时、通知和签到结果判断。尚未进行手机真机导入和真实账号签到验收；首次使用应以客户端通知及网站实际记录为准。

接口依据：[Loon 插件文档](https://nsloon.app/docs/Plugin/)、[Loon Script API](https://nsloon.app/docs/Script/script_api/)、[Egern JavaScript API](https://egernapp.com/docs/javascript-api/)、[Egern 模块配置](https://egernapp.com/docs/configuration/modules/)。
