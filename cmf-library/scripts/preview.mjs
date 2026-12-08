import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { access, readdir, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(project, 'dist');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8'
};

function options(args) {
  let port = process.env.PORT;
  let watch = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--watch') watch = true;
    else if (arg === '--port') port = args[++i] ?? '';
    else if (arg.startsWith('--port=')) port = arg.slice(7);
    else throw new Error('未知参数 ' + arg);
  }
  if (port !== undefined && (!/^\d+$/.test(port) || Number(port) > 65535)) {
    throw new Error('--port 应为 0 到 65535 的整数。');
  }
  return { watch, port: Number(port ?? 4173), autoPort: port === undefined };
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function outsideRoot(root, file) {
  const relative = path.relative(root, file);
  return relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative);
}

async function serve(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Method not allowed');
  }
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.includes('\0') || pathname.includes('\\')) return sendText(res, 400, 'Bad path');
    const root = await realpath(output);
    let file = await realpath(path.resolve(root, '.' + pathname));
    if (outsideRoot(root, file)) return sendText(res, 403, 'Forbidden');
    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(308, { Location: url.pathname + '/' + url.search });
        return res.end();
      }
      file = await realpath(path.join(file, 'index.html'));
      if (outsideRoot(root, file)) return sendText(res, 403, 'Forbidden');
    }
    const info = await stat(file);
    if (!info.isFile()) return sendText(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(file), res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return res.destroy();
    if (error instanceof URIError || error.code === 'ERR_INVALID_URL') return sendText(res, 400, 'Bad URL');
    if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) return sendText(res, 404, 'Not found');
    console.error(error);
    sendText(res, 500, 'Preview error');
  }
}

async function build() {
  const child = spawn(process.execPath, [path.join(project, 'scripts/build.mjs')], {
    cwd: project, stdio: 'inherit'
  });
  const [code] = await once(child, 'exit');
  return code === 0;
}

async function fingerprint() {
  const files = [];
  async function scan(dir) {
    try {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) await scan(file);
        if (entry.isFile()) {
          const info = await stat(file, { bigint: true });
          files.push([file, String(info.size), String(info.mtimeNs)]);
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  for (const dir of ['content', 'public', 'scripts', 'templates']) await scan(path.join(project, dir));
  return JSON.stringify(files.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

async function main() {
  const { port, watch, autoPort } = options(process.argv.slice(2));
  let lastState;
  if (watch) {
    lastState = await fingerprint();
    if (!await build()) console.error('首次构建失败。修正文件后将自动重试。');
  } else {
    await access(path.join(output, 'index.html')).catch(() => {
      throw new Error('请先运行 npm run build 生成 dist/index.html，再启动预览。');
    });
  }

  const server = createServer(serve);
  async function listen(selectedPort) {
    server.listen(selectedPort, '127.0.0.1');
    await once(server, 'listening');
  }
  try {
    await listen(port);
  } catch (error) {
    if (error.code !== 'EADDRINUSE' || !autoPort) throw error;
    await listen(0);
  }
  console.log('材质书房  http://127.0.0.1:' + server.address().port + '/');
  if (!watch) return;
  console.log('正在监听文章、图片和模板。保存后刷新浏览器即可阅读。');
  for (;;) {
    await delay(700);
    const current = await fingerprint();
    if (current === lastState) continue;
    lastState = current;
    if (!await build()) console.error('本次构建失败。修正文件后将自动重试。');
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
