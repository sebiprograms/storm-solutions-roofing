import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { site } from '../src/lib/site';

async function renderShareCard() {
  const font = await readFile('public/fonts/manrope-latin-variable.woff2');
  const mark = (await readFile('public/images/ssr-logo.svg', 'utf8')).replace(
    'fill="#000"',
    'fill="#f2f2ee"',
  );
  const photo = await readFile('public/images/projects/woodlands-roofs.webp');
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const escapeHtml = (value: string) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (existsSync(chrome) ? chrome : undefined),
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.setContent(`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(site.name)}</title>
        <style>
          @font-face {
            font-family: Manrope;
            src: url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');
            font-weight: 400 800;
          }
          * { box-sizing: border-box; }
          body {
            position: relative;
            isolation: isolate;
            margin: 0;
            width: 1200px;
            height: 630px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            background: #111719;
            color: #f2f2ee;
            font-family: Manrope, sans-serif;
            text-align: center;
          }
          .photo { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; object-position: 50% 72%; }
          .shade { position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, #11171970, #111719a8 60%, #111719b8); }
          .mark { width: 192px; height: 132px; margin-bottom: 28px; }
          .mark svg { display: block; width: 100%; height: 100%; }
          h1 { margin: 0; font-size: 74px; line-height: 1.06; font-weight: 800; letter-spacing: -2.8px; text-shadow: 0 2px 24px #11171980; }
          .location { margin: 28px 0 0; color: #bea8e2; font-size: 28px; line-height: 1.3; font-weight: 700; letter-spacing: -0.5px; }
        </style>
      </head>
      <body>
        <img class="photo" src="data:image/webp;base64,${photo.toString('base64')}" alt="">
        <div class="shade"></div>
        <div class="mark">${mark}</div>
        <h1>${escapeHtml(site.shortName)}<br>Roofing</h1>
        <p class="location">${escapeHtml(site.serviceArea)}</p>
      </body>
    </html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.photo').evaluate((image: HTMLImageElement) => image.decode());
    const image = await page.screenshot({ type: 'png' });
    const destination = 'public/images/storm-solutions-woodlands-card.png';
    await sharp(image).png({ compressionLevel: 9 }).toFile(destination);
    console.log(`Created ${destination} (1200 × 630).`);
  } finally {
    await browser.close();
  }
}

renderShareCard().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
