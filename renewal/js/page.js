/* =========================================================
   WORKS・BLOG の一覧（絞り込み・ページ送り）と、記事の目次、CONTACT のフォーム
   ========================================================= */
(function () {
  'use strict';

  /* ---------- 一覧：data-per＝1 回に表示する数 ---------- */
  var list = document.getElementById('js-list');
  if (list) {
    var items = Array.prototype.slice.call(list.querySelectorAll('.js-item'));
    var per = Number(list.dataset.per);
    var pager = document.getElementById('js-pager');
    var filters = {};
    var page = 1;

    var render = function () {
      var hit = items.filter(function (el) {
        return Object.keys(filters).every(function (k) { return !filters[k] || el.dataset[k] === filters[k]; });
      });
      var show = hit.slice((page - 1) * per, page * per);
      items.forEach(function (el) { el.hidden = show.indexOf(el) < 0; });
      pager.textContent = '';
      var total = Math.ceil(hit.length / per);
      for (var i = 1; i <= total && total > 1; i++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = i;
        b.setAttribute('aria-label', 'ページ ' + i);
        if (i === page) b.setAttribute('aria-current', 'page');
        b.dataset.page = i;
        pager.appendChild(b);
      }
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    };

    var params = new URLSearchParams(location.search);
    document.querySelectorAll('[data-filter]').forEach(function (group) {
      var select = function (btn) {
        filters[group.dataset.filter] = btn.value;
        group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      };
      // 詳細ページのカテゴリーから来たとき（?cat=◯◯）は、絞り込んだ状態で開く
      var first = Array.prototype.find.call(group.querySelectorAll('button'), function (b) { return b.value && b.value === params.get(group.dataset.filter); });
      if (first) select(first);
      group.addEventListener('click', function (e) {
        var btn = e.target.closest('button');
        if (!btn) return;
        select(btn);
        page = 1;
        render();
      });
    });
    pager.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      page = Number(btn.dataset.page);
      render();
      window.scrollTo({ top: list.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' });
    });
    render();
  }

  /* ---------- COMPANY の 10 pieces：画面に固定し、スクロールで 1 項目ずつ送る ---------- */
  var agenda = document.getElementById('js-agenda');
  if (agenda) {
    var sec = agenda.closest('.p-agenda');
    var rows = Array.prototype.slice.call(agenda.children);
    var ticks = document.createElement('div');   // 右端の目盛り（現在地）
    ticks.className = 'p-agenda__ticks';
    ticks.setAttribute('aria-hidden', 'true');
    ticks.innerHTML = rows.map(function () { return '<i></i>'; }).join('');
    agenda.parentNode.appendChild(ticks);
    sec.classList.add('is-pin');
    var nowRow = -1;
    var go = function () {
      var box = sec.getBoundingClientRect();
      var t = Math.max(0, Math.min(.9999, -box.top / Math.max(1, box.height - window.innerHeight)));
      var n = Math.floor(t * rows.length);
      if (n === nowRow) return;
      nowRow = n;
      [rows, Array.prototype.slice.call(ticks.children)].forEach(function (g) {
        g.forEach(function (el, i) {
          el.classList.toggle('is-now', i === n);
          el.classList.toggle('is-past', i < n);
        });
      });
    };
    window.addEventListener('scroll', go, { passive: true });
    window.addEventListener('resize', go);
    go();
  }

  /* ---------- 記事の目次：スマホでは閉じておく。今読んでいる見出しを太字にする ---------- */
  var toc = document.getElementById('js-toc');
  if (toc) {
    if (window.matchMedia('(max-width: 767px)').matches) toc.open = false;
    var links = Array.prototype.slice.call(toc.querySelectorAll('a'));
    var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var current = -1;
    var mark = function () {
      var n = -1;
      heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < 160) n = i; });
      if (n === current) return;
      if (links[current]) links[current].classList.remove('is-current');
      current = n;
      if (!links[n]) return;
      links[n].classList.add('is-current');
      // 目次が長いときは、今の見出しが見える位置まで目次の中だけを動かす
      var d = links[n].getBoundingClientRect().top - toc.getBoundingClientRect().top - toc.clientHeight / 2;
      toc.scrollTop += d;
    };
    window.addEventListener('scroll', mark, { passive: true });
    mark();
  }

  /* ---------- フォーム（試作なので、入力の確認だけ行い、送信はしない） ---------- */
  var form = document.getElementById('js-form');
  if (form) {
    var result = document.getElementById('js-result');
    // 記事の「無料診断を申し込む」などから来たとき（?example=◯◯）は、ご相談の種類を選んでおく
    var ex = new URLSearchParams(location.search).get('example');
    Array.prototype.forEach.call(form.elements.example.options, function (o) { if (ex && o.value === ex) o.selected = true; });
    var check = function (el) {
      var wrap = el.closest('[data-field]');
      var old = wrap.querySelector('.p-form__error');
      if (old) old.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      if (el.validity.valid) return true;
      var p = document.createElement('p');
      p.className = 'p-form__error';
      p.id = el.id + '-error';
      p.textContent = el.validity.typeMismatch ? 'メールアドレスの形式をご確認ください。'
        : el.type === 'checkbox' ? '同意が必要です。' : el.tagName === 'SELECT' ? '選択してください。' : '入力してください。';
      wrap.appendChild(p);
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', p.id);
      return false;
    };
    var fields = Array.prototype.slice.call(form.querySelectorAll('input, select, textarea'));
    fields.forEach(function (el) {
      el.addEventListener('change', function () { if (el.getAttribute('aria-invalid')) check(el); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ng = fields.filter(function (el) { return !check(el); });
      result.textContent = ng.length ? '入力内容をご確認ください。' : '試作ページのため、実際には送信されません。';
      if (ng.length) ng[0].focus();
    });
  }
})();
