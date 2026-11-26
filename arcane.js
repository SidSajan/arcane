/* Arcane — theme script for Jellyfin. https://github.com/SidSajan/arcane
   1. Featured carousel on the home page (adapted from Nebula's nebula-home.js by nemesbak, MIT, @4d897f2):
      all text in English; every backdrop/logo is test-loaded first, so no blank slides.
   2. Audio / subtitle / version tiles: full track names + a themed dropdown in every browser.
   3. Episode cards on season pages: clicking anywhere on the card opens the episode.
   4. Applies the custom CSS to the Jellyfin 12 admin dashboard (which ignores Custom CSS).
   Reads the Jellyfin API with the signed-in user's session only. Nothing is sent anywhere else. */
(function () {
  'use strict';
  if (window.__arcaneTheme) return; window.__arcaneTheme = true;
  /* The Jellyfin iOS app (WKWebView) can get stuck in a reload loop with the carousel, so skip it there. */
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  /* Settings come from CSS variables (see the THEME KNOBS block in the CSS) or window.NebulaHero. */
  var DEF = {
    count: 8,                 // titles in the carousel (0 = no carousel)
    interval: 8,              // seconds between slides (0 = no auto-advance)
    source: 'recent',         // recent | random | toprated | favorites
    types: 'Movie,Series',    // Movie, Series or both
    library: '',              // library name(s), comma-separated; empty = all
    days: 120,                // recent: only items added in the last N days; 0 = no limit
    unwatched: 1,             // 1 = unwatched only
    logo: 1,                  // 1 = only titles with a logo; 0 = also titles without (shows the name)
    overview: 1, genres: 1, rating: 1,
    buttons: 1,               // "Play" / "More info" buttons
    play: 1                   // 1 = "Play" starts playback straight away
  };
  var IMG_TIMEOUT = 8000;     // ms to wait for an image before treating it as missing
  var cache = null, cacheKey = null, cacheAt = 0;

  function cfg() {
    var c = {}, st = getComputedStyle(document.documentElement), ext = window.NebulaHero || {};
    Object.keys(DEF).forEach(function (k) {
      var v = ext[k] != null ? String(ext[k]) : st.getPropertyValue('--nb-hero-' + k).trim().replace(/^["']|["']$/g, '');
      if (v === '') { c[k] = DEF[k]; return; }
      c[k] = typeof DEF[k] === 'number' ? (parseFloat(v) || 0) : v;
    });
    return c;
  }

  function api() { return window.ApiClient; }
  function onHome() { if (/[?&]tab=[1-9]/.test(location.hash)) return false; return /^#\/home(\.html)?(\?|$)/.test(location.hash) || location.hash === '' || location.hash === '#/'; }

  function img(id, type, extra) {
    return api().getUrl('Items/' + id + '/Images/' + type + (extra || ''), { quality: 90, maxWidth: type === 'Logo' ? 700 : 1920 });
  }

  /* Resolves true if the image actually loads (and isn't a 1x1 placeholder), false otherwise. */
  function loads(url) {
    return new Promise(function (resolve) {
      var im = new Image(), done = false;
      function fin(ok) { if (!done) { done = true; resolve(ok); } }
      im.onload = function () { fin(im.naturalWidth > 1 && im.naturalHeight > 1); };
      im.onerror = function () { fin(false); };
      setTimeout(function () { fin(false); }, IMG_TIMEOUT);
      im.src = url;
    });
  }

  /* Checks candidates in batches until `count` titles with working artwork are found. */
  function verified(items, c) {
    var want = Math.max(1, c.count), out = [], pos = 0;
    function batch() {
      if (out.length >= want || pos >= items.length) return Promise.resolve(out.slice(0, want));
      var slice = items.slice(pos, pos + want); pos += want;
      return Promise.all(slice.map(function (i) {
        var hasLogo = !!(i.ImageTags && i.ImageTags.Logo);
        return Promise.all([loads(img(i.Id, 'Backdrop', '/0')), hasLogo ? loads(img(i.Id, 'Logo')) : Promise.resolve(false)])
          .then(function (r) {
            if (!r[0]) return null;                        // no usable backdrop: skip (this is what caused blank banners)
            if (!r[1] && c.logo) return null;              // logo required but missing/broken: skip
            i._nbLogoOk = r[1];                            // logo broken but allowed: fall back to the text title
            return i;
          });
      })).then(function (res) {
        res.forEach(function (i) { if (i) out.push(i); });
        return batch();
      });
    }
    return batch();
  }

  function libraries(c, uid) {
    if (!c.library) return Promise.resolve([null]);
    var want = c.library.split(',').map(function (x) { return x.trim().toLowerCase(); });
    return api().getJSON(api().getUrl('Users/' + uid + '/Views')).then(function (r) {
      var ids = (r.Items || []).filter(function (v) { return want.indexOf((v.Name || '').toLowerCase()) >= 0; }).map(function (v) { return v.Id; });
      if (!ids.length) console.warn('[Carousel] library not found:', c.library);
      return ids.length ? ids : [null];
    });
  }

  // "toprated" score: average of audience and critic rating; titles without a critic score are penalised
  function score(i) { var p = i.CommunityRating || 0; return i.CriticRating ? (p + i.CriticRating / 10) / 2 : p - 2; }

  function load(c) {
    var a = api(), uid = a.getCurrentUserId(), key = uid + JSON.stringify(c);
    if (cache && cacheKey === key && Date.now() - cacheAt < 10 * 60 * 1000) return Promise.resolve(cache);
    var sortBy = { recent: 'DateCreated', toprated: 'CommunityRating', random: 'Random', favorites: 'Random' }[c.source] || 'DateCreated';
    return libraries(c, uid).then(function (libs) {
      return Promise.all(libs.map(function (lib) {
        var q = {
          Recursive: true, IncludeItemTypes: c.types, ImageTypes: c.logo ? 'Backdrop,Logo' : 'Backdrop',
          Fields: 'Overview,Genres,ProductionYear,CommunityRating,OfficialRating,RunTimeTicks,ChildCount,ImageTags,BackdropImageTags,UserData',
          HasOverview: true, Limit: c.source === 'toprated' ? 150 : 40, SortBy: sortBy, SortOrder: 'Descending'
        };
        if (c.unwatched) q.IsPlayed = false;
        if (c.source === 'favorites') q.IsFavorite = true;
        if (c.source === 'recent' && c.days > 0) q.MinDateLastSaved = new Date(Date.now() - c.days * 864e5).toISOString();
        if (lib) q.ParentId = lib;
        return a.getJSON(a.getUrl('Users/' + uid + '/Items', q)).then(function (r) { return r.Items || []; });
      }));
    }).then(function (lists) {
      var items = [].concat.apply([], lists).filter(function (i) {
        return i.BackdropImageTags && i.BackdropImageTags.length && (!c.logo || (i.ImageTags && i.ImageTags.Logo));
      });
      // recent: shuffle with a bias towards higher ratings; toprated: by score; random/favorites: random
      if (c.source === 'toprated') items.sort(function (x, y) { return score(y) - score(x); });
      else if (c.source === 'recent') items.sort(function (x, y) { return (y.CommunityRating || 0) - (x.CommunityRating || 0) + (Math.random() - .5) * 3; });
      else items.sort(function () { return Math.random() - .5; });
      return verified(items, c);
    }).then(function (ok) {
      cache = ok; cacheKey = key; cacheAt = Date.now();
      return cache;
    });
  }

  function dur(t) { if (!t) return ''; var m = Math.round(t / 6e8); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }

  function build(items, c) {
    var sid = api().serverId();
    var el = document.createElement('section');
    el.className = 'nbHero';
    el.innerHTML =
      '<div class="nbHero-slides">' + items.map(function (i, n) {
        var meta = [i.ProductionYear, i.Type === 'Series' ? (i.ChildCount ? i.ChildCount + (i.ChildCount === 1 ? ' season' : ' seasons') : 'Series') : dur(i.RunTimeTicks), i.OfficialRating]
          .filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
        if (c.rating && i.CommunityRating) meta += '<span class="nbHero-star">★ ' + i.CommunityRating.toFixed(1) + '</span>';
        var gen = (c.genres ? i.Genres || [] : []).slice(0, 3).map(function (g) { return '<span class="nbHero-chip">' + esc(g) + '</span>'; }).join('');
        var url = '#/details?id=' + i.Id + '&serverId=' + sid;
        return '<article class="nbHero-slide' + (n === 0 ? ' is-active' : '') + '" data-i="' + n + '">' +
          '<div class="nbHero-bg" style="background-image:url(\'' + img(i.Id, 'Backdrop', '/0') + '\')"></div>' +
          '<div class="nbHero-shade"></div>' +
          '<div class="nbHero-body">' +
            (i._nbLogoOk ? '<img class="nbHero-logo" alt="' + esc(i.Name) + '" src="' + img(i.Id, 'Logo') + '">' : '<h2 class="nbHero-title">' + esc(i.Name) + '</h2>') +
            '<div class="nbHero-meta">' + meta + '</div>' +
            '<div class="nbHero-genres">' + gen + '</div>' +
            (c.overview ? '<p class="nbHero-overview">' + esc(i.Overview) + '</p>' : '') +
            (!c.buttons ? '' : '<div class="nbHero-actions">' +
              '<a class="nbHero-btn nbHero-btn--main" data-play="' + i.Id + '" href="' + url + '"><span class="material-icons">play_arrow</span>Play</a>' +
              '<a class="nbHero-btn" href="' + url + '"><span class="material-icons">info_outline</span>More info</a>' +
            '</div>') +
          '</div></article>';
      }).join('') + '</div>' +
      '<button class="nbHero-nav nbHero-prev" aria-label="Previous"><span class="material-icons">chevron_left</span></button>' +
      '<button class="nbHero-nav nbHero-next" aria-label="Next"><span class="material-icons">chevron_right</span></button>' +
      '<div class="nbHero-dots">' + items.map(function (_, n) { return '<button class="nbHero-dot' + (n === 0 ? ' is-active' : '') + '" data-i="' + n + '" aria-label="Go to slide ' + (n + 1) + '"><i></i></button>'; }).join('') + '</div>';

    var current = 0, timer = null, slides = el.querySelectorAll('.nbHero-slide'), dots = el.querySelectorAll('.nbHero-dot');
    function go(n) {
      n = (n + slides.length) % slides.length;
      slides[current].classList.remove('is-active'); dots[current].classList.remove('is-active');
      current = n;
      slides[current].classList.add('is-active');
      dots[current].classList.remove('is-active'); void dots[current].offsetWidth; dots[current].classList.add('is-active');
    }
    var INTERVAL = c.interval * 1000;
    if (!INTERVAL) el.classList.add('is-static');
    function play() { stop(); if (!INTERVAL) return; timer = setInterval(function () { if (!document.hidden && document.body.contains(el)) go(current + 1); else if (!document.body.contains(el)) stop(); }, INTERVAL); el.classList.remove('is-paused'); }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    el.querySelector('.nbHero-prev').onclick = function () { go(current - 1); play(); };
    el.querySelector('.nbHero-next').onclick = function () { go(current + 1); play(); };
    dots.forEach(function (d) { d.onclick = function () { go(+d.dataset.i); play(); }; });
    el.addEventListener('mouseenter', function () { stop(); el.classList.add('is-paused'); });
    el.addEventListener('mouseleave', play);
    var x0 = null;
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) { go(current + (dx < 0 ? 1 : -1)); play(); } x0 = null; });
    if (c.play) el.querySelectorAll('[data-play]').forEach(function (b) { b.addEventListener('click', function () { try { sessionStorage.setItem('nbAutoplay', b.dataset.play); } catch (e) {} }); });
    el.style.setProperty('--nb-int', INTERVAL + 'ms');
    play();
    return el;
  }

  var mounting = false;
  function mount() {
    if (IOS || !onHome() || !api() || !api().getCurrentUserId || !api().getCurrentUserId()) return;
    var page = document.querySelector('.homePage:not(.hide)');
    var cont = page && page.querySelector('.homeSectionsContainer');
    if (!cont || page.querySelector('.nbHero') || mounting) return;
    var c = cfg();
    if (c.count <= 0) return;
    mounting = true;
    load(c).then(function (items) {
      mounting = false;
      if (!items.length || page.querySelector('.nbHero')) return;
      cont.parentNode.insertBefore(build(items, c), cont);
    }).catch(function (e) { mounting = false; console.warn('[Carousel]', e); });
  }

  // "Play": when the detail page opens, press its Play button once
  function autoplay() {
    var id; try { id = sessionStorage.getItem('nbAutoplay'); } catch (e) { return; }
    if (!id || location.hash.indexOf('id=' + id) < 0) return;
    var b = document.querySelector('.itemDetailPage:not(.hide) .mainDetailButtons .btnPlay:not(.hide)');
    if (!b) return;
    try { sessionStorage.removeItem('nbAutoplay'); } catch (e) {}
    setTimeout(function () { b.click(); }, 350);
  }

  // The Jellyfin 12 admin dashboard ignores custom CSS, so inject it there ourselves
  var cssRequested = false;
  function dashboardCss() {
    if (!/^#\/dashboard|^#\/(users|libraries|plugins|tasks|devices|activity|logs|playback|networking|branding|apikeys|livetv\/)/i.test(location.hash.replace('#!', '#'))) return;
    if (cssRequested || document.getElementById('nbPanelCss')) return;
    var present = Array.prototype.some.call(document.querySelectorAll('style'), function (s) { return s.id !== 'nbPanelCss' && /arcane/i.test(s.textContent); });
    if (present) return;
    cssRequested = true;
    fetch(api().getUrl('Branding/Css')).then(function (r) { return r.text(); }).then(function (t) {
      var st = document.createElement('style'); st.id = 'nbPanelCss'; st.textContent = t; document.head.appendChild(st);
    }).catch(function () { cssRequested = false; });
  }

  // Safety net: Jellyfin closes menus/dialogs when their exit animation ends ("animationend").
  // If that never fires (reduced motion, power saving, other CSS), the menu stays open. Finish it after 0.5 s.
  document.addEventListener('closing', function (e) {
    var d = e.target;
    if (!d || !d.classList || !d.classList.contains('dialog')) return;
    setTimeout(function () {
      if (d.isConnected && !d.classList.contains('hide')) d.dispatchEvent(new Event('animationend'));
    }, 500);
  }, true);

  // Jellyfin 12 bug: new MUI menus ("More", user, dashboard) don't close on Back, leaving an invisible
  // layer that blocks every tap (common with Android Back). Close them on navigation as if tapped outside.
  function closeMuiMenus() {
    Array.prototype.forEach.call(document.querySelectorAll('.MuiModal-root:not(.MuiModal-hidden)'), function (m) {
      var b = m.querySelector('.MuiBackdrop-root');
      if (!b) return;
      ['mousedown', 'mouseup', 'click'].forEach(function (t) { b.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })); });
    });
  }
  window.addEventListener('popstate', function () { setTimeout(closeMuiMenus, 0); });
  window.addEventListener('hashchange', function () { setTimeout(closeMuiMenus, 0); });


  /* ------------------------------------------------------------------
     2. Track tiles: full value text + themed dropdown
     ------------------------------------------------------------------ */
  function selectedText(sel) {
    var o = sel.options[sel.selectedIndex];
    return o ? (o.textContent || '').trim() : '';
  }
  function syncTile(sel) {
    var box = sel.closest('.selectContainer'); if (!box) return;
    var v = box.querySelector('.abn-trackValue');
    var txt = selectedText(sel);
    if (v && v.textContent !== txt) { v.textContent = txt; box.title = txt; }
  }
  function enhanceTracks() {
    var sels = document.querySelectorAll('.itemDetailPage:not(.hide) .trackSelections select');
    Array.prototype.forEach.call(sels, function (sel) {
      var box = sel.closest('.selectContainer'); if (!box) return;
      if (!box.classList.contains('abn-enhanced')) {
        box.classList.add('abn-enhanced');
        var v = document.createElement('div'); v.className = 'abn-trackValue';
        sel.insertAdjacentElement('afterend', v);
        sel.addEventListener('mousedown', function (e) { if (e.button !== 0) return; e.preventDefault(); openPicker(sel); });
        sel.addEventListener('touchend', function (e) { e.preventDefault(); openPicker(sel); });
        sel.addEventListener('keydown', function (e) {
          if (picker && picker.sel === sel) return;   // the open picker handles its own keys
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); openPicker(sel); }
        });
        sel.addEventListener('change', function () { syncTile(sel); });
      }
      syncTile(sel);   // Jellyfin rebuilds the options when you switch version/track
    });
  }

  var picker = null;
  function closePicker(focusBack) {
    if (!picker) return;
    var p = picker; picker = null;
    p.el.remove(); p.box.classList.remove('abn-open');
    document.removeEventListener('mousedown', p.outside, true);
    document.removeEventListener('keydown', p.keys, true);
    window.removeEventListener('scroll', p.reposition, true);
    window.removeEventListener('resize', p.reposition);
    if (focusBack) try { p.sel.focus({ preventScroll: true }); } catch (e) {}
  }
  function openPicker(sel) {
    if (sel.disabled || sel.options.length < 2) return;
    if (picker && picker.sel === sel) { closePicker(true); return; }
    closePicker(false);
    var box = sel.closest('.selectContainer');
    var el = document.createElement('div');
    el.className = 'abn-picker'; el.setAttribute('role', 'listbox');
    var active = sel.selectedIndex;
    Array.prototype.forEach.call(sel.options, function (o, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'abn-picker-option'; b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', i === sel.selectedIndex ? 'true' : 'false');
      b.innerHTML = '<span class="material-icons" aria-hidden="true">check</span><span></span>';
      b.lastChild.textContent = (o.textContent || '').trim();
      if (o.disabled) b.disabled = true;
      b.addEventListener('click', function () { choose(i); });
      b.addEventListener('mousemove', function () { setActive(i); });
      el.appendChild(b);
    });
    document.body.appendChild(el);
    box.classList.add('abn-open');

    function setActive(i) {
      var opts = el.children; if (!opts[i]) return;
      if (opts[active]) opts[active].classList.remove('is-active');
      active = i; opts[i].classList.add('is-active');
    }
    function choose(i) {
      if (sel.selectedIndex !== i) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncTile(sel); closePicker(true);
    }
    function reposition() {
      var r = box.getBoundingClientRect(), vh = window.innerHeight, gap = 6;
      el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 260) - 8)) + 'px';
      el.style.minWidth = r.width + 'px'; el.style.maxWidth = Math.max(r.width, Math.min(560, window.innerWidth - 16)) + 'px';
      var below = vh - r.bottom - gap - 8, above = r.top - gap - 8;
      if (below < 220 && above > below) { el.style.top = ''; el.style.bottom = (vh - r.top + gap) + 'px'; el.style.maxHeight = above + 'px'; }
      else { el.style.bottom = ''; el.style.top = (r.bottom + gap) + 'px'; el.style.maxHeight = Math.max(below, 160) + 'px'; }
    }
    function outside(e) { if (!el.contains(e.target) && !box.contains(e.target)) closePicker(false); }
    function keys(e) {
      var n = el.children.length;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setActive(Math.min(n - 1, active + 1)); el.children[active].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setActive(Math.max(0, active - 1)); el.children[active].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); choose(active); }
      else if (e.key === 'Tab') closePicker(false);
    }
    picker = { el: el, box: box, sel: sel, outside: outside, keys: keys, reposition: function (e) { if (e && e.type === 'scroll' && el.contains(e.target)) return; reposition(); } };
    reposition(); setActive(active);
    if (el.children[active]) el.children[active].scrollIntoView({ block: 'nearest' });
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', keys, true);
    window.addEventListener('scroll', picker.reposition, true);
    window.addEventListener('resize', picker.reposition);
  }

  /* ------------------------------------------------------------------
     3. Episode cards: click anywhere on the card to open the episode
     (on desktop Jellyfin sets these rows to data-action="none")
     ------------------------------------------------------------------ */
  function markEpisodeCards() {
    Array.prototype.forEach.call(document.querySelectorAll('.itemDetailPage:not(.hide) .vertical-list .listItem.listItem-largeImage:not(.abn-clickable)'), function (li) {
      if (li.getAttribute('data-id')) li.classList.add('abn-clickable');
    });
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var li = e.target.closest && e.target.closest('.itemDetailPage .vertical-list .listItem.listItem-largeImage.abn-clickable');
    if (!li) return;
    // let real controls do their own thing: play, watched, favourite, menu, info, links, images with an action, checkboxes
    if (e.target.closest('button, a, input, select, label, .listItemImage, .emby-checkbox, [data-action]:not([data-action="none"])')) return;
    if (window.getSelection && String(window.getSelection()).length) return;   // user was selecting text
    var info = li.querySelector('.listItemButton[data-action="link"]');
    if (info) { info.click(); return; }
    var id = li.getAttribute('data-id'), sid = li.getAttribute('data-serverid') || (api() && api().serverId());
    if (id) location.hash = '#/details?id=' + encodeURIComponent(id) + (sid ? '&serverId=' + encodeURIComponent(sid) : '');
  });
  window.addEventListener('hashchange', function () { closePicker(false); });

  function onItemPage() { enhanceTracks(); markEpisodeCards(); }

  var pending = false;
  new MutationObserver(function () {
    if (pending) return; pending = true;
    // background tabs get no animation frames, so use a timer there
    (document.hidden ? function (f) { setTimeout(f, 50); } : requestAnimationFrame)(function () { pending = false; dashboardCss(); if (onHome()) mount(); else { autoplay(); onItemPage(); } });
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', function () { dashboardCss(); mount(); });
})();
