/* camoufly.me — home / tour / shop in one page, with shared-element transitions */
(function () {
  'use strict';

  var SHOP = 'https://shop.camoufly.me';
  var CART_KEY = 'camoufly-cart';
  var EASE = 'cubic-bezier(.76,0,.24,1)';
  var FLIGHT = 720;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var body = document.body;
  var views = { home: $('#home'), tour: $('#tour'), shop: $('#shop'), send: $('#send') };
  var NAMES = { tour: 'tour', shop: 'shop', send: 'send music' };
  var PATHS = { home: '/', tour: '/tour', shop: '/shop', send: '/send-music' };
  var label = $('#label');
  var back = $('#back');
  var cartbtn = $('#cartbtn');
  var foot = $('#foot');
  var h1 = $('#h1');
  var drawer = $('#drawer');
  var current = 'home';
  var busy = false;

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- letter roll ---------- */
  function rollHTML(text) {
    var letters = Array.from(text).map(function (ch, j) {
      var c = ch === ' ' ? '&nbsp;' : esc(ch);
      return '<span class="roll-l"><span class="roll-in" style="transition-delay:' + (j * 30) + 'ms"><span>' + c + '</span><span>' + c + '</span></span></span>';
    }).join('');
    return '<span class="roll" aria-hidden="true">' + letters + '</span><span class="sr-only">' + esc(text) + '</span>';
  }
  $$('[data-roll]').forEach(function (el) { el.innerHTML = rollHTML(el.textContent.trim()); });

  /* restart a css animation class on an element */
  function anim(el, cls, delay) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.style.animationDelay = (delay || 0) + 'ms';
    el.classList.add(cls);
  }
  function clear(el) {
    if (!el) return;
    ['out', 'leave', 'fadein', 'backin', 'hide'].forEach(function (c) { el.classList.remove(c); });
    el.style.animationDelay = '';
  }

  /* ---------- routing ---------- */
  function viewFromPath(p) {
    p = (p || '/').replace(/\/+$/, '');
    if (p === '/tour') return 'tour';
    if (p === '/shop') return 'shop';
    if (p === '/send-music') return 'send';
    return 'home';
  }

  function setView(v) {
    views.home.hidden = v !== 'home';
    views.tour.hidden = v !== 'tour';
    views.shop.hidden = v !== 'shop';
    views.send.hidden = v !== 'send';
    body.classList.toggle('is-home', v === 'home');
    label.innerHTML = v === 'home' ? '' : rollHTML(NAMES[v]);
    cartbtn.hidden = v !== 'shop';
    if (v !== 'shop') closeCart();
    current = v;
    document.title = v === 'home' ? 'camoufly' : 'camoufly — ' + NAMES[v];
  }

  function track() {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', 'page_view', { page_location: location.href, page_path: location.pathname });
      if (typeof window.fbq === 'function') window.fbq('track', 'PageView');
      if (window.ttq && typeof window.ttq.page === 'function') window.ttq.page();
    } catch (e) { /* analytics never breaks the page */ }
  }

  function render(v, animate) {
    if (v === 'tour') renderTour(animate);
    if (v === 'shop') renderShop(animate);
    if (v === 'send') renderSend(animate);
  }

  /* a fixed copy of a word, flown between two places */
  function flyer(fromRoll, text) {
    var r = fromRoll.getBoundingClientRect();
    var f = document.createElement('span');
    f.className = 'fly';
    f.setAttribute('aria-hidden', 'true');
    f.innerHTML = rollHTML(text).replace(/<span class="sr-only">.*<\/span>$/, '');
    f.style.left = r.left + 'px';
    f.style.top = r.top + 'px';
    body.appendChild(f);
    return { el: f, rect: r };
  }
  function flyTo(f, dst, done) {
    var dx = dst.left - f.rect.left;
    var dy = dst.top - f.rect.top;
    var a = f.el.animate(
      [{ transform: 'translate(0px, 0px)' }, { transform: 'translate(' + dx + 'px, ' + dy + 'px)' }],
      { duration: FLIGHT, easing: EASE, fill: 'forwards' }
    );
    var finished = false;
    var end = function () {
      if (finished) return;
      finished = true;
      done();
      requestAnimationFrame(function () { f.el.remove(); });
    };
    a.onfinish = end;
    setTimeout(end, FLIGHT + 300);
  }

  /* home -> tour / shop */
  function go(v, push) {
    if (busy || v === current) return;
    if (push) history.pushState({ v: v }, '', PATHS[v]);
    if (reduce || current !== 'home') {
      setView(v); window.scrollTo(0, 0); render(v, false); track();
      return;
    }
    busy = true;
    var link = $('#home a[data-view="' + v + '"]');
    var src = $('.roll', link);
    label.innerHTML = rollHTML(NAMES[v]);
    var dst = $('.roll', label).getBoundingClientRect();
    var f = flyer(src, NAMES[v]);
    link.classList.add('hide');

    var others = [h1].concat($$('#home .nav a').filter(function (a) { return a !== link; }));
    others.forEach(function (el, i) { anim(el, 'out', i * 40); });
    anim(foot, 'leave', 0);

    flyTo(f, dst, function () {
      setView(v);
      window.scrollTo(0, 0);
      $$('#home h1, #home .nav a').forEach(clear);
      clear(foot); anim(foot, 'fadein', 300);
      anim(back, 'fadein', 0);
      anim(cartbtn, 'fadein', 0);
      render(v, true);
      track();
      busy = false;
    });
  }

  /* tour / shop -> home */
  function goHome(push) {
    if (busy || current === 'home') return;
    if (push) history.pushState({ v: 'home' }, '', '/');
    var from = current;
    if (reduce) { setView('home'); window.scrollTo(0, 0); track(); return; }
    busy = true;
    closeCart();

    var srcRoll = $('.roll', label);
    views.home.style.visibility = 'hidden';
    views.home.hidden = false;
    var link = $('#home a[data-view="' + from + '"]');
    var dst = $('.roll', link).getBoundingClientRect();
    var f = flyer(srcRoll, NAMES[from]);
    label.classList.add('hide');

    anim(views[from], 'leave', 0);
    anim(back, 'leave', 0);
    anim(cartbtn, 'leave', 0);
    anim(foot, 'leave', 0);

    flyTo(f, dst, function () {
      [views[from], back, cartbtn, foot, label].forEach(clear);
      window.scrollTo(0, 0);
      setView('home');
      views.home.style.visibility = '';
      var links = $$('#home .nav a');
      var ri = links.indexOf(link);
      links.forEach(function (a, i) { if (a !== link) anim(a, 'backin', 60 + Math.abs(i - ri) * 70); });
      anim(h1, 'backin', 60 + (ri + 1) * 70);
      anim(foot, 'backin', 380);
      track();
      busy = false;
    });
  }

  $$('#home a[data-view]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      go(a.getAttribute('data-view'), true);
    });
  });
  back.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    goHome(true);
  });
  window.addEventListener('popstate', function () {
    var v = viewFromPath(location.pathname);
    if (busy) return;
    if (v === 'home') goHome(false);
    else if (current === 'home') go(v, false);
    else { setView(v); render(v, false); }
  });

  /* ---------- send music (trackstack) ---------- */
  var SEND_SRC = 'https://tstack.link/camoufly/embed/send?isDarkMode=false';
  function renderSend(animate) {
    var frame = $('#sendframe');
    if (!frame.getAttribute('src')) frame.setAttribute('src', SEND_SRC);
    var box = $('#sendbox');
    if (animate && !reduce) anim(box, 'row-in', 80);
  }

  /* ---------- tour ---------- */
  var tourData = null;
  var tourReq = null;
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  function loadTour() {
    if (!tourReq) {
      var get = function (u) {
        return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
      };
      tourReq = get('/api/tour')
        .catch(function () { return get('/data/tour.json'); })
        .then(function (d) { tourData = Array.isArray(d) ? d : (d.dates || []); return tourData; })
        .catch(function () { tourData = []; return tourData; });
    }
    return tourReq;
  }

  function renderTour(animate) {
    var list = $('#dates');
    if (!tourData) {
      list.innerHTML = '';
      loadTour().then(function () { if (current === 'tour') renderTour(animate); });
      return;
    }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var rows = tourData.map(function (d) {
      var p = String(d.date).split('-').map(Number);
      return { at: new Date(p[0], p[1] - 1, p[2]), y: p[0], m: p[1], dd: p[2], city: d.city, venue: d.venue, url: d.url };
    }).filter(function (d) { return d.at >= today; })
      .sort(function (a, b) { return a.at - b.at; });

    if (!rows.length) {
      list.innerHTML = '<li class="empty">new dates soon</li>';
      return;
    }
    list.innerHTML = rows.map(function (d, i) {
      var delay = 40 + i * 55;
      var a = animate ? ' row-in" style="animation-delay:' + delay + 'ms' : '';
      var l = animate ? ' draw" style="animation-delay:' + delay + 'ms' : '';
      var when = d.dd + ' ' + MON[d.m - 1] + ' ' + String(d.y).slice(2);
      var tag = d.url ? 'a' : 'div';
      var href = d.url ? ' href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer"' : '';
      return '<li><' + tag + ' class="date' + a + '"' + href + '>' +
        '<span class="d">' + esc(when) + '</span>' +
        '<span class="c">' + esc(d.city) + '</span>' +
        '<span class="v">' + esc(d.venue || '') + '</span>' +
        '<span class="k"><span>' + (d.url ? 'tickets ↗' : 'soon') + '</span></span>' +
        '</' + tag + '><span class="line' + l + '"></span></li>';
    }).join('');
  }

  /* ---------- shop ---------- */
  var products = null;
  var shopReq = null;
  var shopFailed = false;
  var variants = {};

  function money(n) {
    var v = Number(n) || 0;
    return '€' + (v % 1 === 0 ? String(v) : v.toFixed(2).replace('.', ','));
  }

  function loadShop() {
    if (!shopReq) {
      shopReq = fetch('/api/products')
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) {
          products = d.products || [];
          products.forEach(function (p) {
            p.variants.forEach(function (v) {
              variants[v.id] = { id: v.id, title: p.title, handle: p.handle, size: v.title, price: v.price, available: v.available, max: v.max || null };
            });
          });
          syncCart();
          return products;
        })
        .catch(function () { shopFailed = true; products = null; shopReq = null; return null; });
    }
    return shopReq;
  }

  function renderShop(animate) {
    var grid = $('#grid');
    loadPolicies();
    loadBundle();
    if (!products) {
      if (shopFailed) {
        shopFailed = false;
        grid.innerHTML = '<p class="empty">the shop is not loading right now — <a class="soft" href="' + SHOP + '">open it here ↗</a></p>';
        return;
      }
      grid.innerHTML = '';
      loadShop().then(function () { if (current === 'shop') renderShop(animate); });
      return;
    }
    ringP = products.length;
    ringN = ringP * Math.max(1, Math.ceil(10 / ringP));
    if (ringIndex === null) ringIndex = Math.max(0, products.findIndex(function (p) { return p.available; }));
    var slots = [];
    for (var k = 0; k < ringN; k++) slots.push(products[k % ringP]);
    grid.className = 'ringwrap';
    grid.innerHTML =
      '<div class="stage' + (animate ? ' row-in" style="animation-delay:80ms' : '') + '" id="stage">' +
        '<div class="ring" id="ring">' +
          slots.map(function (p, i) {
            var img = p.image ? '<img src="' + esc(p.image) + '" alt="' + (i < ringP ? esc(p.title) : '') + '" draggable="false" decoding="async" style="animation-delay:-' + (i * 0.9).toFixed(1) + 's">' : '';
            return '<figure class="slot" data-i="' + i + '">' + img + '</figure>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="ringnav' + (animate ? ' row-in" style="animation-delay:200ms' : '') + '">' +
        '<button type="button" class="soft" data-ring="-1" aria-label="previous product">←</button>' +
        '<span class="mono" id="ringpos"></span>' +
        '<button type="button" class="soft" data-ring="1" aria-label="next product">→</button>' +
      '</div>' +
      '<div class="detail' + (animate ? ' row-in" style="animation-delay:260ms' : '') + '" id="detail" aria-live="polite"></div>';
    layoutRing();
    setRing(ringIndex, false);
  }

  function sizesHTML(p) {
    var single = p.variants.length === 1 && /^default/i.test(p.variants[0].title);
    var anyAvail = p.variants.some(function (v) { return v.available; });
    if (single) {
      return anyAvail
        ? '<button type="button" class="soft" data-add="' + p.variants[0].id + '">add to cart</button>'
        : '<span class="so">sold out</span>';
    }
    return p.variants.map(function (v) {
      return v.available
        ? '<button type="button" class="soft" data-add="' + v.id + '" aria-label="add ' + esc(p.title) + ', size ' + esc(v.title) + '">' + esc(v.title) + '</button>'
        : '<span class="na" aria-label="' + esc(v.title) + ' sold out">' + esc(v.title) + '</span>';
    }).join('') + (anyAvail ? '' : '<span class="so">sold out</span>');
  }

  /* ---------- 3d ring ---------- */
  var ringIndex = null;
  var ringN = 0;
  var ringP = 1;
  var ringR = 300;
  var ringW = 280;
  var ringDrag = 0;

  function layoutRing() {
    var stage = $('#stage');
    if (!stage || !ringN) return;
    var sw = stage.clientWidth;
    ringW = Math.round(Math.min(340, sw * (sw < 600 ? 0.6 : 0.26)));
    var step = Math.PI * 2 / ringN;
    ringR = Math.round((ringW / 2) / Math.tan(step / 2) * 1.12);
    stage.style.height = Math.round(ringW * 1.45) + 'px';
    var ring = $('#ring');
    ring.style.setProperty('--w', ringW + 'px');
    $$('.slot', ring).forEach(function (el, i) {
      el.style.transform = 'rotateY(' + (i * 360 / ringN) + 'deg) translateZ(' + ringR + 'px)';
    });
  }

  function setRing(i, animated) {
    var ring = $('#ring');
    if (!ring || !ringN) return;
    ringIndex = i;
    var step = 360 / ringN;
    var rot = -i * step + ringDrag;
    ring.style.transition = animated === false ? 'none' : '';
    ring.style.transform = 'translateZ(' + (-ringR) + 'px) rotateY(' + rot + 'deg)';
    $$('.slot', ring).forEach(function (el, k) {
      var d = ((k * step + rot) % 360 + 540) % 360 - 180;
      var c = Math.cos(d * Math.PI / 180);
      el.style.opacity = c > 0.2 ? Math.pow(c, 4).toFixed(3) : '0';
      el.style.filter = Math.abs(d) < step / 2 ? 'none' : 'blur(' + Math.min(8, Math.abs(d) / 9).toFixed(1) + 'px)';
      el.classList.toggle('on', Math.abs(d) < step / 2);
    });
    if (!ringDrag) showDetail();
  }

  function activeProduct() {
    return products[((ringIndex % ringP) + ringP) % ringP];
  }

  function showDetail() {
    var p = activeProduct();
    var box = $('#detail');
    if (!p || !box) return;
    var n = ((ringIndex % ringP) + ringP) % ringP;
    $('#ringpos').textContent = (n + 1) + ' / ' + ringP;
    if (box.getAttribute('data-p') === String(n)) return;
    box.setAttribute('data-p', String(n));
    box.innerHTML =
      '<div class="meta"><span class="t">' + esc(p.title) + '</span><span class="p">' + money(p.price) + '</span></div>' +
      '<div class="sizes">' + sizesHTML(p) + '</div>';
    if (!reduce) anim(box, 'fadein', 0);
  }

  function ringStep(d) { setRing(ringIndex + d, true); }

  (function ringInput() {
    var grid = $('#grid');
    var x0 = null, moved = 0, pid = null;
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ring]');
      if (b) { ringStep(Number(b.getAttribute('data-ring'))); return; }
      var slot = e.target.closest('.slot');
      if (slot && !slot.classList.contains('on') && moved < 6) {
        var k = Number(slot.getAttribute('data-i'));
        var n = ((ringIndex % ringN) + ringN) % ringN;
        var diff = ((k - n) % ringN + ringN) % ringN;
        if (diff > ringN / 2) diff -= ringN;
        ringStep(diff);
      }
    });
    grid.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('#stage')) return;
      x0 = e.clientX; moved = 0; pid = e.pointerId;
    });
    window.addEventListener('pointermove', function (e) {
      if (x0 === null || e.pointerId !== pid) return;
      var dx = e.clientX - x0;
      moved = Math.max(moved, Math.abs(dx));
      if (moved < 6) return;
      ringDrag = dx * (360 / ringN) / (ringW * 0.55);
      setRing(ringIndex, false);
    });
    var end = function (e) {
      if (x0 === null || (e && e.pointerId !== pid)) return;
      var steps = Math.round(ringDrag / (360 / ringN));
      ringDrag = 0;
      x0 = null;
      setRing(ringIndex - steps, true);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    document.addEventListener('keydown', function (e) {
      if (current !== 'shop' || !drawer.hidden) return;
      if (e.key === 'ArrowRight') ringStep(1);
      if (e.key === 'ArrowLeft') ringStep(-1);
    });
    window.addEventListener('resize', function () { if (current === 'shop') { layoutRing(); setRing(ringIndex, false); } });
  })();

  /* bundle discount (must match the automatic discount set in Shopify) */
  var bundle = null;
  var bundleReq = null;
  function loadBundle() {
    if (!bundleReq) {
      bundleReq = fetch('/data/bundle.json', { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (b) {
          if (b && b.minItems > 0 && b.percent > 0) {
            bundle = { min: Number(b.minItems), pct: Number(b.percent), exclude: b.exclude || [] };
            renderCart();
          }
        })
        .catch(function () { bundle = null; });
    }
    return bundleReq;
  }
  function inBundle(c) {
    return bundle && bundle.exclude.indexOf(c.handle) === -1;
  }

  /* shop policies, as published in Shopify */
  var policiesDone = false;
  function loadPolicies() {
    if (policiesDone) return;
    policiesDone = true;
    fetch('/api/policy?list=1')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        var list = (d && d.policies) || [];
        if (!list.length) return;
        $('#policies').innerHTML = list.map(function (p) {
          var name = p.handle === 'privacy-policy' ? 'shop privacy' : String(p.title).toLowerCase();
          return '<a href="/shop/policies/' + esc(p.handle) + '" class="soft">' + esc(name) + '</a>';
        }).join(' · ');
      })
      .catch(function () { policiesDone = false; });
  }

  $('#grid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]');
    if (b) addToCart(b.getAttribute('data-add'));
  });

  /* ---------- cart ---------- */
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]') || []; } catch (e) { cart = []; }

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { /* private mode */ }
  }
  function syncCart() {
    cart = cart.filter(function (c) { return !variants[c.id] || variants[c.id].available; })
      .map(function (c) {
        var v = variants[c.id];
        if (!v) return c;
        var q = v.max ? Math.min(c.qty, v.max) : c.qty;
        return { id: c.id, qty: q, title: v.title, handle: v.handle, size: v.size, price: v.price };
      });
    saveCart();
    renderCart();
  }
  function addToCart(id) {
    var v = variants[id];
    if (!v) return;
    var it = cart.filter(function (c) { return String(c.id) === String(id); })[0];
    if (it && v.max && it.qty >= v.max) {
      notice = 'only ' + v.max + ' left in ' + String(v.size).toLowerCase();
      renderCart();
      openCart();
      return;
    }
    notice = '';
    if (it) it.qty += 1;
    else cart.push({ id: v.id, qty: 1, title: v.title, handle: v.handle, size: v.size, price: v.price });
    saveCart();
    renderCart();
    openCart();
  }
  var notice = '';
  function bump(id, d) {
    var v = variants[id];
    var it = cart.filter(function (c) { return String(c.id) === String(id); })[0];
    if (d > 0 && v && v.max && it && it.qty >= v.max) {
      notice = 'only ' + v.max + ' left in ' + String(v.size).toLowerCase();
      renderCart();
      return;
    }
    notice = '';
    cart = cart.map(function (c) { return String(c.id) === String(id) ? Object.assign({}, c, { qty: c.qty + d }) : c; })
      .filter(function (c) { return c.qty > 0; });
    saveCart();
    renderCart();
  }
  function renderCart() {
    var count = cart.reduce(function (a, c) { return a + c.qty; }, 0);
    var total = cart.reduce(function (a, c) { return a + c.qty * (Number(c.price) || 0); }, 0);
    $('#count').textContent = count;
    var items = $('#items');
    if (!count) {
      items.innerHTML = '<span class="mono" style="font-size:11px;color:var(--soft)">empty</span>';
    } else {
      items.innerHTML = cart.map(function (c) {
        var size = /^default/i.test(c.size || '') ? '' : '<span>' + esc(c.size) + '</span>';
        return '<div class="item">' +
          '<div class="r1"><span>' + esc(c.title) + '</span><span class="mono" style="font-size:11px">' + money(c.qty * c.price) + '</span></div>' +
          '<div class="r2">' + size +
          '<button type="button" class="soft" data-dec="' + c.id + '" aria-label="one less">−</button>' +
          '<span>' + c.qty + '</span>' +
          '<button type="button" class="soft" data-inc="' + c.id + '" aria-label="one more"' + (variants[c.id] && variants[c.id].max && c.qty >= variants[c.id].max ? ' disabled style="opacity:.25;cursor:default"' : '') + '>+</button></div>' +
          '</div>';
      }).join('');
    }
    var elig = cart.filter(inBundle);
    var eligCount = elig.reduce(function (a, c) { return a + c.qty; }, 0);
    var off = 0;
    var hint = '';
    if (bundle && eligCount >= bundle.min) {
      off = elig.reduce(function (a, c) { return a + Math.round(c.qty * c.price * bundle.pct) / 100; }, 0);
    } else if (bundle && eligCount > 0) {
      var need = bundle.min - eligCount;
      hint = 'add ' + need + ' more · save ' + bundle.pct + '%';
    }
    $('#bundlerow').hidden = !off;
    if (off) {
      $('#bundlelabel').textContent = 'bundle −' + bundle.pct + '%';
      $('#bundleoff').textContent = '−' + money(Math.round(off * 100) / 100);
    }
    $('#hint').textContent = notice || hint;
    $('#hint').hidden = !(notice || hint);
    $('#sum').hidden = !count;
    $('#total').textContent = money(Math.round((total - off) * 100) / 100);
    $('#checkout').href = count
      ? SHOP + '/cart/' + cart.map(function (c) { return c.id + ':' + c.qty; }).join(',')
      : SHOP + '/cart';
  }
  function openCart() {
    if (!drawer.hidden) return;
    drawer.hidden = false;
    if (!reduce) anim(drawer, 'slide', 0);
  }
  function closeCart() { drawer.hidden = true; }

  $('#items').addEventListener('click', function (e) {
    var dec = e.target.closest('[data-dec]');
    var inc = e.target.closest('[data-inc]');
    if (dec) bump(dec.getAttribute('data-dec'), -1);
    if (inc) bump(inc.getAttribute('data-inc'), 1);
  });
  cartbtn.addEventListener('click', function () { if (drawer.hidden) openCart(); else closeCart(); });
  $('#close').addEventListener('click', closeCart);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCart(); });

  /* ---------- start ---------- */
  renderCart();
  var first = viewFromPath(location.pathname);
  history.replaceState({ v: first }, '', PATHS[first] + location.search);
  setView(first);
  render(first, false);
  if (first === 'home') {
    /* warm the data so the first transition has something to show */
    loadTour();
    loadShop();
  }
})();
