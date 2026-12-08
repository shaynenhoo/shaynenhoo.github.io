import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import { parse as parseYaml } from 'yaml';
import { renderReader } from './reader.mjs';
import { buildBoards } from './boards.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const content = path.join(project, 'content');
const publicDir = path.join(project, 'public');
const destination = path.join(project, 'dist');
const encodePath = (value) => value.split('/').map(encodeURIComponent).join('/');
const attr = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const isMarkdown = (file) => /\.md$/i.test(file);
const slug = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';

async function walk(dir, prefix = '') {
  const files = [];
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name, 'zh-CN'),
  )) {
    if (entry.name.startsWith('.')) continue;
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path.join(dir, entry.name), relative)));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

function splitFrontMatter(source, filename) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!/^---[ \t]*\n/.test(text)) return { fields: {}, body: text };
  const match = text.match(/^---[ \t]*\n([\s\S]*?)^---[ \t]*(?:\n|$)/m);
  if (!match) throw Error(filename + ' 的 YAML 信息缺少结束行 ---');
  const fields = parseYaml(match[1]) ?? {};
  if (typeof fields !== 'object' || Array.isArray(fields)) throw Error(filename + ' 的 YAML 须使用字段和值');
  return { fields, body: text.slice(match[0].length) };
}

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
md.block.ruler.before(
  'html_block',
  'pagebreak',
  (state, start, end, silent) => {
    const line = state.src.slice(state.bMarks[start] + state.tShift[start], state.eMarks[start]).trim();
    if (!/^<!--\s*pagebreak\s*-->$/i.test(line)) return false;
    if (!silent) {
      state.push('pagebreak', '', 0);
      state.line = start + 1;
    }
    return true;
  },
  { alt: ['paragraph', 'reference', 'blockquote'] },
);

function prepare(file, source) {
  const { fields, body } = splitFrontMatter(source, file);
  const id = file.replace(/\.md$/i, '');
  const parts = id.split('/');
  const categories = parts.slice(0, -1);
  if (!categories.length) categories.push('未分类');
  const tokens = md.parse(body, {});
  const firstHeading = tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1' ? tokens[1]?.content : '';
  const title = String(fields.title || firstHeading || parts.at(-1));
  if (firstHeading === title) tokens.splice(0, 3);
  const url = 'posts/' + encodePath(id) + '/';
  const firstParagraph = tokens.find(
    (token, i) =>
      token.type === 'inline' &&
      tokens[i - 1]?.type === 'paragraph_open' &&
      !token.children?.some((child) => child.type === 'image'),
  );
  const book = {
    id,
    title,
    categories,
    category: categories[0],
    url,
    subtitle: String(fields.subtitle || fields.englishTitle || ''),
    englishTitle: String(fields.englishTitle || fields.subtitle || ''),
    description: String(fields.description || firstParagraph?.content.slice(0, 100) || ''),
    author: String(fields.author || '材质书房'),
    date: String(fields.date || ''),
    tags: (Array.isArray(fields.tags) ? fields.tags : fields.tags ? [fields.tags] : []).map(String),
    order: fields.order != null && Number.isFinite(Number(fields.order)) ? Number(fields.order) : 1000000,
    color: /^#[a-f\d]{6}$/i.test(fields.color || '') ? fields.color : '',
    cover: '',
  };
  return {
    file,
    book,
    study: fields.study,
    tokens,
    coverSource: String(fields.cover || ''),
    root: '../'.repeat(parts.length + 1),
  };
}

