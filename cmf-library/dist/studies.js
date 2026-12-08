'use strict';

const pendingStyle = { id: 'pending', name: '待归类', english: 'Open file', color: '#77736b', definition: '暂存归类证据尚待补充的文章。' };
const pageRoot = document.querySelector('#plate-view');
const originalSize = new URLSearchParams(location.search).get('export') === '1';
document.documentElement.classList.toggle('original-size', originalSize);

const escapeText = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const number = (value) => String(value).padStart(2, '0');
const safeColor = (value) => /^#[0-9a-f]{6}$/i.test(value) ? value : '#77736b';
const byId = (id) => document.getElementById(id);
const chunks = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

function resource(url, article = false) {
  if (!url) return '';
  try {
    const resolved = new URL(url, document.baseURI);
    if (!['http:', 'https:', 'file:'].includes(resolved.protocol)) return '';
    if (article && location.protocol === 'file:' && resolved.pathname.endsWith('/')) resolved.pathname += 'index.html';
    return escapeText(resolved.href);
  } catch { return ''; }
}

function period(records) {
  const dates = records.filter(record => record.date).map(record => record.dateLabel);
  if (!dates.length) return '日期待考';
  const range = dates[0] === dates.at(-1) ? dates[0] : dates[0] + ' — ' + dates.at(-1);
  return range + (dates.length < records.length ? ' · 含日期待考' : '');
}

function time(record) {
  return record.date ? '<time datetime="' + escapeText(record.date) + '">' + escapeText(record.dateLabel) + '</time>' : '<span>日期待考</span>';
}

function image(record, className = '') {
  const src = resource(record?.image);
  return src ? '<img class="' + className + '" src="' + src + '" alt="' + escapeText(record.alt || record.title) + '" decoding="async">' : '<span class="no-image">暂缺配图</span>';
}

function source(record, label) {
  return '<a class="source" href="' + resource(record.url, true) + '" title="' + escapeText(record.source || record.title) + '">' +
    escapeText(label || ('《' + record.title + '》')) + '</a>';
}

function styleChip(style, code = true) {
  return '<span class="style-key" style="--ink:' + safeColor(style.color) + '"><i></i>' +
    (code && style.id !== 'pending' ? '<span class="style-code">' + escapeText(style.id) + '</span>' : '') + escapeText(style.name) + '</span>';
}

function timeline(page) {
  const records = page.records;
  if (!records.length) return '<p class="notice">馆藏中暂无研究文章。</p>';
  const tracks = page.styles.filter(style => records.some(record => (record.styleId || 'pending') === style.id));
  const dates = records.map(record => '<div class="axis-date">' + time(record) + '</div>').join('');
  const rows = tracks.map(style => {
    const cells = records.map(record => {
      if ((record.styleId || 'pending') !== style.id) return '<div class="empty-node" aria-hidden="true"></div>';
      return '<div class="node"><a href="' + resource(record.url, true) + '">' +
        image(record, 'node-image') + '<span class="node-text"><span class="mobile-time">' + time(record) + '</span><b>' +
        escapeText(record.title) + '</b></span></a></div>';
    }).join('');
    return '<div class="track" style="--ink:' + safeColor(style.color) + '"><a class="track-name" href="#' + escapeText(style.id) + '">' +
      styleChip(style, false) + '</a>' + cells + '</div>';
  }).join('');
  return '<div class="timeline" style="--slots:' + records.length + '"><div class="track axis"><span class="axis-label">文章发布日期</span>' + dates + '</div>' + rows + '</div>';
}

function sample(record) {
  const observations = (record.features || []).map((value, i) => '<li><b>' + escapeText(record.keywords[i] || '观察') + '</b><span>' +
    escapeText(value) + '</span></li>').join('');
  const origin = /ImageGen|AI\s*生成/i.test(record.source || '') ? 'AI 生成 · ' : '';
  const part = record.parts > 1 ? '<span>笔记 ' + record.part + ' / ' + record.parts + '</span>' : '';
  return '<section class="sample"><header><div class="sample-date">' + time(record) + '<span>' + escapeText(record.category) + '</span>' + part + '</div>' +
    '<h3>' + source(record, record.title) + '</h3></header><div class="comparison"><figure>' +
    image(record, 'sample-image') + '<figcaption>' + origin + escapeText(record.imageType || '图像待补') + '</figcaption></figure><div class="evidence">' +
    (observations ? '<ul>' + observations + '</ul>' : '') + (record.reason ? '<p class="reason">' + escapeText(record.reason) + '</p>' : '') + '</div></div>' +
    '<div class="sample-source">' + source(record, '阅读原文') +
    (record.source ? '<span>' + escapeText(record.source) + '</span>' : '') + '</div></section>';
}

