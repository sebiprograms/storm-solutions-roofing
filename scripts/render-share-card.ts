import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { site } from '../src/lib/site';

async function renderShareCard() {
  const font = await readFile('public/fonts/manrope-latin-variable.woff2');
  const mark = await readFile('public/images/ssr-logo.svg', 'utf8');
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
            font-weight: 400 700;
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            width: 1200px;
            height: 630px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: #f2f2ee;
            color: #242623;
            font-family: Manrope, sans-serif;
            text-align: center;
          }
          .mark { width: 170px; height: 116px; margin-bottom: 26px; }
          .mark svg { display: block; width: 100%; height: 100%; }
          h1 { margin: 0; font-size: 70px; line-height: 1.12; font-weight: 700; letter-spacing: -2.8px; text-transform: uppercase; }
          .trade { margin: 16px 0 0; font-size: 28px; line-height: 1.3; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; }
          .location { margin: 36px 0 0; color: #61409a; font-size: 36px; line-height: 1.3; font-weight: 600; letter-spacing: -0.7px; }
        </style>
      </head>
      <body>
        <div class="mark">${mark}</div>
        <h1>${escapeHtml(site.shortName)}</h1>
        <p class="trade">${escapeHtml(site.name.replace(site.shortName, '').trim())}</p>
        <p class="location">${escapeHtml(site.serviceArea)}</p>
      </body>
    </html>`);
    await page.evaluate(() => document.fonts.ready);
    const image = await page.screenshot({ type: 'png' });
    const destination = 'public/images/storm-solutions-card.png';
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
