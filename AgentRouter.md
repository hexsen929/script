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
2. 在插件的“代理指向的策略”中打开“可用策略”，选择直连、节点或策略组。
3. 打开参数设置，分别填写“账号 1 · 账号”和“账号 1 · 密码”；更多账号填入第 2～5 组，不用的两项都留空。
4. 保存后在脚本列表运行“AgentRouter 手动签到”，查看通知及日志。
5. 需要调整时间时，修改“执行时间”；“定时签到”开关仅控制定时任务。

密码框直接粘贴原始密码即可，包括引号、反斜杠、空格和 `#`，无需拼接或转义。

策略使用 Loon 原生插件 `PROXY` 映射，脚本不再指定 `node` 覆盖它，也不会读取旧的手填策略覆盖选择结果。插件包含 `DOMAIN,agentrouter.org,PROXY`，该域名的访问都适用此规则；如修改高级站点地址，需要为新域名另配分流。其他更高优先级的同域名规则可能影响最终路由，可在请求记录中核对命中的规则和实际策略。

## Egern

1. 在模块列表添加上表中的 `AgentRouter.yaml` 远程地址并启用。
2. 打开该模块设置，在环境变量表单中分别填写“账号 1 · 账号”和“账号 1 · 密码”；更多账号填入第 2～5 组。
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
      AGENTROUTER_USERNAME_1: '你的邮箱或登录账号'
      AGENTROUTER_PASSWORD_1: '你的密码'
      AGENTROUTER_VERIFY_LOG: 'true'
```

将这个条目合并进已有的 `modules` 列表，不要重复创建顶层 `modules` 键。

## 多账号与旧版升级

推荐使用 5 组独立输入框，不需要编辑 JSON：

| 输入框 | 示例 |
| --- | --- |
| 账号 1 · 账号 | `user-one` |
| 账号 1 · 密码 | 直接粘贴密码一 |
| 账号 2 · 账号 | `user-two` |
| 账号 2 · 密码 | 直接粘贴密码二 |

可以只填第 1、3、5 组，中间留空。只填账号或只填密码时会提示对应组号，并在发起任何请求前停止；未使用的一组需要将两项都清空。

旧版用户更新插件 / 模块即可，原来的“兼容 · 旧单账号”和“高级 · JSON 多账号”仍可使用。新版脚本地址已加版本参数，以便插件更新时获取新脚本。填写任意一组新的账号和密码后，只处理新表单中的账号，旧配置作为后备保留。

超过 5 个账号时，将 5 组输入框全部清空，再在“高级 · JSON 多账号”中填写数组，例如：

```json
[
  { "name": "账号一", "email": "user-one", "password": "密码一" },
  { "name": "账号二", "account": "user-two#密码二" }
]
```

`email` 填写站点接受的登录账号。仅在使用高级 JSON 配置时，密码中的双引号写成 `\"`，反斜杠写成 `\\`。新表单优先于 JSON 多账号，JSON 多账号优先于旧单账号。无效配置会停止执行并提示。

## 其他参数

| 配置键 | 作用 | 默认值 |
| --- | --- | --- |
| `AGENTROUTER_USERNAME_1`～`5` | 第 1～5 组登录账号 | 空 |
| `AGENTROUTER_PASSWORD_1`～`5` | 对应组的原始密码 | 空 |
| `AGENTROUTER_ACCOUNT` | 单账号，`邮箱#密码` | 空 |
| `AGENTROUTER_ACCOUNTS` | 多账号 JSON 数组 | 空 |
| `AGENTROUTER_BASE_URL` | HTTPS 站点根地址 | `https://agentrouter.org` |
| `AGENTROUTER_POLICY` | Egern 指定节点或策略组；Loon 使用原生策略选择器 | 空 |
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
