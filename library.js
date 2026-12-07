'use strict';

const paths = {
  prev: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/>',
  book: '<path d="M12 6.3C8.7 4.2 5.7 4 2.5 4.6v14c3.6-.7 6.1-.3 9.5 1.4 3.4-1.7 5.9-2.1 9.5-1.4v-14C18.3 4 15.3 4.2 12 6.3Zm0 0V20"/>',
  shelf: '<path d="M3.5 4h3v16h-3zM9 4h3v16H9zM14 5l3-.8 4 15-3 .8z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3.5 6h.5m-.5 6h.5m-.5 6h.5"/>',
  all: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  notes: '<path d="M5 3.5h13a1 1 0 0 1 1 1v15H6a2 2 0 0 1-2-2v-12a2 2 0 0 1 1-2Zm2 0v16m3-11h6m-6 3h4"/>',
  works:
    '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7M3 12c6 2 12 2 18 0m-9 0v3"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  lab: '<path d="M8 3h8m-6 0v6L4.5 18a1.6 1.6 0 0 0 1.4 2.5h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3m-7 11h10"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  mark: '<path d="M6 3.5h12v17L12 17l-6 3.5z"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
};
const byId = (id) => document.getElementById(id);
const svg = (name) => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>';
const safe = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );
const categoryMeta = {
  设计师手记: ['notes', 'FIELD NOTES'],
  设计作品: ['works', 'DESIGN WORKS'],
  材料研究: ['layers', 'MATERIAL STUDIES'],
  工艺实验: ['lab', 'PROCESS LAB'],
};
const jackets = [
  ['#70323e', '#fff1dd'],
  ['#dfc8a6', '#382b23'],
  ['#545e48', '#faf0da'],
  ['#d2d0c6', '#282a29'],
  ['#a77c42', '#fff5df'],
  ['#536976', '#fbf5e5'],
  ['#dfc9a1', '#443323'],
  ['#59434d', '#fbf1df'],
];
const compact = window.matchMedia('(max-width:700px)');
const keys = { marks: 'cmf-bookmarks-v1', view: 'cmf-library-view-v1' };
function readStore(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
const state = {
  books: [],
  categories: [],
  view: readStore(keys.view, 'shelf') === 'list' ? 'list' : 'shelf',
  top: '',
  nested: '',
  saved: false,
  studyTerms: new Map(),
};
const params = () => new URLSearchParams(location.search);
const fileURL = (url) => (location.protocol === 'file:' && url.endsWith('/') ? url + 'index.html' : url);
const pathOf = (book) => book.categories.join('/');
const readMarks = () => {
  const data = readStore(keys.marks, []);
  return Array.isArray(data) ? new Set(data) : new Set();
};

document.querySelectorAll('[data-icon]').forEach((node) => {
  node.outerHTML = svg(node.dataset.icon);
});
if (!/Mac|iPhone|iPad/.test(navigator.platform))
  byId('search-open').querySelector('kbd').textContent = 'Ctrl K';

function fromURL() {
  const query = params();
  state.saved = query.get('tab') === 'bookmarks';
  const category = query.get('category') || '';
  state.top = state.categories.includes(category.split('/')[0]) ? category.split('/')[0] : '';
  state.nested = state.top && category.includes('/') ? category : '';
}
function writeURL() {
  const url = new URL(location.href);
  if (state.saved) url.searchParams.set('tab', 'bookmarks');
  else url.searchParams.delete('tab');
  if (state.top) url.searchParams.set('category', state.nested || state.top);
  else url.searchParams.delete('category');
  url.hash = 'collection';
  if (location.href !== url.href) history.pushState({}, '', url);
}
function switchSection(saved, scroll = true) {
  state.saved = saved;
  state.top = '';
  state.nested = '';
  writeURL();
  draw();
  if (scroll) byId('collection').scrollIntoView({ block: 'start' });
}
function bookCover(book) {
  const ordinal = state.books.indexOf(book) + 1;
  const series = categoryMeta[book.category]?.[1] || 'CMF LIBRARY';
  const index = Number(book.order);
  const styleNo = Number.isInteger(index) && index >= 1 && index <= 8 ? index : ((ordinal - 1) % 8) + 1;
  const palette = [...jackets[styleNo - 1]];
  if (/^#[a-f0-9]{6}$/i.test(book.color)) {
    palette[0] = book.color;
    const [r, g, b] = book.color
      .slice(1)
      .match(/../g)
      .map((n) => parseInt(n, 16));
    palette[1] = r * 0.299 + g * 0.587 + b * 0.114 > 155 ? '#30261e' : '#fff5df';
  }
  const art = book.cover
    ? '<img class="cover-img" src="' +
      safe(book.cover) +
      '" alt="" loading="' +
      (ordinal <= 4 ? 'eager' : 'lazy') +
      '">'
    : '<div class="cover-art">' + svg('book') + '</div>';
  return (
    '<div class="book-slot"><a class="cover" style="--jacket:' +
    palette[0] +
    ';--type:' +
    palette[1] +
    '" data-design="' +
    styleNo +
    '" href="' +
    safe(fileURL(book.url)) +
    '" aria-label="翻开《' +
    safe(book.title) +
    '》">' +
    '<div class="cover-head"><div class="cover-top"><span class="cover-series" lang="en">' +
    series +
    '</span><span class="cover-no" lang="en">Vol. ' +
    String(ordinal).padStart(2, '0') +
    '</span></div>' +
    '<h3>' +
    safe(book.title) +
    '</h3><span class="cover-sub" lang="en">' +
    safe(book.englishTitle || book.subtitle) +
    '</span></div>' +
    art +
    '<div class="cover-imprint"><span>' +
    safe(book.category || '馆藏') +
    '</span><span class="cover-date">' + safe(book.date) + '</span></div></a></div>'
  );
}
function thumb(book) {
  return book.cover ? '<img src="' + safe(book.cover) + '" alt="" loading="lazy">' : svg('book');
}
function catalogItem(book) {
  return (
    '<a class="catalog-item" href="' +
    safe(fileURL(book.url)) +
    '">' +
    thumb(book) +
    '<div><small>' +
    safe(book.categories.join(' / ') || '馆藏') +
    '</small><h3>' +
    safe(book.title) +
    '</h3><p>' +
    safe(book.description) +
    '</p></div><time>' +
    safe(book.date) +
    '</time></a>'
  );
}
function draw() {
  const saved = readMarks();
  const available = state.books.filter((book) => !state.saved || saved.has(book.id));
  const filtered = available.filter(
    (book) =>
      (!state.top || book.category === state.top) &&
      (!state.nested || pathOf(book) === state.nested || pathOf(book).startsWith(state.nested + '/')),
  );
  const topNames = state.categories.filter((name) => available.some((book) => book.category === name));
  const firstLabel = state.saved ? '全部书签' : '全部藏书';
  byId('categories').innerHTML = ['', ...topNames]
    .map(
      (name) =>
        '<button type="button" class="category" data-category="' +
        safe(name) +
        '" aria-pressed="' +
        (state.top === name) +
        '">' +
        svg(categoryMeta[name]?.[0] || (name ? 'folder' : 'all')) +
        safe(name || firstLabel) +
        '</button>',
    )
    .join('');
  const nestedPaths = new Set();
  available
    .filter((book) => book.category === state.top)
    .forEach((book) => {
      for (let i = 2; i <= book.categories.length; i++)
        nestedPaths.add(book.categories.slice(0, i).join('/'));
    });
  const sub = byId('subcategories');
  sub.hidden = !nestedPaths.size;
  sub.innerHTML = nestedPaths.size
    ? '<span>子分类</span>' +
      ['', ...nestedPaths]
        .map(
          (path) =>
            '<button class="nested" type="button" data-path="' +
            safe(path) +
            '" aria-pressed="' +
            (state.nested === path) +
            '">' +
            safe(path ? path.split('/').slice(1).join(' / ') : '全部') +
            '</button>',
        )
        .join('')
    : '';
  byId('total').textContent = '共 ' + filtered.length + ' 本' + (state.saved ? '书签' : '藏书');
  byId('collection-title').textContent = state.saved ? '我的书签' : '馆藏书架';
  document.querySelector('.title-gloss').textContent = state.saved ? 'Bookmarks' : 'Book Collection';
  for (const [id, active] of [
    ['library-nav', !state.saved],
    ['bookmarks-nav', state.saved],
  ]) {
    byId(id).classList.toggle('is-current', active);
    if (active) byId(id).setAttribute('aria-current', 'page');
    else byId(id).removeAttribute('aria-current');
  }
  for (const kind of ['shelf', 'list'])
    byId(kind + '-view').setAttribute('aria-pressed', String(state.view === kind));
  if (!filtered.length) {
    const isSaved = state.saved && !available.length;
    byId('holdings').innerHTML =
      '<div class="empty">' +
      svg(isSaved ? 'mark' : 'book') +
      '<h3>' +
      (isSaved ? '书签架还是空的' : '这个书架暂时没有藏书') +
      '</h3><p>' +
      (isSaved ? '阅读时点击「加入书签」，即可在这里找到那本书。' : '选择其他分类，继续翻阅馆藏。') +
      '</p><button type="button" id="empty-return">浏览全部藏书</button></div>';
    byId('empty-return').onclick = () => switchSection(false, false);
  } else if (state.view === 'list') {
    byId('holdings').innerHTML = '<div class="catalog-list">' + filtered.map(catalogItem).join('') + '</div>';
  } else {
    const size = compact.matches ? 2 : 4,
      rows = [];
    for (let i = 0; i < filtered.length; i += size)
      rows.push(
        '<div class="shelf-row"><div class="book-grid">' +
          filtered
            .slice(i, i + size)
            .map(bookCover)
            .join('') +
          '</div><div class="ledge" aria-hidden="true"></div></div>',
      );
    byId('holdings').innerHTML = rows.join('');
  }
}
function search() {
  const query = byId('search-field').value.trim().toLocaleLowerCase();
  const terms = query.split(/\s+/).filter(Boolean);
  const matches = state.books.filter((book) => {
    const words = [
      book.title,
      book.subtitle,
      book.englishTitle,
      book.description,
      ...book.categories,
      ...book.tags,
      state.studyTerms.get(book.id) || '',
    ]
      .join(' ')
      .toLocaleLowerCase();
    return terms.every((term) => words.includes(term));
  });
  byId('search-results').innerHTML =
    '<p aria-live="polite" class="result-count">' +
    (matches.length ? '找到 ' + matches.length + ' 本藏书' : '没有匹配的藏书，请试试其他关键词。') +
    '</p>' +
    matches
      .map(
        (book) =>
          '<a class="result" href="' +
          safe(fileURL(book.url)) +
          '">' +
          thumb(book) +
          '<div><strong>' +
          safe(book.title) +
          '</strong><small>' +
          safe(book.categories.join(' / ')) +
          '</small></div></a>',
      )
      .join('');
}
function openSearch() {
  if (document.querySelector('dialog[open]')) return;
  search();
  byId('search-dialog').showModal();
  byId('search-field').focus();
}
byId('search-field').addEventListener('input', search);
byId('search-open').onclick = openSearch;
byId('about-open').onclick = () => byId('about-dialog').showModal();
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.onclick = (event) => {
    if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      )
        dialog.close();
    }
  };
});
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
});
byId('categories').onclick = (event) => {
  const choice = event.target.closest('button');
  if (choice) {
    state.top = choice.dataset.category;
    state.nested = '';
    writeURL();
    draw();
    byId('categories').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
};
byId('subcategories').onclick = (event) => {
  const choice = event.target.closest('button');
  if (choice) {
    state.nested = choice.dataset.path;
    writeURL();
    draw();
    byId('subcategories').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
};
for (const kind of ['shelf', 'list'])
  byId(kind + '-view').onclick = () => {
    state.view = kind;
    try {
      localStorage.setItem(keys.view, JSON.stringify(kind));
    } catch {}
    draw();
  };
for (const [id, saved] of [
  ['library-nav', false],
  ['bookmarks-nav', true],
  ['browse', false],
])
  byId(id).onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchSection(saved, id !== 'library-nav');
    if (id === 'library-nav')
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
      });
  };
