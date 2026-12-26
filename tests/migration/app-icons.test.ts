import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

async function expectPng(file: string, size: number) {
  const image = sharp(file);
  expect(await image.metadata(), file).toMatchObject({ format: 'png', width: size, height: size });
  return image;
}

describe('PULSE install artwork', () => {
  it('keeps an opaque store master and a dedicated Apple touch icon', async () => {
    const master = await expectPng('assets/logo.png', 1024);
    expect((await master.metadata()).hasAlpha).toBe(false);
    expect(readFileSync('assets/logo.png').equals(readFileSync('store-assets/ios/app-store-icon-1024.png'))).toBe(true);
    expect(readFileSync('index.html', 'utf8')).toContain('rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"');
    const apple = await expectPng('public/apple-touch-icon.png', 180);
    expect((await apple.metadata()).hasAlpha).toBe(false);
  });

  it.each([192, 512])('provides full-size and maskable artwork at %ipx', async size => {
    const { icons } = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
    for (const purpose of ['any', 'maskable']) {
      const icon = icons.find((entry: { purpose: string; sizes: string }) =>
        entry.purpose === purpose && entry.sizes === `${size}x${size}`);
      expect(icon).toMatchObject({ type: 'image/png' });
      const image = await expectPng('public' + icon.src.split('?')[0], size);
      expect((await image.stats()).isOpaque).toBe(true);
      const pixels = await image.removeAlpha().raw().toBuffer();
      if (purpose === 'any') {
        // The previous 512px file was a blurry enlargement of a smaller icon.
        const original = await sharp('assets/logo.png').resize(size, size).raw().toBuffer();
        expect(pixels.equals(original)).toBe(true);
      } else {
        // The gold beat must remain visible and the stroke must clear round masks.
        const pixel = (x: number) => 3 * (size * size / 2 + Math.round(x * size));
        expect(pixels.subarray(pixel(.5), pixel(.5) + 3).toString('hex')).toBe('cc9332');
        for (const x of [.1, .9]) expect(pixels[pixel(x)]).toBeGreaterThan(220);
      }
    }
  });

  it('packages legacy, round and adaptive Android icons for all launchers', async () => {
    const res = 'android/app/src/main/res/';
    for (const [density, size] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
      const path = res + 'mipmap-' + density + '/ic_launcher';
      await expectPng(path + '.png', size);
      await expectPng(path + '_round.png', size);
      await expectPng(path + '_foreground.png', size * 108 / 48);
      await expectPng(path + '_background.png', size * 108 / 48);
    }
  });
});
