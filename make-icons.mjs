import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const svg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#F6F1E7"/><circle cx="256" cy="256" r="150" fill="none" stroke="#E4DCCB" stroke-width="26"/><circle cx="256" cy="256" r="150" fill="none" stroke="#B08A3E" stroke-width="26" stroke-linecap="round" stroke-dasharray="${2*Math.PI*150}" stroke-dashoffset="${2*Math.PI*150*0.3}" transform="rotate(-90 256 256)"/></svg>`;
const b = await chromium.launch();
for (const s of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<body style="margin:0">${svg(s)}</body>`);
  await p.screenshot({ path: `public/icon-${s}.png` });
}
await b.close();
fs.writeFileSync('public/manifest.webmanifest', JSON.stringify({
  name: 'NoorHelp', short_name: 'NoorHelp', start_url: './', display: 'standalone', orientation: 'portrait',
  background_color: '#F6F1E7', theme_color: '#F6F1E7',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
