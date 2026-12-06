// Renders lobby/public/og.png (1200×630 link preview) from the 3D room in the built lobby.
// Run after `npm run build`, then build again so dist/ carries the new image.
import puppeteer from 'puppeteer-core';
import { serveDist } from './lib/serve.mjs';
const server = await serveDist('dist', 4602);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto('http://localhost:4602/?room-stay', { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForSelector('.room-on', { timeout: 120000 });
  // Just the room and its neon sign: no buttons in a link preview.
  await page.addStyleTag({ content: '.pills,.foot,.dots,.hint,.toast,.room-ui{display:none!important}' });
  await new Promise((r) => setTimeout(r, 4000));
  await page.screenshot({ path: 'lobby/public/og.png' });
  console.log('wrote lobby/public/og.png');
} finally { await browser.close(); server.close(); }
