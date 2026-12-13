import { build } from 'esbuild';
import { execSync } from 'child_process';
import fs from 'fs';
const INLINE = process.env.INLINE === '1'; // INLINE=1 gives a single file with data-URI icons (artifact viewer)
execSync('npx tailwindcss -c tailwind.config.js -i src/input.css -o dist/app.css --minify', { stdio: 'inherit' });
const r = await build({ entryPoints: ['src/app.jsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2019',
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.js': 'jsx' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync('dist/app.css', 'utf8');
const b64 = (f) => fs.readFileSync('public/' + f).toString('base64');
const manifest = { name: 'NoorHelp', short_name: 'NoorHelp', display: 'standalone', orientation: 'portrait', background_color: '#F6F1E7', theme_color: '#F6F1E7',
  icons: [{ src: 'data:image/png;base64,' + b64('icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: 'data:image/png;base64,' + b64('icon-512.png'), sizes: '512x512', type: 'image/png' }] };
const html = `<!DOCTYPE html>
<html lang="en" data-theme="day">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>NoorHelp</title>
<meta name="claude:search" content="A quiet time tracker for the areas of a day, drawn as thin rings, with a 24-hour timeline and day, week and month views. Start a session with a tap; swipe up to take a break, swipe down to end. A warm light slowly rises behind the clock. Looks like a small printed book in paper and ink with one gold accent; resembles a focus timer or habit tracker.">
<meta name="theme-color" content="#F6F1E7">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="NoorHelp">
<link rel="apple-touch-icon" href="${INLINE ? 'data:image/png;base64,' + b64('icon-180.png') : 'icon-180.png'}">
<link rel="icon" type="image/png" href="${INLINE ? 'data:image/png;base64,' + b64('icon-192.png') : 'icon-192.png'}">
<link rel="manifest" href="${INLINE ? 'data:application/manifest+json;base64,' + Buffer.from(JSON.stringify(manifest)).toString('base64') : 'manifest.webmanifest'}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Instrument+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,200..800&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
fs.writeFileSync('dist/index.html', html);
if (!INLINE) for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, 'dist/' + f);
if (!INLINE) execSync('node scripts/build-roots.mjs', { stdio: 'inherit' });
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
