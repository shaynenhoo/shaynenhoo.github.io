(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const spread = byId('spread');
  const leaves = [...spread.querySelectorAll('section.leaf')];
  const blank = byId('empty-leaf');
  const previous = byId('prev');
  const next = byId('next');
  const status = byId('page-status');
  const progress = byId('progress');
  const compact = window.matchMedia('(max-width: 760px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const contents = byId('contents-dialog');
  const contentsLinks = [...contents.querySelectorAll('[data-page]')];
  const imageDialog = byId('image-dialog');
  const markButton = byId('mark-button');
  let page = 0;
  let motion = null;
  const perSpread = () => compact.matches ? 1 : 2;
  const firstVisible = index => Math.floor(index / perSpread()) * perSpread();
  const lastIndex = leaves.length - 1;

  function draw() {
    const first = firstVisible(page);
    const last = Math.min(lastIndex, first + perSpread() - 1);
    leaves.forEach((leaf, index) => {
      leaf.hidden = index < first || index > last;
      leaf.classList.toggle('left', index === first);
      leaf.classList.toggle('right', index > first);
    });
    blank.hidden = compact.matches || last !== first;
    blank.classList.add('right');
    previous.disabled = first === 0;
    next.disabled = last === lastIndex;
    status.textContent = '第 ' + (first === last ? first + 1 : (first + 1) + '–' + (last + 1)) + ' 页 / 共 ' + leaves.length + ' 页';
    progress.value = last + 1;
    contentsLinks.forEach((link, index) => {
      if (index === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function removeMotion() {
    if (motion) motion.remove();
    motion = null;
  }

  function copyLeaf(leaf, reverse = false) {
    const copy = leaf.cloneNode(true);
    copy.hidden = false;
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    copy.classList.toggle('reverse', reverse);
    copy.inert = true;
    const source = leaf.querySelector('.page-prose');
    if (source) copy.dataset.scroll = source.scrollTop;
    return copy;
  }

  function setPage(index, animate = true, updateHash = true) {
    const requested = Math.max(0, Math.min(lastIndex, index));
    const before = firstVisible(page);
    const after = firstVisible(requested);
    const forward = after > before;
    const shouldTurn = animate && !reducedMotion.matches && before !== after;
    removeMotion();
    let turn;
    if (shouldTurn) {
      const oldIndex = forward ? Math.min(lastIndex, before + perSpread() - 1) : before;
      turn = document.createElement('div');
      turn.className = 'turning-leaf ' + (forward ? 'forward' : 'backward');
      turn.setAttribute('aria-hidden', 'true');
      turn.inert = true;
      turn.append(copyLeaf(leaves[oldIndex]));
    }
    page = requested;
    draw();
    if (updateHash) {
      const hash = '#page-' + (requested + 1);
      if (location.hash !== hash) {
        try { history.replaceState(null, '', hash); }
        catch { location.hash = hash; }
      }
    }
    if (turn) {
      if (!compact.matches) {
        const reverse = forward ? after : after + 1;
        turn.append(copyLeaf(leaves[reverse] || blank, true));
      }
      spread.append(turn);
      turn.querySelectorAll('[data-scroll]').forEach(leaf => {
        leaf.querySelector('.page-prose').scrollTop = Number(leaf.dataset.scroll);
      });
      motion = turn;
      turn.addEventListener('animationend', () => {
        if (turn === motion) removeMotion();
      }, {once: true});
    }
    if (compact.matches && before !== after && spread.getBoundingClientRect().top < 0) {
      spread.scrollIntoView({block: 'start', behavior: 'instant'});
    }
  }

  function flip(direction) {
    if ((direction < 0 && previous.disabled) || (direction > 0 && next.disabled)) return;
    setPage(firstVisible(page) + direction * perSpread());
  }

  function fromHash() {
    let fragment;
    try { fragment = decodeURIComponent(location.hash.slice(1)); }
    catch { return; }
    if (!fragment) {
      setPage(0, false, false);
      return;
    }
    const target = byId(fragment);
    const index = leaves.indexOf(target?.closest('section.leaf'));
    if (index < 0) return;
    setPage(index, false, false);
    if (target !== leaves[index]) requestAnimationFrame(() => target.scrollIntoView({block: 'nearest'}));
  }

  document.body.classList.add('enhanced');
  draw();
  fromHash();
  window.addEventListener('hashchange', fromHash);
  compact.addEventListener('change', () => { removeMotion(); draw(); });
  previous.addEventListener('click', () => flip(-1));
  next.addEventListener('click', () => flip(1));
  document.addEventListener('keydown', event => {
    if (contents.open || imageDialog.open || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest('input, textarea, select, [contenteditable="true"], pre, table')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      flip(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  let touch = null;
  spread.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || event.target.closest('a,button,input,pre,table')) {
      touch = null;
      return;
    }
    touch = {x: event.touches[0].clientX, y: event.touches[0].clientY};
  }, {passive: true});
  spread.addEventListener('touchcancel', () => { touch = null; }, {passive: true});
  spread.addEventListener('touchend', event => {
    if (!touch || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 64 && Math.abs(dx) > 1.6 * Math.abs(dy) && !window.getSelection()?.toString()) {
      flip(dx < 0 ? 1 : -1);
    }
  }, {passive: true});

  byId('open-contents').addEventListener('click', () => {
    contents.showModal();
    contentsLinks[page]?.focus();
  });
  contentsLinks.forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    contents.close();
    setPage(Number(link.dataset.page));
  }));
  [contents, imageDialog].forEach(dialog => {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  });
  const fullImage = byId('full-image');
  const imageCaption = byId('image-caption');
  spread.querySelectorAll('img').forEach(img => {
    if (img.closest('a')) return;
    img.classList.add('image-zoom');
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-haspopup', 'dialog');
    img.setAttribute('aria-label', '放大' + (img.alt || '图片'));
    const openImage = () => {
      fullImage.src = img.currentSrc || img.src;
      fullImage.alt = img.alt;
      imageCaption.textContent = img.alt || '图片预览';
      imageDialog.showModal();
    };
    img.addEventListener('click', openImage);
    img.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openImage();
      }
    });
  });
  imageDialog.addEventListener('close', () => fullImage.removeAttribute('src'));

  const marksKey = 'cmf-bookmarks-v1';
  const id = document.body.dataset.bookId;
  let memoryMarks = [];
  function readMarks() {
    try {
      const stored = JSON.parse(localStorage.getItem(marksKey) || '[]');
      if (Array.isArray(stored)) memoryMarks = stored.filter(item => typeof item === 'string');
    } catch { /* Browser storage may be unavailable. The tab keeps its selection. */ }
    return memoryMarks;
  }
  function showMark(marks) {
    const marked = marks.includes(id);
    const text = marked ? '已加书签' : '加入书签';
    markButton.querySelector('span').textContent = text;
    markButton.setAttribute('aria-pressed', String(marked));
    markButton.setAttribute('aria-label', marked ? '移除书签' : '加入书签');
  }
  markButton.addEventListener('click', () => {
    const marks = readMarks();
    memoryMarks = marks.includes(id) ? marks.filter(item => item !== id) : [...marks, id];
    try { localStorage.setItem(marksKey, JSON.stringify(memoryMarks)); }
    catch { /* Private browsing can make storage read-only. */ }
    showMark(memoryMarks);
  });
  window.addEventListener('storage', event => {
    if (event.key === marksKey || event.key === null) showMark(readMarks());
  });
  showMark(readMarks());
})();
