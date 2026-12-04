import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

const contexts = await Promise.all([
  // Extension host (Node).
  esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    outfile: 'dist/extension.js',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    sourcemap: true,
    // ws loads these native speed-ups only if present.
    external: ['vscode', 'bufferutil', 'utf-8-validate'],
    logLevel: 'info',
  }),
  // Mentor bot webview (browser). Emits dist/webview.js and dist/webview.css.
  esbuild.context({
    entryPoints: { webview: 'src/webview/main.ts' },
    bundle: true,
    outdir: 'dist',
    platform: 'browser',
    format: 'iife',
    target: 'chrome120',
    minify: !watch,
    sourcemap: watch,
    logLevel: 'info',
  }),
]);

if (watch) {
  await Promise.all(contexts.map((c) => c.watch()));
} else {
  await Promise.all(contexts.map((c) => c.rebuild()));
  await Promise.all(contexts.map((c) => c.dispose()));
}
