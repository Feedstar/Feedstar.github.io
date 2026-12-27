# Feedstar 维护与验收

站点使用 Astro 静态构建。开发、预览和 GitHub Pages 构建共用同一份实验目录。

## 启动

在 Node.js 24 环境执行 `npm ci`，用 `npm run dev` 开发。执行 `npm run build` 后可用 `npm run preview` 检查产物，默认地址为 `http://127.0.0.1:4329/`。

正式页面在访客点击启动后加载 [MuJoCo Live](https://live.mujoco.org/)。每个实验分 A、B 两组，各有三套主题的独立 MJCF，均从 `start` 关键帧开始。工作台需要网络、WebAssembly 和 WebGL 2。关闭时移除 iframe。已开始的实验切换主题时保留当前进度，重新开始时才更新模型外观。

本地预览使用第二个回环端口提供官方工作台的原始文件，供它读取尚未发布的 XML。预览程序只在本机内存缓存这些文件。要直接检查生产地址，可用 `npm run preview:production`。部署后还应在公网抽测实际的跨域模型请求。

## 内容与数据

- `src/lib/experiment-catalog.ts` 管理实验次序、简介和类别。`src/data/live.json` 管理对照条件和观察提示。`src/content/journal` 中的手记与实验同名。
- `src/lib/live-models.mjs`、`live-details.mjs` 和 `studios.mjs` 在构建时生成模型。`scripts/physics` 仅用于离线生成和验证，站点不打包物理引擎。
- 改动机械臂或逆运动学初始条件后执行 `node scripts/live-seeds.mjs`。改动采样或模型后执行 `node scripts/live-curves.mjs --write`，再核对文章引用的具体读数。实验页、手记和 `/samples/实验名.csv` 共用同一组舍入后的数据。CSV 的第一列为秒，其余两列附带条件与单位。
- `public/examples/measure.py` 可以从下载的 XML 导出每一步的传感器读数。它与网页曲线的采样间隔和单位可能不同，详见 [采样说明](../public/examples/measure.txt)。
- [封面提示词](covers/prompts.json) 和 [源文件名](covers/sources.json) 对应 67 张 AI 生成插图。仓库保留四种尺寸的 WebP。用 `node scripts/prepare-images.mjs 原图目录 design/covers/sources.json` 从原图重建。文档正文中的原始图像与视频独立维护。
- `npm run build:art` 重新生成 24 个首页静帧、18 个栏目静帧和 4 张分享图。需要支持 WebGL 2 的 Chromium 浏览器及中文无衬线字体。Windows 默认使用 Edge，其他平台默认使用 Chrome，环境变量 `BROWSER_CHANNEL` 可改选浏览器。

## 发布前检查

```sh
npm run check
npm test
python scripts/package-arm.py --check
python scripts/package-studies.py --check
npm run build
npm run check:site
npm run check:ui
npm run check:scenes
node scripts/prepare-art.mjs --check-bounds
npm run measure
npm run check:live
```

`check:ui` 检查首屏、设置持久化、旧链接、键盘操作、搜索与资源故障恢复，以及 12 种窗口尺寸下的三套主题。`check:scenes` 抽取浏览器提交的帧，检查透明边缘、画面变化、长按、导出、暂停、回收和无 GPU 回退。取景检查还会对九个栏目场景各采样 360 次。

`check:live` 需要联网，会逐一核对全部模型的请求地址、关键帧参数、工作台显示和关闭流程。加上 `-- --screenshots` 会在忽略提交的 `work/live-check` 目录保存截图。数值一致性由 `npm test` 使用固定版本的 MuJoCo 独立验证，官方工作台会自行更新。

## 运行预算

轻量模式使用静帧，访客可以主动播放。完整动画只在可见时绘制，自动调节分辨率和帧率。首页和栏目使用独立的渲染画布，只展示完成的帧。文档视频默认不预加载，搜索正文索引按需读取。

`npm run measure` 模拟双核、六倍 CPU 降速、120 ms 延迟和 1.5 Mibit/s 下载带宽，关闭浏览器缓存，分别检查桌面和手机视口。2026 年 12 月 27 日的本地检查中，轻量首页在两个视口的首载资源均约 150 KiB。这个数字不包含主动启动的 MuJoCo Live。模拟数据用于回归对比，访客体验仍取决于设备、网络和浏览器。
