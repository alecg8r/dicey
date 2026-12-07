// Builds the single-file game page: dist/index.html
// Run: bun run build.ts
const out = await Bun.build({ entrypoints: ['src/app/main.js'], format: 'esm', minify: false, target: 'browser' });
if (!out.success) {
  for (const l of out.logs) console.error(l);
  process.exit(1);
}
const js = (await out.outputs[0].text()).replaceAll('</script', '<\\/script');
const html = (await Bun.file('src/app/index.html').text()).replace('/*__BUNDLE__*/', () => js);
await Bun.write('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');

// Installable, offline copy for GitHub Pages: docs/ (serve main branch, /docs folder).
const head = `<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="DICEY"><meta name="theme-color" content="#F6F1E7">`;
const reg = `<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>`;
await Bun.write('docs/index.html', html.replace('</head>', () => head + '</head>').replace('</body>', () => reg + '</body>'));
for (const f of ['sw.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png']) await Bun.write('docs/' + f, Bun.file('site/' + f));
await Bun.write('docs/.nojekyll', '');
console.log('docs/ ready for GitHub Pages');
