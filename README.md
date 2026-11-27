# Glimpse

在手机上浏览电脑里的照片和视频。不导入、不上传、不复制——电脑上开着服务，手机连同一个 Wi-Fi，浏览器打开就能看。

- 一个媒体根目录，递归扫描下面所有图片和视频；缩略图按日期（或文件夹）铺成一面墙，点开全屏，左右滑、双指放大。
- 视频在线播放、拖动进度、记住播放位置。
- 长按照片盖上红色 KILL，移入 macOS 废纸篓，可撤销。
- 删除以外不改动任何原文件。
- **只在你信任的家里 WiFi 或手机热点可用；全程 HTTPS；密码登录。**

> 完整的安装、CA 信任、网络切换、维护与排障见 [docs/安全使用教程.md](docs/安全使用教程.md)。

## 需要

- macOS（图片缩略图用系统自带的 `sips`；装了 ImageMagick 方向与 HEIC 更稳）
- 视频缩略图和封面需要 ffmpeg（`brew install ffmpeg`）
- Node.js 22+
- 首次安全设置用系统自带的 `openssl`

## 启动（开发）

```bash
npm install
```

把照片、视频所在的**一个**根目录写进 `.env.local`，它会被递归扫描：

```dotenv
GLIMPSE_ROOT=/Volumes/PhotoArchive
```

旧的 `GLIMPSE_ROOTS`（冒号分隔多个目录）仍然兼容，但新配置建议只用一个目录。

> 本工作区里的 `.env.local` 目前指向 `.impeccable/sample-media` 的演示素材；第一次正式使用，把 `GLIMPSE_ROOT` 换成你自己的文件夹并重启即可。

```bash
npm run dev
```

开发模式只监听 `127.0.0.1:3000`，**不暴露到局域网、不启用登录**，适合在电脑上改界面：浏览器打开 `http://127.0.0.1:3000`。要用手机正式访问，按下面的“首次安全设置”走 HTTPS。

## 首次安全设置（正式使用，只做一次）

以下命令都在项目目录执行。

```bash
# 1. 设置访问密码（至少 12 位），生成会话密钥，写入 .env.local（权限 600）
./scripts/secure-setup.sh

# 2. 生成本地 CA 和服务器证书（存在 ~/Library/Application Support/Glimpse/tls）
./scripts/setup-tls.sh

# 3. 把 CA 导出到桌面，AirDrop 到 iPhone 安装并信任
./scripts/export-ca.sh
```

**iPhone 安装 CA：**

1. AirDrop（或邮件）把 `glimpse-ca.crt` 发到 iPhone。
2. 设置 → 通用 → VPN 与设备管理 → 安装描述文件。
3. 设置 → 通用 → 关于本机 → 证书信任设置 → 打开 **Glimpse Local CA**。

然后教 Glimpse 认识你的两个网络（**必须在对应网络下各跑一次**）：

```bash
# 连在家里 WiFi 时
./scripts/trust-network.sh home

# 连在手机热点时
./scripts/trust-network.sh hotspot
```

最后构建并用 LaunchAgent 常驻：

```bash
./scripts/install-launchd.sh
```

手机打开 **`https://<LocalHostName>.local:3443`**（本机是 `https://jin.local:3443`）。
第一次进入会要求输入密码；登录后 30 天内免登录，可在“文件夹”抽屉底部退出。

> 只有同时满足“**可信网络 + 正确密码**”才能拿到数据；其他网络、其他设备、其他网段一律 403。

### 为什么要装 CA

只用自签名证书，iOS 每次都会弹“不安全”，而且无法可靠防住同一局域网里的中间人。装一个只属于你 Mac 的本地 CA 后：

- Safari 显示正常锁标、无警告；
- 即使有人在同一个 WiFi 抓包，也只能看到 TLS 密文；
- 换 IP 时只重签服务器证书，手机不用重装 CA。

### “只在这两个网络可用”是怎么判定的

macOS 默认不把 WiFi SSID 暴露给后台进程，所以 Glimpse 不用 SSID，而是学习**网络指纹**：

- 接收请求的网卡、本机子网、网关 IP、网关 MAC；
- 只有这四项与 `networks.json` 里记录的某条可信网络匹配，且手机 IP 在当前子网内，才放行。