function resolveReference(reference, article, fileSet, bookByFile) {
  if (!reference || reference.startsWith('#') || reference.startsWith('?')) return { same: reference };
  if (/^(?:https?:\/\/|\/\/|mailto:|tel:)/i.test(reference)) return { same: reference };
  if (/^[\w+.-]+:/.test(reference)) return { same: '' };
  const [, raw, suffix] = reference.match(/^([^?#]*)([\s\S]*)$/);
  const decoded = decodeURIComponent(raw);
  const fromRoot = decoded.startsWith('/');
  const local = path.posix.normalize(
    fromRoot ? decoded.replace(/^\/+/, '') : path.posix.join(path.posix.dirname(article.file), decoded),
  );
  if (local === '..' || local.startsWith('../'))
    throw Error(article.file + ' 中的本地链接超出了内容目录：' + reference);
  const target = bookByFile.get(local);
  if (target) return { route: target.book.url + 'index.html' + suffix };
  if (isMarkdown(local)) throw Error(article.file + ' 引用了不存在的文章 ' + reference);
  if (!fromRoot && fileSet.has(local)) return { route: 'content-files/' + encodePath(local) + suffix };
  return { route: encodePath(local) + suffix };
}

function convertTokens(tokens, article, resolve) {
  for (const token of tokens) {
    const attribute = token.type === 'image' ? 'src' : token.type === 'link_open' ? 'href' : null;
    if (attribute) {
      const original = token.attrGet(attribute);
      if (original) {
        const target = resolve(original, article);
        if (token.type === 'image' && !article.boardImage) {
          article.boardImage = {
            src: target.route || (/^(https?:)?\/\//i.test(target.same) ? target.same : ''),
            local: Boolean(target.route),
            alt: md.renderer.renderInlineAsText(token.children || [], md.options, {}),
          };
        }
        token.attrSet(attribute, target.same ?? article.root + target.route);
      }
    }
    if (token.children) convertTokens(token.children, article, resolve);
  }
}

function pagesFor(article, resolve) {
  const sections = [];
  const seenHeadings = new Map();
  let group = [],
    title = '正文';
  const finish = () => {
    if (group.length) sections.push({ title, html: md.renderer.render(group, md.options, {}) });
    group = [];
  };
  const { tokens } = article;
  convertTokens(tokens, article, resolve);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'pagebreak' && token.level === 0) {
      finish();
      title = '续页';
      continue;
    }
    if (token.type === 'heading_open') {
      const heading = tokens[i + 1].content;
      const base = slug(heading),
        count = seenHeadings.get(base) || 0;
      token.attrSet('id', count ? base + '-' + count : base);
      seenHeadings.set(base, count + 1);
      if (token.level === 0 && (token.tag === 'h2' || token.tag === 'h1')) {
        finish();
        title = heading;
      }
    }
    group.push(token);
  }
  finish();
  return sections;
}

function categoryList(books) {
  const entries = new Map();
  for (const book of books) {
    book.categories.forEach((name, index) => {
      const position = book.categories.slice(0, index + 1).join('/');
      if (!entries.has(position)) entries.set(position, { path: position, name, count: 0 });
      entries.get(position).count++;
    });
  }
  return [...entries.values()];
}
function staticContents(books) {
  const shelves = new Map();
  for (const book of books) {
    const shelf = book.categories.join(' / ');
    if (!shelves.has(shelf)) shelves.set(shelf, []);
    shelves.get(shelf).push(book);
  }
  const listings = [...shelves]
    .map(
      ([name, items]) =>
        '<section><h2>' +
        attr(name) +
        '</h2><ul>' +
        items
          .map((book) => '<li><a href="' + attr(book.url) + 'index.html">' + attr(book.title) + '</a></li>')
          .join('') +
        '</ul></section>',
    )
    .join('');
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>馆藏目录 · 材质书房</title><link rel="stylesheet" href="library.css"><main class="wrap collection static-contents"><a href="index.html">返回图书馆</a><h1>馆藏目录</h1>' +
    listings +
    '</main></html>'
  );
}

async function build() {
  const files = await walk(content);
  const fileSet = new Set(files);
  const articles = await Promise.all(
    files
      .filter(isMarkdown)
      .map(async (file) => prepare(file, await readFile(path.join(content, file), 'utf8'))),
  );
  articles.sort(
    (a, b) =>
      a.book.order - b.book.order ||
      b.book.date.localeCompare(a.book.date) ||
      a.book.id.localeCompare(b.book.id, 'zh-CN'),
  );
  const bookByFile = new Map(articles.map((article) => [article.file, article]));
  const resolve = (value, article) => resolveReference(value, article, fileSet, bookByFile);
  const staging = await mkdtemp(path.join(project, '.build-'));
  const next = path.join(staging, 'site'),
    previous = path.join(staging, 'previous');
  try {
    await cp(publicDir, next, { recursive: true });
    for (const file of files.filter((file) => !isMarkdown(file))) {
      const target = path.join(next, 'content-files', file);
      await mkdir(path.dirname(target), { recursive: true });
      await cp(path.join(content, file), target);
    }
    for (const article of articles) {
      if (article.coverSource) {
        const target = resolve(article.coverSource, article);
        article.book.cover = target.same ?? target.route;
      }
      const output = path.join(next, 'posts', ...article.book.id.split('/'));
      await mkdir(output, { recursive: true });
      await writeFile(
        path.join(output, 'index.html'),
        renderReader({ book: article.book, pages: pagesFor(article, resolve), root: article.root }),
      );
      if (article.boardImage?.local) {
        const imagePath = decodeURIComponent(article.boardImage.src.split(/[?#]/, 1)[0]);
        const imageFile = await stat(path.join(next, imagePath)).catch((error) => {
          if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
          return null;
        });
        if (!imageFile?.isFile()) article.boardImage = null;
      }
    }
    const books = articles.map((article) => article.book);
    const catalog = JSON.stringify({ books, categories: categoryList(books), boards: buildBoards(articles) });
    const embedded = catalog.replaceAll('<', '\\u003c');
    async function embedCatalog(filename) {
      const output = path.join(next, filename);
      const template = await readFile(output, 'utf8');
      const placeholder = '<script id="catalog-data" type="application/json"></script>';
      if (!template.includes(placeholder)) throw Error(filename + ' 缺少 catalog-data 占位元素');
      const html = template.replace(placeholder, () => '<script id="catalog-data" type="application/json">' + embedded + '</script>');
      await writeFile(output, html);
    }
    await Promise.all([
      writeFile(path.join(next, 'catalog.json'), catalog + '\n'),
      embedCatalog('index.html'),
      embedCatalog('studies.html'),
      writeFile(path.join(next, 'contents.html'), staticContents(books)),
      writeFile(path.join(next, '.nojekyll'), ''),
    ]);
    let saved = false;
    try {
      await rename(destination, previous);
      saved = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await rename(next, destination);
    } catch (error) {
      if (saved) await rename(previous, destination);
      throw error;
    }
    console.log('已生成 ' + books.length + ' 本藏书 → ' + destination);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
await build();
