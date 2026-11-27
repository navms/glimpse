---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Surface: Glimpse Library (`/`)

**Scope:** 手机优先的局域网 Web 应用。一面媒体墙（按日期分段的时间线）加一个全屏看图/视频的 plate viewer，一个文件夹抽屉。桌面浏览器同样可用。
**Visitor mode:** Operate — 用户要完成的事是快速翻看、播放、删除。

**Audience & job:** 网站所有者本人，夜里在沙发上/床上，手机竖屏单手；想在几秒内看见今天的照片、滑着翻、看一段视频、删掉一张废片，而且误删能撤销。

**Constraints that bind:** 只读优先；删除必须进 macOS 废纸篓并可撤销；不导入、不上传；缩略图与预览按需生成并缓存；局域网绑定。

## Direction contract

**THESIS:** Glimpse 是一本夜间图片杂志的编辑版：每一天以一条图版说明式的日期和一个 lead 画面开场，其余照片像版面条目一样压进细密网格；删除是一枚可见的红色 kill 标记，而不是无声消失。它拒绝圆角卡片 + 浮动 chip 的相册默认。

**OWN-WORLD:** 哑光黑 `#0B0B0C`、印刷暖白 `#F2EFE9`、灰 `#8B8781`，唯一信号红 `#E4402B`；16% 墨色发丝线；Archivo，刊头 760 字重 / .16em 字距，日期 .22em，folio 8px 表格数字；照片是页面里唯一的颜色。控件是发丝矩形与 1.5px 手绘图标；无圆角卡片、无投影、无玻璃。

**STORY:** 打开即见今天：date 说明、lead plate、紧压的三列网格，每帧带 folio；点开是全屏 plate，左右滑、双击/双指放大；视频原生播放、拖进度；长按（或查看器里的删除）先盖上红色 KILL，再移入废纸篓，底部浮出可撤销的收据；顶部连续的路径线打开文件夹抽屉；搜索按文件名/日期/文件夹过滤。

**FIRST VIEWPORT:** 390×844：56px 刊头 `GLIMPSE` + 带站点圆点的连续路径线；发丝线；`2026.11.18` 与 `84 FRAMES · 3 VIDEO`；4:3 lead plate，白色 folio `0712`；说明轨（时间/尺寸/格式）；1px 发丝分隔的三列方图，folio 在右上，视频带三角标；底部固定状态条 `电脑 · 局域网 / 6,204 项`。桌面：同一系统，lead 变宽幅横幅（高度不超过 52vh），网格随宽度 4 / 5 / 6 列。

**FORM:** 7 个自有 grounded 方向中的第 6 个：图片杂志的 photo-edit spread；被四个 declined challenger 抬高（页边序号、取消而非消失、连续路径线、纯哑光黑场）。seed:8b0ed7096f19a74e。

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