换路由器、热点 MAC 轮换导致被 403 时，重新在对应网络下跑一次 `trust-network.sh` 即可。热点如果每次开启 MAC 都会变，可用 `./scripts/trust-network.sh hotspot --no-mac` 降低校验强度（仍然需要密码和 TLS）。

## 常驻运行（launchd）

生产模式用 LaunchAgent 常驻：登录后自动启动，进程退出后自动拉起。

```bash
./scripts/install-launchd.sh
```

- 服务名：`com.navms.glimpse`
- 状态：`launchctl print gui/$(id -u)/com.navms.glimpse`
- 日志：`~/Library/Logs/Glimpse/out.log`、`err.log`
- 端口：**HTTPS 3443**（不再监听明文 3000）
- 健康检查：`curl --cacert "$HOME/Library/Application Support/Glimpse/tls/ca.pem" https://127.0.0.1:3443/healthz`
- 只重启 / 改了 `.env.local` 或 plist：`./scripts/restart.sh`
- 改完代码：`./scripts/redeploy.sh`（构建 + 重启）
- 停止/卸载：`./scripts/uninstall-launchd.sh`
- 安装脚本会按当前 `node` 路径生成 plist；切换 Node 版本后重跑安装。
- LaunchAgent 需要用户登录；Mac 睡眠时服务不可用。
- 根目录仍由 `.env.local` 的 `GLIMPSE_ROOT` 决定；改完执行 `./scripts/restart.sh`。

## 安全设计（简版）

1. **TLS 网关**：`server.mjs` 用本地 CA 签发的证书在 3443 提供 HTTPS；只监听 IPv4。所有请求先经过它，再交给 Next。
2. **网络门禁**：按“网卡 + 网关 IP + 网关 MAC + 客户端在当前子网”判定；失败即 403，不返回任何媒体。本机 loopback 只跳过网络门禁，仍然要登录。
3. **密码登录**：scrypt 哈希存在 `.env.local`（600），登录成功发一个 HMAC 签名的 `__Host-glimpse_session` Cookie（HttpOnly / Secure / SameSite=Strict，30 天滑动续期）。登录失败按 IP 限流。
4. **防 CSRF / DNS rebinding**：所有写操作校验 `Origin` / `Sec-Fetch-Site`；`Host` 只接受 `.local` 主机名、localhost 和当前子网内的 IPv4。
5. **应用层**：`/api/media` 和 `/api/delete` 只允许媒体扩展名；`restore` 只允许 `~/.Trash` 的直接子文件（修掉了路径穿越）；缩略图缓存标记为 `private`。
6. **最小暴露**：关闭 `x-powered-by`、关闭 Next 遥测、加安全响应头（CSP / nosniff / frame-ancestors 等）。

### 残余风险（需要知道）

- 能物理接触 Mac、读到 CA 私钥或 `.env.local` 的人可以绕过；建议开启 FileVault。
- TLS 隐藏内容，但不隐藏流量大小、时间等元数据。
- 网络指纹是启发式；能伪造网关 MAC 并同时拿到密码的人仍可进。
- 退出登录不会清除浏览器已缓存的缩略图；手机上可清除该站点数据。
- 局域网内大量 TLS 握手造成的 DoS 不在防护范围。
- 绝对路径仍会返回给已登录的你。

### 撤销与重置

- **忘记密码**：重跑 `./scripts/secure-setup.sh`（会轮换会话密钥，所有设备重新登录）。
- **手机丢了**：重跑 `./scripts/secure-setup.sh` 设置新密码，再 `./scripts/restart.sh`；旧 Cookie 立即失效。
- **怀疑 CA 泄露**：`./scripts/setup-tls.sh --force-ca`，然后在 iPhone 删除旧描述文件并重新安装新 CA。
- **换网络/换路由器**：在对应网络下重跑 `trust-network.sh`。

## 故障排查

- **手机连不上、Mac 日志里完全没有请求**：先确认 macOS 防火墙对当前 `node` 的判定：
  `sudo /usr/libexec/ApplicationFirewall/socketfilterfw --getappblocked "$(command -v node)"`。
  如果显示 blocked，执行
  `sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add "$(command -v node)"` 和
  `sudo /usr/libexec/ApplicationFirewall/socketfilterfw --unblockapp "$(command -v node)"`；
  或在“系统设置 → 网络 → 防火墙 → 选项”里允许 node 的传入连接。切换 Node 版本后要重新检查。
  （注意：`--listapps` 只显示显式规则；签名软件可能由系统自动放行，以 `--getappblocked` 为准。）
