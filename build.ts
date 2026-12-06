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
