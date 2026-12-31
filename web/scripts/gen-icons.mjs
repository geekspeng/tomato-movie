// 图标再生成脚本：从 logo.svg 产出全套 PNG/ICO/splash（需先 npm i @resvg/resvg-js png-to-ico）
// 用法：把本文件与 web/public/logo.svg 放到任意临时目录，node gen-icons.mjs；
// splash 会读取 web/public/splash_screens 原图尺寸并原地重绘。
import { Resvg } from "@resvg/resvg-js";
import pngToIco from "png-to-ico";
import fs from "node:fs";
import path from "node:path";

const PUB = "F:/OpenSource/GitHub/tomato-movie/web/public";
const SPLASH_DIR = path.join(PUB, "splash_screens");

const BG_CHIP = "#1e1f26"; // 独立图标深色圆角底
const BG_SPLASH = "#1e1f26"; // splash 背景
const BG_CHIP_IN_SPLASH = "#15161d"; // splash 中心小方块（比背景略深）

const logo = fs.readFileSync("logo.svg", "utf8");
const inner = logo.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

const svgDoc = (w, h, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${content}</svg>`;
const tomatoAt = (scale, tx, ty) => `<g transform="translate(${tx} ${ty}) scale(${scale})">${inner}</g>`;

const render = (svg, width) =>
  Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng());
const renderExact = (svg) => Buffer.from(new Resvg(svg).render().asPng());

// ---- 方形图标 ----
const chip = svgDoc(512, 512, `<rect width="512" height="512" rx="112" fill="${BG_CHIP}"/>` + tomatoAt(0.62, 97.3, 97.3));
const full = (bg) => svgDoc(512, 512, `<rect width="512" height="512" fill="${bg}"/>` + tomatoAt(0.62, 97.3, 97.3));
const bare = (scale) => svgDoc(512, 512, tomatoAt(scale, 512 * ((1 - scale) / 2), 512 * ((1 - scale) / 2)));

// favicon（透明底，纯番茄）
fs.writeFileSync(path.join(PUB, "favicon-16x16.png"), render(bare(0.94), 16));
fs.writeFileSync(path.join(PUB, "favicon-32x32.png"), render(bare(0.94), 32));
const icoBuf = await pngToIco([render(bare(0.94), 16), render(bare(0.94), 32), render(bare(0.94), 48)]);
fs.writeFileSync(path.join(PUB, "favicon.ico"), icoBuf);

// apple-touch-icon（深色圆角方块 + 番茄）
fs.writeFileSync(path.join(PUB, "apple-touch-icon.png"), render(chip, 180));

// android-chrome / mstile（全出血底色，兼容 maskable 裁切）
fs.writeFileSync(path.join(PUB, "android-chrome-192x192.png"), render(full(BG_CHIP), 192));
fs.writeFileSync(path.join(PUB, "android-chrome-512x512.png"), render(full(BG_CHIP), 512));
fs.writeFileSync(path.join(PUB, "mstile-150x150.png"), render(full(BG_CHIP), 150));

// ---- iOS splash screens：保持原尺寸，中心放同款小方块 ----
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
let count = 0;
for (const file of fs.readdirSync(SPLASH_DIR)) {
  if (!file.endsWith(".png")) continue;
  const { w, h } = pngSize(fs.readFileSync(path.join(SPLASH_DIR, file)));
  const s = Math.round(Math.min(w, h) * 0.21); // 小方块边长
  const cx = w / 2;
  const cy = h / 2;
  const splash = svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${BG_SPLASH}"/>` +
      `<g transform="translate(${cx - s / 2} ${cy - s / 2}) scale(${s / 512})">` +
      `<rect width="512" height="512" rx="112" fill="${BG_CHIP_IN_SPLASH}"/>` +
      tomatoAt(0.62, 97.3, 97.3) +
      `</g>`,
  );
  fs.writeFileSync(path.join(SPLASH_DIR, file), renderExact(splash));
  count += 1;
}
console.log(`splash screens regenerated: ${count}`);
console.log("done");
