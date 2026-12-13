# Safari Google Fix

把 Safari 发往 `google.cn` 或 `www.google.cn` 的 `/search` 请求透明改写到 `https://www.google.com/search`，并保留搜索路径后的内容，包括查询参数。只匹配 HTTPS 搜索请求，不更改其他 Google 页面。Egern 配置省略 `status_code`，与原设置一样采用透明转发，不向浏览器返回 3xx 重定向。

## Loon

在 Loon 中添加插件：

`https://raw.githubusercontent.com/hexsen929/script/main/SafariGoogleFix/SafariGoogleFix.plugin`

然后在 Loon 中开启 HTTPS 解密（MitM），安装并信任 Loon 证书。插件会自动声明需要解密的两个 Google 中国域名。

## Egern

在 Egern 中添加模块：

`https://raw.githubusercontent.com/hexsen929/script/main/SafariGoogleFix/SafariGoogleFix.yaml`

开启 MITM 并安装、信任 Egern CA 证书。模块中的 `mitm.hostnames` 会声明需要解密的域名。

## 测试范围

此配置仅处理 HTTPS 的 `/search` 路径。例如请求 `https://www.google.cn/search?q=test` 时，客户端会透明地向 `https://www.google.com/search?q=test` 发起请求。其他主机、路径和 Google 页面不受影响。配置依据 Loon 插件 Rewrite 和 Egern URL Rewrite 的官方语法编写；需在目标客户端中启用模块及 HTTPS 解密后生效。

- [Loon 插件文档](https://nsloon.app/docs/Plugin/)
- [Loon Rewrite 文档](https://nsloon.app/docs/Rewrite/rewrite_v2)
- [Egern 模块文档](https://egernapp.com/docs/configuration/modules/)
- [Egern URL Rewrite 文档](https://egernapp.com/docs/configuration/url_rewrites/)