function details(page) {
  return '<div class="details-grid" style="--count:' + page.records.length + '">' + page.records.map(sample).join('') + '</div>';
}

function styleSummary(style, allRecords) {
  const records = allRecords.filter(record => record.styleId === style.id);
  const representative = records.find(record => record.image);
  const dated = records.filter(record => record.date);
  const first = dated[0], last = dated.at(-1);
  const sequence = first && last && first.date !== last.date
    ? '<p class="sequence">' + escapeText(first.dateLabel) + ' 的' + source(first) + '记录“' + escapeText(first.keywords[0]) + '”。' +
      escapeText(last.dateLabel) + ' 的' + source(last) + (first.keywords[0] === last.keywords[0] ? '也记录了这一特征。' : '关注“' + escapeText(last.keywords[0]) + '”。') + '</p>'
    : '<p class="sequence">本组发表时间为 ' + escapeText(period(records)) + '。</p>';
  return '<section class="summary-card" style="--ink:' + safeColor(style.color) + '"><a class="summary-name" href="#' +
    escapeText(style.id) + '">' + styleChip(style) + '</a><div class="summary-evidence"><figure>' + (representative ? image(representative) : '') +
    '</figure><div><p>' + escapeText(style.definition) + '</p><ul class="key-list">' + style.keywords.slice(0, 5).map(word => '<li>' + escapeText(word) + '</li>').join('') +
    '</ul></div></div>' + sequence + '<div class="summary-sources"><span>代表图</span>' + (representative ? source(representative) : '待补') +
    '<time>' + escapeText(representative?.dateLabel) + '</time></div></section>';
}

function sharedSummary(terms, records) {
  if (!terms.length) return '';
  return '<div class="shared"><h3>跨风格关键词</h3><div class="terms">' + terms.map(term => {
    const matching = records.filter(record => term.recordIds.includes(record.id));
    const styles = [...new Set(matching.map(record => record.styleId))];
    const examples = styles.map(id => matching.find(record => record.styleId === id));
    return '<div><b>' + escapeText(term.keyword) + '</b><p>' + escapeText(term.feature) + '</p><div class="term-sources">' +
      examples.map(record => source(record)).join('') + '</div></div>';
  }).join('') + '</div></div>';
}

function fragments(value) {
  const chars = Array.from(value || '');
  const pieces = [];
  while (chars.length > 72) {
    const stop = chars.slice(0, 72).map((char, i) => /[。！？；，、.?!,;\s]/u.test(char) ? i + 1 : 0)
      .filter(i => i >= 40).at(-1) || 72;
    pieces.push(chars.splice(0, stop).join(''));
  }
  if (chars.length) pieces.push(chars.join(''));
  return pieces;
}

function detailPages(records) {
  const spreads = [];
  let group = [];
  for (const record of records) {
    const notes = [];
    const add = (key, text, reason = false) => {
      for (const fragment of fragments(text)) notes.push({ key, fragment, reason });
    };
    record.features.forEach((text, i) => add(record.keywords[i] || '观察', text));
    add('', record.reason, true);
    const parts = [];
    let current, used = 0;
    for (const note of notes) {
      const cost = Array.from(note.fragment + note.key).length + 8;
      if (!current || used + cost > 165) {
        current = { ...record, features: [], keywords: [], reason: '' };
        parts.push(current);
        used = 0;
      }
      used += cost;
      if (note.reason) current.reason += note.fragment;
      else {
        current.features.push(note.fragment);
        current.keywords.push(note.key);
      }
    }
    if (parts.length <= 1) {
      group.push(record);
      if (group.length === 3) {
        spreads.push(group);
        group = [];
      }
    } else {
      if (group.length) spreads.push(group);
      group = [];
      parts.forEach((part, i) => spreads.push([{ ...part, part: i + 1, parts: parts.length }]));
    }
  }
  if (group.length) spreads.push(group);
  return spreads;
}

function summary(page, data) {
  return '<div class="summaries" style="--count:' + Math.max(page.styles.length, 1) + '">' +
    page.styles.map(style => styleSummary(style, data.records)).join('') + '</div>' + sharedSummary(page.terms, data.records);
}

