// 1200×630 social previews use the default theme. These are linked from
// metadata and never downloaded by the page itself.
import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import lessons from '../src/data/live.json' with { type: 'json' };
const count = Object.keys(lessons).length;
const root = new URL('../public/', import.meta.url);
const data = async (file) =>
  'data:image/webp;base64,' +
  (await readFile(new URL('art/' + file + '.webp', root))).toString('base64');
const mark = (await readFile(new URL('art/bloom.svg', root), 'utf8')).replace(
  /<rect[^>]*\/>/,
  '',
);
const browser = await chromium.launch({
  headless: true,
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome'),
});
try {
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1.5,
  });
  await mkdir(new URL('social/', root), { recursive: true });
  for (const [key, scene, kicker, title, intro] of [
    ['feedstar', 'bloom', '你好，我是', 'Feedstar', '机器人仿真与强化学习'],
    [
      'lab',
      'stages/workshop-bloom',
      '01  /  Laboratory',
      '实验室',
      count + ' 组 MuJoCo Live 对照实验',
    ],
    [
      'journal',
      'stages/pages-bloom',
      '02  /  Field Notes',
      '实验手记',
      count + ' 篇建模与调试笔记',
    ],
    [
      'docs',
      'sky/spiral',
      '03  /  Documents',
      '工作文档',
      '机器人建模、训练与动作迁移',
    ],
  ]) {
    if (process.argv[2] && process.argv[2] !== key) continue;
    const home = key === 'feedstar';
    await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
 body{background:radial-gradient(ellipse 60% 83% at 73% 47%,#14363666,transparent),#080f13;font-family:"Segoe UI Variable Display","Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;color:#effbfa;margin:0}
 header,footer,section,img{position:absolute}
 img{top:50%;left:73%;transform:translate(-50%,-50%);width:${home ? 660 : key === 'lab' ? 812 : key === 'docs' ? 590 : 744}px;mask-image:${home ? 'radial-gradient(closest-side,black 70%,transparent 100%)' : 'none'}}
 header{left:77px;top:58px;display:flex;align-items:center;font-weight:800;font-size:29px;letter-spacing:-.05em}
 svg{width:56px;height:56px;margin-right:13px}
 section{left:77px;top:50%;transform:translateY(-50%)}
 strong{font-size:${home ? 32 : 23}px;color:#90e4db;font-weight:670;display:flex;gap:17px;align-items:center}
 strong:before{content:'';display:block;width:44px;height:3px;background:currentColor}
 h1{font-size:${home ? 121 : 100}px;font-weight:800;line-height:1.18;margin:${home ? '9px 0 31px' : '24px 0 33px'};letter-spacing:${home ? '-.075em' : '.01em'}}
 h1:after{content:'';display:inline-block;width:14px;height:14px;border-radius:50%;background:#90e4db;margin-left:10px}
 p{font-size:29px;color:#ccddde;font-weight:550;margin:0}
 footer{bottom:64px;left:77px;font-size:20px;font-weight:560;color:#9eb8b7;letter-spacing:.02em}
 </style><body><img src="${await data(scene)}"><header>${mark}${home ? '' : 'Feedstar'}</header><section><strong>${kicker}</strong><h1>${title}</h1><p>${intro}</p></section><footer>feedstar.github.io${home ? '' : '/' + key + '/'}</footer></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const image = await page.screenshot();
    await sharp(image)
      .resize(1200, 630)
      .png({ palette: true, quality: 96, compressionLevel: 9 })
      .toFile(fileURLToPath(new URL('social/' + key + '.png', root)));
  }
} finally {
  await browser.close();
}
