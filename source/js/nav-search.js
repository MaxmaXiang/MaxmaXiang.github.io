/*!
 * 导航栏常驻搜索框（渐进增强）
 * 复用 Butterfly 本地搜索数据 /search.xml，输入即时下拉结果
 * 若 JS 未成功初始化，不会隐藏主题原有的搜索按钮
 */
(function () {
  'use strict';

  var PAGE_CONFIG = typeof GLOBAL_CONFIG !== 'undefined' ? GLOBAL_CONFIG : window.GLOBAL_CONFIG;
  var CONFIG = PAGE_CONFIG && PAGE_CONFIG.localSearch;
  if (!CONFIG || window.__navSearchReady || !window.fetch || !window.DOMParser) return;
  window.__navSearchReady = true;

  var DATA_PATH = CONFIG.path || '/search.xml';
  var MAX_ITEMS = 10;
  var SNIPPET_LEN = 120;
  var DEBOUNCE = 120;

  var entries = null;
  var loading = null;
  var items = [];
  var words = [];
  var active = -1;
  var timer = null;

  var box = null;
  var input = null;
  var panel = null;

  function escapeHtml (str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function escapeRegExp (str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function splitWords (text) {
    return String(text).toLowerCase().split(/[\s\-]+/).filter(Boolean);
  }

  function countOccurrences (haystack, needle) {
    var count = 0;
    var pos = 0;
    while ((pos = haystack.indexOf(needle, pos)) !== -1) {
      count += 1;
      pos += needle.length;
    }
    return count;
  }

  function parseDatabase (xmlText) {
    var doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    var nodes = doc.getElementsByTagName('entry');
    var list = [];

    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var titleNode = node.getElementsByTagName('title')[0];
      var urlNode = node.getElementsByTagName('url')[0];
      var contentNode = node.getElementsByTagName('content')[0];

      var title = titleNode ? titleNode.textContent.trim() : '';
      if (!title) continue;

      var content = contentNode ? contentNode.textContent : '';
      content = content
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      var url = urlNode ? urlNode.textContent.trim() : '';
      try {
        url = decodeURIComponent(url);
      } catch (err) {
        /* 保留原始 url */
      }
      url = url.replace(/\/{2,}/g, '/');

      list.push({
        title: title,
        url: url,
        content: content,
        lowerTitle: title.toLowerCase(),
        lowerContent: content.toLowerCase(),
        order: list.length
      });
    }

    return list;
  }

  function load () {
    if (loading) return loading;

    loading = fetch(DATA_PATH, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        entries = parseDatabase(text);
        return entries;
      })
      .catch(function (err) {
        loading = null;
        throw err;
      });

    return loading;
  }

  function warm () {
    load().catch(function () { /* 失败时在输入时再提示 */ });
  }

  function search (keywords) {
    var matched = [];

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var matchedWords = 0;
      var titleWords = 0;
      var hits = 0;
      var firstPos = -1;

      for (var w = 0; w < keywords.length; w++) {
        var word = keywords[w];
        var titlePos = entry.lowerTitle.indexOf(word);
        var contentPos = entry.lowerContent.indexOf(word);
        if (titlePos === -1 && contentPos === -1) continue;

        matchedWords += 1;
        if (titlePos !== -1) titleWords += 1;
        hits += (titlePos !== -1 ? 2 : 0) + countOccurrences(entry.lowerContent, word);

        var pos = titlePos !== -1 ? titlePos : contentPos;
        if (firstPos === -1 || pos < firstPos) firstPos = pos;
      }

      if (matchedWords === 0) continue;

      matched.push({
        entry: entry,
        matchedWords: matchedWords,
        titleWords: titleWords,
        hits: hits,
        firstPos: firstPos === -1 ? 0 : firstPos
      });
    }

    matched.sort(function (a, b) {
      if (b.matchedWords !== a.matchedWords) return b.matchedWords - a.matchedWords;
      if (b.titleWords !== a.titleWords) return b.titleWords - a.titleWords;
      if (b.hits !== a.hits) return b.hits - a.hits;
      return a.entry.order - b.entry.order;
    });

    return matched;
  }

  function snippetOf (entry) {
    var content = entry.content;
    if (!content) return '';

    var pos = -1;
    for (var i = 0; i < words.length; i++) {
      var found = entry.lowerContent.indexOf(words[i]);
      if (found !== -1 && (pos === -1 || found < pos)) pos = found;
    }

    if (pos === -1) return content.slice(0, SNIPPET_LEN);

    var start = Math.max(0, pos - 30);
    var end = Math.min(content.length, start + SNIPPET_LEN);
    return (start > 0 ? '…' : '') + content.slice(start, end) + (end < content.length ? '…' : '');
  }

  function highlight (text, keywords) {
    if (!text) return '';
    if (!keywords.length) return escapeHtml(text);

    var pattern = new RegExp('(' + keywords.map(escapeRegExp).join('|') + ')', 'gi');
    var out = '';
    var last = 0;
    var match;

    while ((match = pattern.exec(text)) !== null) {
      if (match[0] === '') {
        pattern.lastIndex += 1;
        continue;
      }
      out += escapeHtml(text.slice(last, match.index));
      out += '<mark class="nav-search-keyword">' + escapeHtml(match[0]) + '</mark>';
      last = match.index + match[0].length;
    }

    return out + escapeHtml(text.slice(last));
  }

  function linkOf (entry) {
    var sep = entry.url.indexOf('?') === -1 ? '?' : '&';
    return entry.url + sep + 'highlight=' + encodeURIComponent(words.join(' '));
  }

  function openPanel () {
    if (!panel) return;
    panel.classList.add('show');
  }

  function showMessage (text) {
    if (!panel) return;
    items = [];
    active = -1;
    panel.innerHTML = '<div class="nav-search-empty">' + escapeHtml(text) + '</div>';
    openPanel();
  }

  function closePanel () {
    if (!panel) return;
    panel.classList.remove('show');
    items = [];
    active = -1;
  }

  function renderMatches (query) {
    var matches = search(words);
    items = matches.slice(0, MAX_ITEMS);
    active = items.length ? 0 : -1;

    if (!matches.length) {
      showMessage('未找到符合您查询的内容：' + query);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      html += '<a class="nav-search-item' + (i === 0 ? ' active' : '') + '"' +
        ' href="' + escapeHtml(linkOf(item.entry)) + '"' +
        ' data-index="' + i + '" role="option">' +
        '<span class="nav-search-title">' + highlight(item.entry.title, words) + '</span>' +
        '<span class="nav-search-snippet">' + highlight(snippetOf(item.entry), words) + '</span>' +
        '</a>';
    }

    html += '<div class="nav-search-meta">' +
      (matches.length > MAX_ITEMS
        ? '共找到 ' + matches.length + ' 篇文章，显示前 ' + MAX_ITEMS + ' 条'
        : '共找到 ' + matches.length + ' 篇文章') +
      '</div>';

    panel.innerHTML = html;
    openPanel();
  }

  function run () {
    var query = input.value.trim();
    words = splitWords(query);

    if (!query) {
      closePanel();
      return;
    }

    if (!entries) {
      showMessage('正在加载搜索数据…');
      load().then(function () {
        if (input.value.trim() === query) {
          words = splitWords(query);
          renderMatches(query);
        }
      }, function () {
        showMessage('搜索数据加载失败，请刷新页面后重试');
      });
      return;
    }

    renderMatches(query);
  }

  function setActive (index) {
    active = index;
    var nodes = panel.querySelectorAll('.nav-search-item');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('active', i === active);
    }
    if (nodes[active] && nodes[active].scrollIntoView) {
      nodes[active].scrollIntoView({ block: 'nearest' });
    }
  }

  function move (step) {
    if (!items.length) return;
    setActive((active + step + items.length) % items.length);
  }

  function onKeydown (event) {
    if (event.isComposing) return;

    var key = event.key;
    var isOpen = panel.classList.contains('show');

    if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (!isOpen || !items.length) return;
      event.preventDefault();
      move(key === 'ArrowDown' ? 1 : -1);
      return;
    }

    if (key === 'Enter') {
      if (!isOpen) return;
      var node = panel.querySelector('.nav-search-item.active') || panel.querySelector('.nav-search-item');
      if (!node) return;
      event.preventDefault();
      window.location.href = node.getAttribute('href');
      return;
    }

    if (key === 'Escape') {
      event.preventDefault();
      closePanel();
      input.blur();
    }
  }

  function bind () {
    var composing = false;

    input.addEventListener('compositionstart', function () {
      composing = true;
    });

    input.addEventListener('compositionend', function () {
      composing = false;
      clearTimeout(timer);
      timer = setTimeout(run, 60);
    });

    input.addEventListener('input', function () {
      if (composing) return;
      clearTimeout(timer);
      timer = setTimeout(run, DEBOUNCE);
    });

    input.addEventListener('focus', function () {
      warm();
      if (input.value.trim()) run();
    });

    input.addEventListener('keydown', onKeydown);

    panel.addEventListener('mouseover', function (event) {
      var target = event.target.closest && event.target.closest('.nav-search-item');
      if (!target) return;
      setActive(Number(target.dataset.index));
    });

    document.addEventListener('click', function (event) {
      if (box && !box.contains(event.target)) closePanel();
    });

    document.addEventListener('keydown', function (event) {
      if (!(event.ctrlKey || event.metaKey) || String(event.key).toLowerCase() !== 'k') return;
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) && event.target !== input) return;
      event.preventDefault();
      input.focus();
      input.select();
    });
  }

  function build () {
    var menus = document.getElementById('menus');
    if (!menus || document.getElementById('nav-search')) return true;

    box = document.createElement('div');
    box.id = 'nav-search';
    box.innerHTML =
      '<i class="fas fa-search nav-search-icon" aria-hidden="true"></i>' +
      '<input id="nav-search-input" type="text" autocomplete="off" spellcheck="false" ' +
      'placeholder="搜索文章…" aria-label="搜索文章">' +
      '<div id="nav-search-results" role="listbox" aria-label="搜索结果"></div>';

    menus.insertBefore(box, menus.firstChild);

    input = box.querySelector('#nav-search-input');
    panel = box.querySelector('#nav-search-results');

    document.documentElement.classList.add('nav-search-ready');
    bind();
    return true;
  }

  if (!build()) {
    document.addEventListener('DOMContentLoaded', build);
  }
})();