function pagesFor(data) {
  const pages = [];
  const pending = data.records.filter(record => !record.styleId);
  const allStyles = pending.length ? [...data.styles, pendingStyle] : data.styles;
  const groups = chunks(data.records, 8);
  if (!groups.length) groups.push([]);
  groups.forEach((records, i) => pages.push({
    id: i ? 'overview-' + (i + 1) : 'overview', group: 'overview', short: '时间总览', type: 'overview',
    title: '风格时间总览', english: 'PUBLICATION TIMELINE', part: i + 1, total: groups.length,
    description: data.dateBasis, records, styles: allStyles, range: period(records)
  }));
  for (const style of allStyles) {
    const members = data.records.filter(record => (record.styleId || 'pending') === style.id);
    const spreads = detailPages(members);
    spreads.forEach((records, i) => pages.push({
      id: style.id + (i ? '-' + (i + 1) : ''), group: style.id, short: style.name, type: 'detail',
      title: style.name, english: style.english, part: i + 1, total: spreads.length, style,
      description: style.definition, records, range: period(records)
    }));
  }
  const styleGroups = chunks(data.styles, 3);
  if (!styleGroups.length) styleGroups.push([]);
  styleGroups.forEach((styles, i) => pages.push({
    id: i ? 'summary-' + (i + 1) : 'summary', group: 'summary', short: '风格总结', type: 'summary',
    title: '风格特征与关键词', english: 'VISUAL SYNTHESIS', part: i + 1, total: styleGroups.length,
    description: '从馆藏图像归纳可见特征，点击代表文章可核对配图与原文。', styles,
    terms: i === styleGroups.length - 1 ? data.commonKeywords : [], range: period(data.records)
  }));
  return pages;
}

function draw(page, data, i, count) {
  const content = page.type === 'overview' ? timeline(page) : page.type === 'detail' ? details(page) : summary(page, data);
  const tag = page.style && page.group !== 'pending' ? page.style.id + ' / ' : '';
  const part = page.total > 1 ? ' · ' + page.part + ' / ' + page.total : '';
  return '<article class="plate ' + page.type + '" hidden data-board-page="' + escapeText(page.id) + '" aria-label="' +
    escapeText(page.title + part) + '" style="--ink:' + safeColor(page.style?.color || '#a44430') + '"><header class="plate-head"><div>' +
    '<div class="plate-kicker">' + escapeText(tag + page.english) + '</div><h2>' + escapeText(page.title + part) + '</h2></div>' +
    '<div class="plate-meta"><span class="date-range">' + escapeText(page.range) + '</span><p>' + escapeText(page.description) +
    '</p></div></header><div class="plate-body">' + content + '</div><footer class="plate-foot"><span>材质书房 · CMF 风格研究</span>' +
    '<span>' + (page.type === 'detail' ? '按文章发布日期排序 · 等距对照' : '范围为馆藏文章与其正文配图') +
    '</span><b>' + number(i + 1) + ' / ' + number(count) + '</b></footer></article>';
}

async function start() {
  const raw = byId('catalog-data').textContent.trim();
  const catalog = raw ? JSON.parse(raw) : await fetch('./catalog.json').then(response => {
    if (!response.ok) throw Error('无法读取馆藏');
    return response.json();
  });
  const data = catalog.boards;
  if (!data) throw Error('请重新构建研究图板');
  const pages = pagesFor(data);
  pageRoot.innerHTML = pages.map((page, i) => draw(page, data, i, pages.length)).join('');
  byId('board-index').innerHTML = pages.filter(page => page.part === 1).map(page =>
    '<a href="#' + escapeText(page.id) + '" data-group="' + escapeText(page.group) + '">' +
    (page.style ? styleChip(page.style, false) : escapeText(page.short)) + '</a>').join('');
  const plates = [...pageRoot.querySelectorAll('[data-board-page]')];
  const tabs = [...byId('board-index').querySelectorAll('a')];
  let index = 0;
  function update() {
    const id = location.hash.slice(1);
    index = Math.max(0, pages.findIndex(page => page.id === id));
    const current = pages[index];
    plates.forEach((plate, i) => { plate.hidden = i !== index; });
    tabs.forEach(tab => {
      if (tab.dataset.group === current.group) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    byId('previous').disabled = index === 0;
    byId('next').disabled = index === pages.length - 1;
    byId('original').href = '?export=1#' + current.id;
    byId('page-status').textContent = number(index + 1) + ' / ' + number(pages.length) + '　' + current.title;
    document.title = current.title + ' · 研究图板 · 材质书房';
  }
  function move(step) {
    const page = pages[index + step];
    if (page) location.hash = page.id;
  }
  byId('previous').onclick = () => move(-1);
  byId('next').onclick = () => move(1);
  document.querySelector('.skip').onclick = event => { event.preventDefault(); pageRoot.focus(); };
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  addEventListener('hashchange', update);
  update();
}

start().catch(() => {
  pageRoot.innerHTML = '<p class="notice">研究图板未能载入。请刷新页面，或从<a href="./contents.html">图书目录</a>阅读原文。</p>';
  document.querySelector('.viewer-foot').hidden = true;
});
