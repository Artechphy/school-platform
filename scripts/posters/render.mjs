#!/usr/bin/env node
// 用本机 Chrome 把 scenes.mjs 里的矢量海报渲染成 JPG，写入 app/public/assets。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, launchChrome } from '../../checks/lib/meta.mjs';
import { RASTER_ASSETS } from './scenes.mjs';

const browser = await launchChrome();
try {
  for (const [name, svg, width, height] of RASTER_ASSETS) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
    const file = path.join(ROOT_DIR, 'app/public/assets', name);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    console.log(`${name} ${width}x${height} ${fs.statSync(file).size}B`);
    await page.close();
  }
} finally {
  await browser.close();
}
