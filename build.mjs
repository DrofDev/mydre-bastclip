import { cpSync, mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ALL_TARGETS = ['chrome', 'firefox', 'safari'];
const TARGETS = process.argv.slice(2).length ? process.argv.slice(2) : ALL_TARGETS;

function bundleClassicBackground() {
  const stripEsm = (code) =>
    code
      .replace(/^import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var)\b)/gm, '');

  const keymap = stripEsm(readFileSync(join('src', 'keymap.js'), 'utf8'));
  const common = stripEsm(readFileSync(join('src', 'common.js'), 'utf8'));
  const background = stripEsm(readFileSync(join('safari', 'src', 'background.js'), 'utf8'));

  return `// Classic bundled background script for Safari MV3 compatibility.\n(() => {\n${keymap}\n${common}\n${background}\n})();\n`;
}

for (const target of TARGETS) {
  const outDir = join('dist', target);
  const zipPath = join('dist', `mydre-bastclip-${target}.zip`);

  rmSync(outDir, { recursive: true, force: true });
  rmSync(zipPath, { force: true });
  mkdirSync(outDir, { recursive: true });

  // Copy shared source files and icon assets
  cpSync('src', outDir, { recursive: true });
  cpSync('assets', outDir, { recursive: true });

  // Apply Safari-only overrides without modifying shared Chrome/Firefox sources.
  if (target === 'safari') {
    cpSync(join('safari', 'src'), outDir, { recursive: true });
    writeFileSync(join(outDir, 'background.js'), bundleClassicBackground(), 'utf8');
  }

  // Copy browser-specific manifest
  copyFileSync(join('manifests', `${target}.json`), join(outDir, 'manifest.json'));

  // Package into a ready-to-unzip archive with manifest.json at the root
  execFileSync('python3', [
    '-c',
    `import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for f in sorted(files):
            full = os.path.join(root, f)
            zf.write(full, os.path.relpath(full, src))`,
    outDir,
    zipPath,
  ]);

  console.log(`Built ${outDir} and ${zipPath}`);
}
