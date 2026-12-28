# Feedstar 维护与验收

站点使用 Astro 静态构建。开发、预览和 GitHub Pages 构建共用同一份实验目录。

## 启动

在 Node.js 24 环境执行 `npm ci`，用 `npm run dev` 开发。执行 `npm run build` 后可用 `npm run preview` 检查产物，默认地址为 `http://127.0.0.1:4329/`。

正式页面在访客点击启动后加载 [MuJoCo Live](https://live.mujoco.org/)。每个实验分 A、B 两组，各有三套主题的独立 MJCF，均从 `start` 关键帧开始。工作台需要网络、WebAssembly 和 WebGL 2。关闭时移除 iframe。已开始的实验切换主题时保留当前进度，重新开始时才更新模型外观。

内嵌和“新窗口打开”共用 `/live/viewer/`。页面用独立沙箱加载官方 Studio 的 JS、WASM、字体和材质。只接受本站目录中的模型地址，先取回 XML 并写入 Studio 的资源缓存，再加载模型和关键帧。渲染出第一帧才显示操作提示。窗口内拦截网页能取消的右键菜单和默认拖动，窗口外保留浏览器菜单。关闭 JavaScript 后，可用实验页的链接直接前往官方站点。

桌面端使用 [MuJoCo 原生交互](https://mujoco.readthedocs.io/en/stable/programming/samples.html#simulate)。左键拖动旋转视角，右键拖动平移视角，滚轮缩放。左键双击选中物体后，按住 Ctrl，用左键拖动旋转物体，右键拖动移动物体。仿真运行时施加力矩或力，暂停时可直接调整自由刚体的姿态或位置。固定部件和铰链仍受模型约束。

工作台直接接收鼠标、键盘与滚轮事件。网站仅在工作台内取消右键菜单等默认行为。不要取消画布的 `pointerdown` 或用合成鼠标事件替代原始输入，以免破坏双击和组合键。[Edge 自带的鼠标手势](https://learn.microsoft.com/en-us/answers/questions/1311715/how-to-disable-mouse-gestures-in-edge-browser-with) 可能先于网页识别右键拖动，网页无法保证拦截。

开发和本地预览使用第二个回环端口提供官方程序，方便读取尚未发布的 XML。预览程序只在本机内存缓存这些文件。部署后要在公网抽测新窗口、内嵌窗口、模型的跨域响应，以及相机与物体操作。官方更新后如出现材质或字体缺失，对照官方启动脚本核对 `src/scripts/live-frame.mjs` 的资源清单。

## 内容与数据

- `src/lib/experiment-catalog.ts` 管理实验次序、简介和类别。`src/data/live.json` 管理对照条件和观察提示。`src/content/journal` 中的手记与实验同名。
- `src/lib/live-models.mjs`、`live-details.mjs` 和 `studios.mjs` 在构建时生成模型。`scripts/physics` 仅用于离线生成和验证，站点不打包物理引擎。
- 改动机械臂或逆运动学初始条件后执行 `node scripts/live-seeds.mjs`。改动采样或模型后执行 `node scripts/live-curves.mjs --write`，再核对文章引用的具体读数。实验页、手记和 `/samples/实验名.csv` 共用同一组舍入后的数据。CSV 的第一列为秒，其余两列附带条件与单位。
- `public/examples/measure.py` 可以从下载的 XML 导出每一步的传感器读数。它与网页曲线的采样间隔和单位可能不同，详见 [采样说明](../public/examples/measure.txt)。
- [封面提示词](covers/prompts.json) 和 [源文件名](covers/sources.json) 对应 67 张 AI 生成插图。仓库保留四种尺寸的 WebP。用 `node scripts/prepare-images.mjs 原图目录 design/covers/sources.json` 从原图重建。文档正文中的原始图像与视频独立维护。
- 改动模型后再执行 `npm run build:exhibits`。固定版本的 MuJoCo 从各实验的 A 或 B 组起始关键帧采样，在 `public/art/exhibits/` 写入 30 份几何和位姿记录。流水线和实验封面插值回放这些记录。脚本还从同一模型渲染工件静帧，放入 `public/art/parts/`。实时实验由 MuJoCo Live 运行。手记便签用同一实验的两条测量序列绘制曲线。
- `npm run build:art` 重新生成 24 个首页静帧、12 个分享图素材和 4 张分享图。需要支持 WebGL 2 的 Chromium 浏览器及中文无衬线字体。Windows 默认使用 Edge，其他平台默认使用 Chrome，环境变量 `BROWSER_CHANNEL` 可改选浏览器。

## 栏目交互与新增文档

栏目共用原生链接、筛选和列表模式。默认画廊分别是实验室的循环传送带、手记的独立挂绳和文档的球面星图。拖动时保留竖向页面滚动。键盘可用 Tab 逐项访问，用左右方向键切换当前轨道的条目。浏览器记住每个栏目的布局选择。

文档按发布日期、原有排序值和文件名依次分配星体。每轮七种各用一次，按文件标识从本轮余下样式中抽取。按时间追加文章时已有星体保持不变，回填较早日期或改变排序可能重新分配后续样式。无须在文章中配置星体。超过八篇时自动均分为多组，可用星图下方的箭头切换。用 `npm run build:sky` 重新渲染星体、列表缩略图和星尘纹理，修改分享图则运行 `node scripts/prepare-share.mjs docs`。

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
npm run check:archives
npm run check:exhibits
npm run check:mobile
node scripts/prepare-art.mjs --check-bounds
npm run measure
npm run check:live-input
npm run check:live
```

`check:ui` 检查首屏、设置持久化、旧链接、键盘操作、搜索与资源故障恢复，以及 12 种窗口尺寸下的三套主题。`check:scenes` 抽取浏览器提交的帧，检查透明边缘、画面变化、长按、导出、暂停、回收和无 GPU 回退。`check:archives` 验证自动轮转、暂停、横滚、拖动惯性、独立挂绳、星体命中、跨组轮转和多种视口中的标题可读性。安装 Playwright 的 Firefox 后，运行 `npm run check:archives -- --firefox` 可在 Firefox 复测。

`check:exhibits` 遍历 67 个入口的三套主题及两种布局，验证封面绘制、延迟加载、筛选、暂停、拖动和导航。`check:mobile` 在 Chromium 手机模拟视口中采集最终合成画面，检查黑块、长按、横竖屏、沉浸模式和阅读背景，并对 201 个画廊视图检查绘制。每组都测试横拖预览、竖向滚动和轻点打开。发布前还应在实际手机上复核浏览器合成和触控表现。

`check:live-input` 在机械臂实验里暂停仿真，双击台座上的方块，确认黄色选中轮廓，再用 Ctrl 加左右键分别旋转、移动方块。测试检查方块的画面变化，同时确认机械臂保持不动。还覆盖普通左右键、滚轮、触控、独立窗口、窗口内外的右键菜单以及加载失败重试。无头测试能验证网页收到的原始事件和渲染结果，不能验证 Edge 浏览器外层的原生手势。两个 Live 测试都需要联网。`check:live` 会逐一核对全部模型的请求地址、关键帧参数、工作台显示和关闭流程。加上 `-- --screenshots` 会在忽略提交的 `work/live-check` 目录保存截图。数值一致性由 `npm test` 使用固定版本的 MuJoCo 独立验证，官方工作台会自行更新。

## 运行预算

轻量模式默认暂停，入口仍可手动拖动和切换，访客可以主动播放。完整动画只在可见时绘制，自动调节分辨率和帧率。首页和栏目只展示完成的帧。可见封面共用一个 WebGL 上下文，按画面分区渲染，离屏后回收纹理。支持工作线程时把运算移出主线程。触屏设备和窄视口使用稳定的二维画布展示通过检查的像素帧。启动工作台时释放封面渲染资源。文档视频默认不预加载，搜索正文索引按需读取。

`npm run measure` 模拟双核、六倍 CPU 降速、120 ms 延迟和 1.5 Mibit/s 下载带宽，关闭浏览器缓存，分别检查桌面和手机视口。2026 年 12 月 27 日的本地检查中，轻量首页在两个视口的首载资源均约 160 KiB。这个数字不包含主动启动的 MuJoCo Live。模拟数据用于回归对比，访客体验仍取决于设备、网络和浏览器。
