import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

async function renderHeroPreview() {
  const preview = await sharp('public/images/residential-roofing-hero.webp')
    .resize({ width: 512 })
    .webp({ quality: 42, effort: 6 })
    .toBuffer();
  const source = `export const heroPreview =\n  'data:image/webp;base64,${preview.toString('base64')}' as const;\n`;
  await writeFile('src/lib/hero-image.ts', source);
  console.log(`Created inline hero preview (${preview.length} bytes).`);
}

renderHeroPreview().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
