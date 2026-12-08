const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

const paths = {
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/>',
  library: '<path d="M4 4v16m4-16v16m4-16v16m3-15 5 14"/>',
  contents: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  previous: '<path d="m14.5 5-7 7 7 7"/>',
  next: '<path d="m9.5 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  book: '<path d="M12 6.5C8 3.5 4 4 2.5 4.5v14c3-.8 6.7-.3 9.5 1.5 2.8-1.8 6.5-2.3 9.5-1.5v-14C20 4 16 3.5 12 6.5Zm0 0V20"/>'
};

function icon(name) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>';
}

function folio(index) {
  return String(index + 1).padStart(2, '0');
}

export function renderReader({ book, pages, root }) {
  const base = root && !root.endsWith('/') ? root + '/' : root || './';
  const home = escape(base + 'index.html');
  const categories = Array.isArray(book.categories) ? book.categories : [];
  const category = escape(categories.length ? categories.join(' / ') : book.category);
  const title = escape(book.title);
  const subtitle = escape(book.subtitle);
  const source = book.cover && (/^(?:https?:\/\/|\/)/i.test(book.cover) ? book.cover : base + book.cover);
  const date = book.date ? '<time class="book-date" datetime="' + escape(book.date) + '">' + escape(book.date) + '</time>' : '';
  const cover = source ? '<figure class="frontispiece"><img src="' + escape(source) + '" alt="' + title + '封面图" decoding="async"></figure>' : '';
  const tags = Array.isArray(book.tags) ? book.tags.filter(Boolean) : [];
  const credits = [
    book.author && '<div><dt>作者</dt><dd>' + escape(book.author) + '</dd></div>',
    tags.length && '<div><dt>关键词</dt><dd>' + tags.map(tag => '<span>' + escape(tag) + '</span>').join('') + '</dd></div>'
  ].filter(Boolean).join('');
  const plate = cover || credits ? '<div class="plate-record">' + cover +
    (credits ? '<dl class="book-credits">' + credits + '</dl>' : '') + '</div>' : '';
  const titlePage = '<div class="title-content"><div class="book-dateline"><span class="book-category">' + (category || '馆藏') + '</span>' + date + '</div>' +
    '<h1>' + title + '</h1>' + (subtitle ? '<p class="book-subtitle">' + subtitle + '</p>' : '') +
    (book.description ? '<p class="book-description">' + escape(book.description) + '</p>' : '') + plate + '</div>';
  const leaves = [
    { title: '扉页', html: titlePage },
    ...pages.map((page, index) => {
      const heading = page.title || (index === 0 ? '正文' : '续页');
      const hasHeading = /^\s*(?:<!--[\s\S]*?-->\s*)*<h[1-6][\s>]/i.test(page.html);
      return { title: heading, html: (hasHeading ? '' : '<h2>' + escape(heading) + '</h2>') + page.html };
    })
  ];
  const sheets = leaves.map((page, index) => '<section class="leaf' + (index === 0 ? ' title-leaf' : '') + '" id="page-' + (index + 1) +
    '" aria-label="' + escape(page.title) + '，第 ' + (index + 1) + ' 页"><div class="folio-head"><span>' +
    (index === 0 ? '材质书房' : title) + '</span><i></i></div><div class="page-prose">' + page.html +
    '</div><div class="folio-foot"><span>' + (index === 0 ? 'CMF LIBRARY' : escape(page.title)) + '</span><b>' + folio(index) + '</b></div></section>').join('');
  const contents = leaves.map((page, index) => '<li><a href="#page-' + (index + 1) + '" data-page="' + index + '"><span>' +
    escape(page.title) + '</span><b>' + folio(index) + '</b></a></li>').join('');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fbf9f7"><meta name="description" content="${escape(book.description || book.title)}">
<title>${title} · 材质书房</title>
<link rel="icon" href="${escape(base)}images/brand.svg" type="image/svg+xml">
<link rel="stylesheet" href="${escape(base)}reader.css"><script defer src="${escape(base)}reader.js"></script>
</head>
<body data-book-id="${escape(book.id)}">
<header class="masthead"><div class="header-inner">
<a class="brand" href="${home}"><img src="${escape(base)}images/brand.svg" width="40" height="40" alt=""><span class="brand-text"><span class="brand-name">材质书房</span><span class="brand-en" lang="en">CMF LIBRARY</span></span></a>
<nav aria-label="阅读导航"><a class="shelf-link" href="${home}#collection">${icon('library')}<span>返回书架</span></a>
<button class="mark-button js-only" id="mark-button" type="button" aria-pressed="false">${icon('bookmark')}<span>加入书签</span></button></nav>
</div></header>
<main class="reader-main">
<div class="reader-heading"><div class="reader-location"><a href="${home}#collection">馆藏书架</a><span aria-hidden="true">/</span><span>${category || '藏书'}</span></div>
<button class="contents-button js-only" id="open-contents" type="button" aria-haspopup="dialog">${icon('contents')}章节目录</button></div>
<div id="spread" class="spread">${sheets}<div class="leaf empty-leaf" id="empty-leaf" hidden aria-hidden="true"></div></div>
<div class="turn-controls js-only" role="navigation" aria-label="翻页">
<button id="prev" class="turn-button" type="button">${icon('previous')}<span>上一页</span></button>
<div class="reading-progress"><span id="page-status" role="status" aria-live="polite"></span><progress id="progress" max="${leaves.length}" value="1" aria-label="阅读进度"></progress></div>
<button id="next" class="turn-button" type="button"><span>下一页</span>${icon('next')}</button></div>
</main>
<dialog id="contents-dialog" aria-labelledby="contents-title"><div class="dialog-heading"><div><p>章节目录</p><h2 id="contents-title">${title}</h2></div><button class="icon-button" data-close type="button" aria-label="关闭目录">${icon('close')}</button></div><ol class="contents-list">${contents}</ol></dialog>
<dialog id="image-dialog" aria-label="图片预览"><div class="image-toolbar"><span id="image-caption"></span><button class="icon-button" data-close type="button" aria-label="关闭图片预览">${icon('close')}</button></div><img id="full-image" alt=""></dialog>
</body></html>`;
}
