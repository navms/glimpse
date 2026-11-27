# Glimpse

在手机上浏览电脑里的照片和视频。不导入、不上传、不复制——电脑上开着服务，手机连同一个 Wi-Fi，浏览器打开就能看。

- 一个媒体根目录，递归扫描下面所有图片和视频；缩略图按日期（或文件夹）铺成一面墙，点开全屏，左右滑、双指放大。
- 视频在线播放、拖动进度、记住播放位置。
- 长按照片盖上红色 KILL，移入 macOS 废纸篓，可撤销。
- 删除以外不改动任何原文件。

## 需要

- macOS（图片缩略图用系统自带的 `sips`；装了 ImageMagick 方向与 HEIC 更稳）
- 视频缩略图和封面需要 ffmpeg（`brew install ffmpeg`）
- Node.js 22+

## 启动

```bash
npm install
```

把照片、视频所在的**一个**根目录写进 `.env.local`，它会被递归扫描：

```dotenv
GLIMPSE_ROOT=/Volumes/PhotoArchive
```

旧的 `GLIMPSE_ROOTS`（冒号分隔多个目录）仍然兼容，但新配置建议只用一个目录。

> 本工作区里的 `.env.local` 目前指向 `.impeccable/sample-media` 的演示素材；第一次正式使用，把 `GLIMPSE_ROOT` 换成你自己的文件夹并重启即可。

然后：

```bash
npm run dev
```

电脑上打开 `http://localhost:3000`，手机会在同一 Wi-Fi 下访问 `http://<电脑的局域网 IP>:3000`。站点里的「文件夹」抽屉底部会显示可直接复制的局域网地址。

正式长期使用可以 `npm run build && npm start`，同样监听 `0.0.0.0:3000`。

## 100GB+ 归档的性能

- **只扫一次，落到磁盘**：索引写入 `.glimpse-cache/index.json`。服务重启会直接读这份索引，不重新遍历整个盘。
- **不每隔几分钟重扫**：已有索引时最多每 6 小时在后台更新一次；新加了照片，点界面里的「重新扫描」即可。可以用 `GLIMPSE_SCAN_TTL_HOURS=0` 完全关闭自动更新，只手动刷新。
- **首次索引有进度**：第一次扫描（或换了根目录）时，页面会显示「正在建立索引 · N 项已找到 / M 项已处理」，不会误显示成空库。
- **默认不读 EXIF**：日期默认取文件修改时间，避免为每个 JPEG 读取 256KB 头部。需要拍摄时间可设 `GLIMPSE_EXIF=1`，但首次索引会慢很多。
- **缩略图按需生成**：只有屏幕附近的照片/视频才会生成缩略图并缓存，不会预生成整个 100GB 库；只有第一屏的 lead 图会 eager 加载。
- **并发可调**：`GLIMPSE_SCAN_CONCURRENCY` 默认 12；机械硬盘可以降到 4–8，SSD 可以升到 16–24。

## 常驻运行（launchd）

生产模式用 LaunchAgent 常驻：登录后自动启动，进程退出后自动拉起。

```bash
./scripts/install-launchd.sh
```

- 服务名：`com.navms.glimpse`
- 状态：`launchctl print gui/$(id -u)/com.navms.glimpse`
- 日志：`~/Library/Logs/Glimpse/out.log`、`err.log`
- 只重启 / 改了 `.env.local` 或 plist：`./scripts/restart.sh`
- 改完代码：`./scripts/redeploy.sh`（构建 + 重启）
- 停止/卸载：`./scripts/uninstall-launchd.sh`
- 安装脚本会按当前 `node` 路径生成 plist；切换 Node 版本后重跑安装。
- LaunchAgent 需要用户登录；Mac 睡眠时服务不可用。
- 3000 端口被它占用；开发时先卸载服务或改用其他端口。
- 根目录仍由 `.env.local` 的 `GLIMPSE_ROOT` 决定；改完执行 `./scripts/restart.sh`。

## 说明

- **日期**：默认取文件修改时间；设置 `GLIMPSE_EXIF=1` 后，JPEG 优先读取 EXIF 拍摄时间。
- **分组**：顶栏的「日期 / 文件夹」按钮切换分组方式。按文件夹时按当前层级的下级文件夹分区，点击分区标题可进入该文件夹并继续按下一层分组。
- **支持格式**：JPEG、PNG、WebP、GIF、AVIF、HEIC/HEIF、TIFF；MP4、MOV、M4V、WebM。浏览器放不了的格式会在查看器里给出下载入口。
- **缩略图缓存**：生成在项目下的 `.glimpse-cache/`，删掉即可重建。
- **删除**：文件被移动到 `~/.Trash`，原位置不变的前提下可从底部提示撤销。外接盘因跨卷无法撤销时会交给 Finder 删除。
- **Photos 图库**：`.photoslibrary` 包内部结构特殊且巨大，默认不扫描。想浏览图库里的照片，先「导出未修改的原片」到一个普通文件夹。
- **安全**：服务只应运行在可信的家庭局域网。它没有登录，任何能访问这个端口的人都能浏览和删除这些照片。不要做端口转发到公网。

## 截图与演示素材

`.impeccable/sample-media/` 里的照片来自 [Lorem Picsum](https://picsum.photos)（Unsplash 授权），只用于本地开发和设计验证；视频由这些照片生成。把 `GLIMPSE_ROOT` 换成你自己的文件夹即可。
