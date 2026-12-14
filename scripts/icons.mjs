// Rendert die PNG-Icons aus icons/icon.svg (Aufruf: node scripts/icons.mjs).
// iOS-Homescreen und „maskable“ brauchen eine volle Fläche ohne runde Ecken (das System rundet selbst).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const square = svg.replace('rx="112"', 'rx="0"');
// maskable: Motiv auf ~80 % verkleinern, damit es im runden Ausschnitt nicht angeschnitten wird
const maskable = square.replace('<g transform="', '<g transform="translate(256 256) scale(.8) translate(-256 -256) ');
const OUT = [
  ['icon-192.png', 192, svg], ['icon-512.png', 512, svg],
  ['apple-touch-icon.png', 180, square], ['icon-maskable-512.png', 512, maskable]
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, src] of OUT) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
  await page.locator('svg').screenshot({ path: new URL('../icons/' + name, import.meta.url).pathname, omitBackground: true });
  console.log('icons/' + name);
}
await browser.close();
