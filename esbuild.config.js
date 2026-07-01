const esbuild = require('esbuild');
const { copyFileSync } = require('fs');
const { resolve } = require('path');

const isWatch = process.argv.includes('--watch');

async function build() {
  const ctx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    outfile: 'dist/extension.js',
    external: ['vscode'],
    format: 'cjs',
    platform: 'node',
    sourcemap: true,
    minify: false,
    tsconfig: 'tsconfig.json',
  });

  if (isWatch) {
    await ctx.watch();
    console.log('[esbuild] watching...');
  } else {
    await ctx.rebuild();
    await ctx.dispose();
    console.log('[esbuild] build complete');
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
