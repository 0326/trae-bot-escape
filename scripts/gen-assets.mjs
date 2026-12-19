import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

/**
 * 把 web/assets 下的图片内嵌成服务端资源表。
 * 托管函数没有静态目录，/assets 由 server/main.ts 从 ASSET_FILES 直接返回；
 * 新增角色立绘后必须先跑这一步，否则端内请求会 404（图片裂开）。
 */
const ROOT = 'web/assets';
const OUTPUT = 'server/asset-files.ts';
const TYPES = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  woff: 'font/woff',
  woff2: 'font/woff2',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

function walk(directory, files = []) {
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

const files = walk(ROOT).map(path => {
  const rel = relative(ROOT, path).split(sep).join('/');
  const type = TYPES[extname(path).slice(1).toLowerCase()];
  if (!type) throw new Error(`Unsupported asset type: ${rel}`);
  return { rel, type, base64: readFileSync(path).toString('base64') };
});

const body = files
  .map(file => `  ${JSON.stringify(file.rel)}: { type: ${JSON.stringify(file.type)}, base64: ${JSON.stringify(file.base64)} },`)
  .join('\n');
writeFileSync(
  OUTPUT,
  `// 由 scripts/gen-assets.mjs 生成，请勿手改。\nexport const ASSET_FILES: Record<string, { type: string; base64: string }> = {\n${body}\n};\n`,
);
console.log(`[assets] ${files.length} files embedded into ${OUTPUT}`);

/* 把 web/styles/*.css 按文件名顺序打包为 web/styles/bundle.js，兼容单文件 HTML 与端内卡片构建 */
const STYLE_DIR = 'web/styles';
const STYLE_OUT = 'web/styles/bundle.js';
const cssFiles = readdirSync(STYLE_DIR)
  .filter(name => name.endsWith('.css'))
  .sort();
const cssText = cssFiles
  .map(name => `/* === ${name} === */\n` + readFileSync(join(STYLE_DIR, name), 'utf8'))
  .join('\n');
writeFileSync(
  STYLE_OUT,
  `// 由 scripts/gen-assets.mjs 生成，请勿手改（编辑 web/styles/*.css 后运行 npm run assets）。\nconst CSS_TEXT = ${JSON.stringify(cssText)};\nexport function injectStyles() {\n  if (typeof document === 'undefined' || document.getElementById('trae-styles')) return;\n  const el = document.createElement('style');\n  el.id = 'trae-styles';\n  el.textContent = CSS_TEXT;\n  document.head.appendChild(el);\n}\n`,
);
console.log(`[styles] ${cssFiles.length} css files bundled into ${STYLE_OUT}`);