compact.addEventListener('change', () => {
  if (state.books.length) draw();
});
window.addEventListener('popstate', () => {
  fromURL();
  draw();
});
window.addEventListener('pageshow', () => {
  if (state.books.length) draw();
});
window.addEventListener('storage', (event) => {
  if (event.key === keys.marks) draw();
});
function showResearch(boards) {
  if (!Array.isArray(boards?.styles) || !Array.isArray(boards.records)) return;
  const { styles, records } = boards;
  const styleById = new Map(styles.map(style => [style.id, style]));
  const recordById = new Map(records.map(record => [record.id, record]));
  for (const record of records) {
    const style = styleById.get(record.styleId);
    state.studyTerms.set(record.id, [style?.id, style?.name, ...(record.keywords || [])].filter(Boolean).join(' '));
  }
  if (styles.length) {
    byId('style-links').innerHTML = styles.map(style => {
      const marker = /^#[a-f\d]{6}$/i.test(style.color) ? style.color : '#746a5e';
      return '<a class="style-key" href="./studies.html#' + encodeURIComponent(style.id) + '">' +
        '<i class="style-swatch" aria-hidden="true" style="--swatch:' + marker + '"></i>' +
        '<small>' + safe(style.id) + '</small><span>' + safe(style.name) + '</span></a>';
    }).join('');
    byId('style-index').hidden = false;
  }

  const exhibits = state.books.filter(book => recordById.get(book.id)?.image);
  if (!exhibits.length) return;
  let position = Math.max(0, exhibits.findIndex(book => book.category === '设计作品'));
  function renderExhibit() {
    const book = exhibits[position];
    const record = recordById.get(book.id);
    const style = styleById.get(record.styleId);
    const link = safe(fileURL(book.url));
    const hasCover = Boolean(book.cover && book.cover !== record.image);
    const imageCredit = [record.imageType, /ImageGen|AI\s*生成/i.test(record.source || '') ? 'AI 生成' : ''].filter(Boolean).join(' · ');
    const coverImage = hasCover ? '<img src="' + safe(book.cover) + '" alt="" decoding="async">' : '';
    byId('spotlight-images').innerHTML =
      '<a class="sample-view" href="' + link + '" aria-label="翻开《' + safe(book.title) + '》">' +
        '<img src="' + safe(record.image) + '" alt="' + safe(record.alt) + '" decoding="async" fetchpriority="high">' +
        (imageCredit ? '<span class="sample-credit">' + safe(imageCredit) + '</span>' : '') + '</a>' +
      '<a class="sample-note' + (hasCover ? '' : ' text-only') + '" href="' + link + '">' +
        coverImage + '<div class="sample-copy">' +
          (style ? '<span class="sample-style">' + safe(style.id) + ' / ' + safe(style.name) + '</span>' : '') +
          '<h2>' + safe(book.title) + '</h2>' +
          (book.englishTitle ? '<span class="sample-english" lang="en">' + safe(book.englishTitle) + '</span>' : '') +
        '</div></a>';
    byId('spotlight-status').innerHTML = '<span class="visually-hidden">' + safe(book.title) + '，</span>' +
      safe([book.category, record.dateLabel || book.date].filter(Boolean).join('  /  '));
    byId('spotlight-position').textContent = String(position + 1).padStart(2,'0') + ' / ' + String(exhibits.length).padStart(2,'0');
  }
  for (const [id, step] of [['spotlight-prev',-1],['spotlight-next',1]]) {
    byId(id).onclick = () => {
      position = (position + step + exhibits.length) % exhibits.length;
      renderExhibit();
    };
  }
  byId('spotlight-pager').hidden = exhibits.length < 2;
  byId('spotlight-bar').hidden = false;
  renderExhibit();
}

async function init() {
  const embedded = byId('catalog-data')?.textContent.trim();
  const data = embedded
    ? JSON.parse(embedded)
    : await fetch('./catalog.json').then((response) => {
        if (!response.ok) throw Error('catalog');
        return response.json();
      });
  state.books = data.books;
  state.categories = [...new Set(state.books.map((book) => book.category).filter(Boolean))];
  const profile = state.books.find((book) => book.category === '设计师手记') || state.books[0];
  if (profile) {
    byId('about-profile').href = fileURL(profile.url);
  } else {
    byId('about-profile').hidden = true;
  }
  fromURL();
  draw();
  showResearch(data.boards);
}
init().catch(() => {
  byId('holdings').innerHTML =
    '<p class="empty">书架加载失败。请刷新页面，或打开<a href="./contents.html"><u>静态目录</u></a>。</p>';
});
