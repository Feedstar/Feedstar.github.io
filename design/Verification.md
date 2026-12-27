# Feedstar 维护与验收

站点使用 Astro 静态构建。开发、预览和 GitHub Pages 构建共用同一份实验目录。

## 启动

在 Node.js 24 环境执行 `npm ci`，用 `npm run dev` 开发。执行 `npm run build` 后可用 `npm run preview` 检查产物，默认地址为 `http://127.0.0.1:4329/`。

正式页面在访客点击启动后加载 [MuJoCo Live](https://live.mujoco.org/)。每个实验分 A、B 两组，各有三套主题的独立 MJCF，均从 `start` 关键帧开始。工作台需要网络、WebAssembly 和 WebGL 2。关闭时移除 iframe。已开始的实验切换主题时保留当前进度，重新开始时才更新模型外观。

内嵌和“新窗口打开”共用 `/live/viewer/`。页面用独立沙箱加载官方 Studio 的 JS、WASM、字体和材质。只接受本站目录中的模型地址，先取回 XML 并写入 Studio 的资源缓存，再加载模型和关键帧。渲染出第一帧才显示操作提示。窗口内拦截网页能取消的右键菜单和默认拖动，窗口外保留浏览器菜单。关闭 JavaScript 后，可用实验页的链接直接前往官方站点。

桌面端左键拖动旋转，滚轮缩放。按住 Alt 用左键拖动平移，或点击底栏的“左键平移”后拖动一次，松手恢复旋转。Esc 可以取消。使用这两种方式时，只有沙箱内的 Studio 收到模拟的右键输入。原有的右键平移仍可用，但 [Edge 内置的鼠标手势](https://learn.microsoft.com/en-us/answers/questions/1311715/how-to-disable-mouse-gestures-in-edge-browser-with) 可能先于网页处理物理右键。启用手势的浏览器请用左键操作。

开发和本地预览使用第二个回环端口提供官方程序，方便读取尚未发布的 XML。预览程序只在本机内存缓存这些文件。部署后要在公网抽测新窗口、内嵌窗口、模型的跨域响应，以及两种左键平移操作。官方更新后如出现材质或字体缺失，对照官方启动脚本核对 `src/scripts/live-frame.mjs` 的资源清单。

## 内容与数据

- `src/lib/experiment-catalog.ts` 管理实验次序、简介和类别。`src/data/live.json` 管理对照条件和观察提示。`src/content/journal` 中的手记与实验同名。
- `src/lib/live-models.mjs`、`live-details.mjs` 和 `studios.mjs` 在构建时生成模型。`scripts/physics` 仅用于离线生成和验证，站点不打包物理引擎。
- 改动机械臂或逆运动学初始条件后执行 `node scripts/live-seeds.mjs`。改动采样或模型后执行 `node scripts/live-curves.mjs --write`，再核对文章引用的具体读数。实验页、手记和 `/samples/实验名.csv` 共用同一组舍入后的数据。CSV 的第一列为秒，其余两列附带条件与单位。
- `public/examples/measure.py` 可以从下载的 XML 导出每一步的传感器读数。它与网页曲线的采样间隔和单位可能不同，详见 [采样说明](../public/examples/measure.txt)。
- [封面提示词](covers/prompts.json) 和 [源文件名](covers/sources.json) 对应 67 张 AI 生成插图。仓库保留四种尺寸的 WebP。用 `node scripts/prepare-images.mjs 原图目录 design/covers/sources.json` 从原图重建。文档正文中的原始图像与视频独立维护。
- 改动模型后再执行 `npm run build:exhibits`。固定版本的 MuJoCo 从各实验的 A 或 B 组起始关键帧采样，在 `public/art/exhibits/` 写入 30 份几何和位姿记录。封面只插值回放这些记录，实时实验由 MuJoCo Live 运行。手记封面用同一实验的两条测量序列绘制曲线，文档封面将对应图片贴到晶体上。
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
npm run check:exhibits
npm run check:mobile
node scripts/prepare-art.mjs --check-bounds
npm run measure
npm run check:live-input
npm run check:live
```

`check:ui` 检查首屏、设置持久化、旧链接、键盘操作、搜索与资源故障恢复，以及 12 种窗口尺寸下的三套主题。`check:scenes` 抽取浏览器提交的帧，检查透明边缘、画面变化、长按、导出、暂停、回收和无 GPU 回退。取景检查还会对九个栏目场景各采样 360 次。

`check:exhibits` 遍历 67 个入口的三套主题及两种布局，验证封面绘制、延迟加载、筛选、暂停、拖动和导航。`check:mobile` 在 Chromium 手机模拟视口中采集最终合成画面，检查黑块、长按、横竖屏、沉浸模式和阅读背景，并对 201 个画廊视图检查绘制。每组都测试横拖预览、竖向滚动和轻点打开。发布前还应在实际手机上复核浏览器合成和触控表现。

`check:live-input` 在暂停的单摆上检查两种左键平移与右键平移的画面是否一致，确认左键路径没有浏览器产生的右键输入。覆盖旋转、缩放、触控、Esc 取消、窗口内外的右键菜单、独立窗口、加载失败和重试。无头浏览器无法验证 Edge 窗口上的原生手势提示。手动验收时，在已开启手势的 Edge 中分别用两种左键操作向右拖动，确认画面平移、无“前进”提示且页面没有跳转。它和 `check:live` 都需要联网。`check:live` 会逐一核对全部模型的请求地址、关键帧参数、工作台显示和关闭流程。加上 `-- --screenshots` 会在忽略提交的 `work/live-check` 目录保存截图。数值一致性由 `npm test` 使用固定版本的 MuJoCo 独立验证，官方工作台会自行更新。

## 运行预算

轻量模式使用静帧，访客可以主动播放。完整动画只在可见时绘制，自动调节分辨率和帧率。首页和栏目只展示完成的帧。可见封面共用一个 WebGL 上下文，按画面分区渲染，离屏后回收纹理。支持工作线程时把运算移出主线程。触屏设备和窄视口使用稳定的二维画布展示通过检查的像素帧。启动工作台时释放封面渲染资源。文档视频默认不预加载，搜索正文索引按需读取。

`npm run measure` 模拟双核、六倍 CPU 降速、120 ms 延迟和 1.5 Mibit/s 下载带宽，关闭浏览器缓存，分别检查桌面和手机视口。2026 年 12 月 27 日的本地检查中，轻量首页在两个视口的首载资源均约 160 KiB。这个数字不包含主动启动的 MuJoCo Live。模拟数据用于回归对比，访客体验仍取决于设备、网络和浏览器。
