// Renders lobby/public/og.png (1200×630 link preview) from the built lobby. Run after `npm run build`.
import puppeteer from 'puppeteer-core';
import { serveDist } from './lib/serve.mjs';
const server = await serveDist('dist', 4602);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto('http://localhost:4602/', { waitUntil: 'networkidle0' });
  await page.addStyleTag({ content: '.pills,.foot,.dots,.hint,.toast{display:none!important}.wordmark{margin-top:6px}.row{padding-top:22px!important}.cab{transform:scale(.82);transform-origin:top center}.cab.center{transform:translateY(-14px) scale(.82)}' });
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: 'lobby/public/og.png' });
  console.log('wrote lobby/public/og.png');
} finally { await browser.close(); server.close(); }