- **`jin.local` 打不开**：iPhone 可能优先解析到 IPv6，而服务只监听 IPv4。先用 Mac 当前的 IPv4 试 `https://<Mac-IP>:3443`（证书已包含该 IP）。
- **手机 403「这个网络不在信任列表」**：在 Mac 上运行 `./scripts/network-status.sh` 看当前探测与匹配结果；在正确网络下重跑 `trust-network.sh`。
- **Safari 提示证书无效 / 网关日志出现 `alert certificate unknown`（alert 46）**：说明 iPhone 还没信任 CA。确认描述文件已安装，并且在“设置 → 通用 → 关于本机 → 证书信任设置”里打开了 **Glimpse Local CA**；改完后完全关闭 Safari 再重开。CA 指纹可用 `./scripts/export-ca.sh` 打印，和 iPhone 上证书详情里的 SHA-256 对比。
- **确认地址与证书匹配**：访问地址的主机名/IP 必须在证书 SAN 里（`openssl x509 -in "<tls>/server.pem" -noout -ext subjectAltName`），且必须用 `https://`。
- **`restart.sh` 说 healthz 不响应**：看 `~/Library/Logs/Glimpse/err.log`；确认 `.env.local` 有 `GLIMPSE_SESSION_SECRET` / `GLIMPSE_PASSWORD_HASH`，且 TLS 目录有 `ca.pem` / `fullchain.pem` / `server.key`。
- **视频不能拖进度**：确认用的是 `https://`，Range 请求需要经过网关；看 `/api/media` 是否 200/206。
- **端口被占用**：`lsof -nP -iTCP:3443 -sTCP:LISTEN`。

## 100GB+ 归档的性能

- **只扫一次，落到磁盘**：索引写入 `.glimpse-cache/index.json`。服务重启会直接读这份索引，不重新遍历整个盘。
- **不每隔几分钟重扫**：已有索引时最多每 6 小时在后台更新一次；新加了照片，点界面里的“重新扫描”即可。可以用 `GLIMPSE_SCAN_TTL_HOURS=0` 完全关闭自动更新，只手动刷新。
- **首次索引有进度**：第一次扫描（或换了根目录）时，页面会显示“正在建立索引 · N 项已找到 / M 项已处理”，不会误显示成空库。
- **默认不读 EXIF**：日期默认取文件修改时间，避免为每个 JPEG 读取 256KB 头部。需要拍摄时间可设 `GLIMPSE_EXIF=1`，但首次索引会慢很多。
- **缩略图按需生成**：只有屏幕附近的照片/视频才会生成缩略图并缓存，不会预生成整个 100GB 库；只有第一屏的 lead 图会 eager 加载。
- **并发可调**：`GLIMPSE_SCAN_CONCURRENCY` 默认 12；机械硬盘可以降到 4–8，SSD 可以升到 16–24。

## 说明

- **日期**：默认取文件修改时间；设置 `GLIMPSE_EXIF=1` 后，JPEG 优先读取 EXIF 拍摄时间。
- **支持格式**：JPEG、PNG、WebP、GIF、AVIF、HEIC/HEIF、TIFF；MP4、MOV、M4V、WebM。浏览器放不了的格式会在查看器里给出下载入口。
- **缩略图缓存**：生成在项目下的 `.glimpse-cache/`，删掉即可重建。
- **删除**：文件被移动到 `~/.Trash`，原位置不变的前提下可从底部提示撤销。外接盘因跨卷无法撤销时会交给 Finder 删除。
- **Photos 图库**：`.photoslibrary` 包内部结构特殊且巨大，默认不扫描。想浏览图库里的照片，先「导出未修改的原片」到一个普通文件夹。
- **字体**：Archivo 由 `next/font` 在构建期自托管，浏览器不会请求 Google；运行时没有外部网络请求。

## 截图与演示素材

`.impeccable/sample-media/` 里的照片来自 [Lorem Picsum](https://picsum.photos)（Unsplash 授权），只用于本地开发和设计验证；视频由这些照片生成。把 `GLIMPSE_ROOT` 换成你自己的文件夹即可。
