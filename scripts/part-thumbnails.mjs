// Encode delivery variants for category tiles and line items. The original
// 480px product image remains available on detail pages and share cards.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const images = new URL('../apps/web/public/img/parts/', import.meta.url);
const out = new URL('../part-thumbs/', images);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage();
  let saved = 0;
  for (const file of (await readdir(images)).filter(f => f.endsWith('.webp'))) {
    const original = await readFile(new URL(file, images));
    const result = await page.evaluate(async data => {
      const img = new globalThis.Image();
      img.src = 'data:image/webp;base64,' + data;
      await img.decode();
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, 240, 240);
      return canvas.toDataURL('image/webp', 0.86).split(',')[1];
    }, original.toString('base64'));
    const bytes = Buffer.from(result, 'base64');
    await writeFile(new URL(file, out), bytes);
    saved += original.length - bytes.length;
  }
  console.log('Part thumbnail byte savings', saved);
} finally {
  await browser.close();
}
