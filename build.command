#!/usr/bin/env bash
set -euo pipefail

# 访达启动时可能没有加载终端的 Homebrew 路径。
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
cd "$(dirname "${BASH_SOURCE[0]}")/cmf-library"

if ! command -v node >/dev/null || ! command -v npm >/dev/null ||
   ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
  printf '请先安装 Node.js 20 或更高版本及 npm，建议使用 Node.js 24。\n' >&2
  exit 1
fi

# CI 始终按锁文件全新安装。本地仅在首次运行或依赖有变化时安装。
export npm_config_cache="${npm_config_cache:-${NPM_CONFIG_CACHE:-$PWD/.npm-cache}}"
if [[ "${CI:-}" == true ||
      ! -f node_modules/.package-lock.json ||
      package-lock.json -nt node_modules/.package-lock.json ||
      package.json -nt node_modules/.package-lock.json ]] ||
   ! npm ls --all --silent >/dev/null 2>&1; then
  printf '正在安装构建依赖…\n'
  npm ci --prefer-offline --no-audit --no-fund
fi

npm run build

node --input-type=commonjs <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const { books } = require('./dist/catalog.json');
const files = [
  'index.html', 'contents.html', 'studies.html', '.nojekyll',
  'library.css', 'library.js', 'reader.css', 'reader.js', 'studies.css', 'studies.js',
  ...books.map(book => path.join(decodeURIComponent(book.url), 'index.html')),
];
for (const file of files) {
  const info = fs.statSync(path.join('dist', file), { throwIfNoEntry: false });
  if (!info?.isFile() || (file !== '.nojekyll' && !info.size)) {
    throw new Error('构建文件缺失或为空：' + file);
  }
}
NODE

printf '\n构建检查通过，静态网站已生成在 %s/dist/\n' "$PWD"
