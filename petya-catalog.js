/* Petya catalog — products managed from the admin dashboard (Firestore: products/{id}).
   - index.html      : the product grid is rebuilt from the catalog (static cards stay as a fallback)
   - product pages   : price / durations / name / stock status are synced from the catalog
   - product.html    : generic page for products that were added from the dashboard (?id=slug)      */
(function () {
  'use strict';
  var KEY = 'petya-catalog-v1';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeIcon(svg) {
    return String(svg || '').replace(/<\s*script[\s\S]*?<\s*\/\s*script\s*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '');
  }
  function flexy(p) { return Math.round((Number(p) * 1.2) / 10) * 10; }
  /* discount: { type: 'percent' | 'amount', value, endsAt: 'YYYY-MM-DD' (optional) } */
  function discActive(d) {
    if (!d || !(Number(d.value) > 0) || (d.type !== 'percent' && d.type !== 'amount')) return false;
    if (d.endsAt) { var e = new Date(d.endsAt + 'T23:59:59'); if (!isNaN(e) && Date.now() > e.getTime()) return false; }
    return true;
  }
  function finalPrice(price, d) {
    price = Number(price);
    if (!discActive(d)) return price;
    var f = d.type === 'percent' ? Math.round(price * (1 - Math.min(Number(d.value), 95) / 100) / 10) * 10 : price - Number(d.value);
    return f > 0 && f < price ? Math.round(f) : price;
  }
  function discLabel(d) { return d.type === 'percent' ? '-' + Number(d.value) + '%' : '-' + Number(d.value) + ' دج'; }
  function pageId() {
    var m = location.pathname.split('/').pop().replace(/\.html?$/i, '');
    if (m === 'product') return new URLSearchParams(location.search).get('id') || '';
    return m;
  }

  function normalize(id, d) {
    d = d || {};
    var durs = (Array.isArray(d.durations) ? d.durations : []).filter(function (x) { return x && Number(x.price) > 0; })
      .map(function (x) { return { label: String(x.label == null ? '' : x.label), price: Number(x.price) }; });
    return {
      id: id, name: d.name || id, category: d.category || '', pill: d.pill || '', desc: d.desc || '',
      features: Array.isArray(d.features) ? d.features.filter(Boolean) : [],
      durations: durs, color: d.color || '#3B82F6', icon: d.icon || '',
      status: d.status === 'soldout' || d.status === 'hidden' ? d.status : 'available',
      order: Number(d.order) || 0, page: d.page || '', image: d.image || '', hasImage: !!d.hasImage,
      discount: d.discount && typeof d.discount === 'object' ? d.discount : null
    };
  }

  function readCache() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && Array.isArray(o.list) ? o.list : null; } catch (e) { return null; }
  }
  function writeCache(list) { try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), list: list })); } catch (e) {} }

  function withDb(cb, tries) {
    tries = tries || 0;
    if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) { cb(firebase.firestore()); return; }
    if (tries > 80) return;
    setTimeout(function () { withDb(cb, tries + 1); }, 100);
  }
  function fetchAll(cb) {
    withDb(function (db) {
      db.collection('products').get().then(function (snap) {
        var list = [];
        snap.forEach(function (doc) { list.push(normalize(doc.id, doc.data())); });
        list.sort(function (a, b) { return a.order - b.order; });
        cb(null, list);
      }).catch(function (e) { cb(e); });
    });
  }
  function fetchOne(id, cb) {
    withDb(function (db) {
      db.collection('products').doc(id).get().then(function (doc) {
        cb(null, doc.exists ? normalize(doc.id, doc.data()) : null);
      }).catch(function (e) { cb(e); });
    });
  }

  /* ---------------------------------------------------------------- index */
  function priceHtml(price, label, old) {
    var o = old && Number(old) > Number(price) ? '<s class="pc-old">' + esc(old) + '</s> ' : '';
    return o + esc(price) + ' <small>دج / ' + esc(label) + '</small>';
  }

  function cardHtml(p) {
    var sold = p.status === 'soldout';
    var first = p.durations[0] || { label: '', price: 0 };
    var on = discActive(p.discount), fp = finalPrice(first.price, p.discount);
    var href = p.page || ('product.html?id=' + encodeURIComponent(p.id));
    var pill = sold ? '<span class="pc-price-pill pc-soldout-pill">نفد المخزون</span>' :
      (p.pill ? '<span class="pc-price-pill">' + esc(p.pill) + '</span>' : '');
    if (on && !sold) pill = '<span class="pc-tags"><span class="pc-disc-tag">' + esc(discLabel(p.discount)) + '</span>' + pill + '</span>';
    var durs = '';
    if (p.durations.length > 1) {
      durs = '<div class="pc-duration" role="group" aria-label="اختر مدة الاشتراك">' + p.durations.map(function (d, i) {
        return '<button type="button" class="pc-duration-btn' + (i === 0 ? ' active' : '') + '" data-price="' + esc(finalPrice(d.price, p.discount)) + '" data-old="' + esc(d.price) + '" data-label="' + esc(d.label) + '">' + esc(d.label) + '</button>';
      }).join('') + '</div>';
    }
    var cta = sold ? '<span class="pc-order is-disabled" aria-disabled="true">نفد المخزون</span>' :
      '<a href="' + esc(href) + '" class="pc-order">اطلب الآن ←</a>';
    return '<div class="product-card pc-dyn' + (sold ? ' pc-soldout' : '') + '" data-id="' + esc(p.id) + '" data-category="' + esc(p.category) +
      '" data-price="' + esc(fp) + '" style="--pc-glow:' + esc(p.color) + ';">' +
      '<div class="pc-top"><div class="pc-badge" style="background:' + esc(p.color) + ';"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + safeIcon(p.icon) + '</svg></div>' + pill + '</div>' +
      '<h3>' + esc(p.name) + '</h3>' +
      (p.desc ? '<p class="desc">' + esc(p.desc) + '</p>' : '') +
      (p.features.length ? '<ul class="pc-features">' + p.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
      durs +
      '<div class="pc-footer"><div class="price">' + priceHtml(fp, first.label, on ? first.price : 0) + '</div>' + cta + '</div></div>';
  }

  var indexBound = false;
  function applyFilter(grid) {
    var active = document.querySelector('#categoryFilterBar .category-item.active');
    var f = active ? active.getAttribute('data-filter') : 'all';
    grid.querySelectorAll('.product-card').forEach(function (c) {
      c.classList.toggle('pc-hidden', !(f === 'all' || c.getAttribute('data-category') === f));
    });
  }
  function renderIndex(list) {
    var grid = document.getElementById('productsGrid');
    if (!grid) return;
    var shown = list.filter(function (p) { return p.status !== 'hidden' && p.durations.length; });
    if (!shown.length) return;                       /* empty catalog: keep the static cards */
    grid.innerHTML = shown.map(cardHtml).join('');
    applyFilter(grid);
    if (indexBound) return;
    indexBound = true;
    grid.addEventListener('click', function (e) {
      var btn = e.target.closest('.pc-duration-btn');
      if (!btn || !grid.contains(btn)) return;
      var card = btn.closest('.product-card');
      card.querySelectorAll('.pc-duration-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      var price = card.querySelector('.pc-footer .price');
      if (price) price.innerHTML = priceHtml(btn.dataset.price, btn.dataset.label, btn.dataset.old);
      card.setAttribute('data-price', btn.dataset.price);
    });
    document.querySelectorAll('#categoryFilterBar .category-item').forEach(function (b) {
      b.addEventListener('click', function () { setTimeout(function () { applyFilter(grid); }, 0); });
    });
  }

  /* --------------------------------------------------------- product page */
  function setSoldOut(form, on) {
    if (!form) return;
    var btn = form.querySelector('button[type="submit"]');
    var banner = form.querySelector('.po-soldout');
    form.dataset.soldout = on ? '1' : '';
    if (on) {
      if (btn) { if (!btn.dataset.orig) btn.dataset.orig = btn.textContent; btn.disabled = true; btn.textContent = 'نفد المخزون حالياً'; }
      if (!banner) {
        banner = document.createElement('div');
        banner.className = 'po-soldout';
        banner.textContent = 'هذا المنتج غير متوفر حالياً (نفد المخزون). سيعود قريباً — تواصل معنا لمعرفة موعد التوفر.';
        var h4 = form.querySelector('h4');
        form.insertBefore(banner, h4 ? h4.nextSibling : form.firstChild);
      }
    } else {
      if (btn && btn.dataset.orig) { btn.disabled = false; btn.textContent = btn.dataset.orig; }
      if (banner) banner.remove();
    }
  }
  /* promo image uploaded from the dashboard (stored in productImages/{id}, never loaded on the index) */
  function promoEl(form, create) {
    var el = document.getElementById('poPromo') || form.querySelector('img[src*="promo"]');
    if (!el && create) {
      el = document.createElement('img');
      el.id = 'poPromo';
      el.style.cssText = 'width:100%;display:block;margin-bottom:8px;';
      form.insertBefore(el, form.firstChild);
    }
    return el;
  }
  function loadPromo(p) {
    var form = document.getElementById('poForm'); if (!form) return;
    var el = promoEl(form, false);
    if (p.image && !p.hasImage) { el = promoEl(form, true); el.src = p.image; el.alt = p.name; el.hidden = false; return; }
    if (!p.hasImage) { if (el && el.id === 'poPromo' && !el.getAttribute('src')) el.hidden = true; return; }
    withDb(function (db) {
      db.collection('productImages').doc(p.id).get().then(function (doc) {
        var data = doc.exists && doc.data().data;
        if (!data) return;
        el = promoEl(form, true);
        el.src = data; el.alt = p.name; el.hidden = false;
        el.style.borderRadius = '3.2% / 6.4%';
      }).catch(function () {});
    });
  }
  var guardAdded = false;
  function guardForm(form) {
    if (!form || guardAdded) return;
    guardAdded = true;
    form.addEventListener('submit', function (e) {
      if (form.dataset.soldout === '1') { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  function showPrice(price, label, old) {
    var pe = document.getElementById('poPriceValue');
    if (pe) pe.innerHTML = priceHtml(price, label, old);
    var fe = document.getElementById('poFlexyValue');
    if (fe) fe.innerHTML = '📱 السعر عبر فليكسي Djezzy (+20%): <b>' + flexy(price) + ' دج</b>';
    if (window.__setProduct) window.__setProduct(null, price);
  }
  function applyToPage(p, generic) {
    var info = document.querySelector('.pm-info');
    var form = document.getElementById('poForm');
    if (!info || !form) return;
    guardForm(form);

    var h1 = info.querySelector('h1');
    if (h1 && p.name) h1.textContent = p.name;
    if (window.__setProduct) window.__setProduct(p.name, null);
    if (generic) {
      document.title = p.name + ' | Petya Digital Product';
      var pg = document.getElementById('pgName'); if (pg) pg.textContent = p.name;
      var grid = document.querySelector('.pm-grid');
      if (grid) grid.style.setProperty('--pc-glow', p.color);
      var badge = info.querySelector('.pc-badge');
      if (badge) { badge.style.background = p.color; var sv = badge.querySelector('svg'); if (sv) sv.innerHTML = safeIcon(p.icon); }
    }
    var desc = info.querySelector('p.desc');
    if (desc && p.desc) desc.textContent = p.desc;
    var pill = info.querySelector('.pc-price-pill');
    if (pill) { if (p.pill) { pill.textContent = p.pill; pill.hidden = false; } else if (generic) pill.hidden = true; }
    var ul = info.querySelector('ul.pc-features');
    if (ul && p.features.length) ul.innerHTML = p.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');

    /* durations + price */
    if (p.durations.length) {
      var group = info.querySelector('.pc-duration');
      var priceEl = document.getElementById('poPriceValue');
      if (p.durations.length > 1) {
        if (!group) {
          group = document.createElement('div');
          group.className = 'pc-duration';
          group.setAttribute('role', 'group');
          group.setAttribute('aria-label', 'اختر مدة الاشتراك');
          if (priceEl) priceEl.parentNode.insertBefore(group, priceEl);
        }
        group.style.display = '';
        group.innerHTML = p.durations.map(function (d, i) {
          return '<button type="button" class="pc-duration-btn po-duration-btn' + (i === 0 ? ' active' : '') + '" data-price="' + esc(finalPrice(d.price, p.discount)) + '" data-old="' + esc(d.price) + '" data-label="' + esc(d.label) + '">' + esc(d.label) + '</button>';
        }).join('');
        if (!group.__petya) {
          group.__petya = true;
          group.addEventListener('click', function (e) {
            var b = e.target.closest('.po-duration-btn'); if (!b) return;
            group.querySelectorAll('.po-duration-btn').forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            showPrice(Number(b.dataset.price), b.dataset.label, Number(b.dataset.old));
          });
        }
      } else if (group) {
        group.innerHTML = '';
        group.style.display = 'none';
      }
      var d0 = p.durations[0], f0 = finalPrice(d0.price, p.discount);
      showPrice(f0, d0.label, discActive(p.discount) ? d0.price : 0);
    }
    loadPromo(p);
    setSoldOut(form, p.status !== 'available');
  }

  function relatedCards(list, selfId) {
    var box = document.getElementById('relGrid');
    if (!box) return;
    var items = list.filter(function (p) { return p.id !== selfId && p.status === 'available' && p.durations.length; }).slice(0, 3);
    var sec = document.getElementById('relSection');
    if (!items.length) { if (sec) sec.hidden = true; return; }
    if (sec) sec.hidden = false;
    box.innerHTML = items.map(function (p) {
      var href = p.page || ('product.html?id=' + encodeURIComponent(p.id));
      return '<a class="product-card rp-card" href="' + esc(href) + '" style="--pc-glow:' + esc(p.color) + ';"><div class="pc-top"><div class="pc-badge" style="background:' + esc(p.color) + ';"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + safeIcon(p.icon) + '</svg></div>' + (p.pill ? '<span class="pc-price-pill">' + esc(p.pill) + '</span>' : '') + '</div><h3>' + esc(p.name) + '</h3><p class="desc">' + esc(p.desc) + '</p><div class="pc-footer"><div class="price">' + priceHtml(finalPrice(p.durations[0].price, p.discount), p.durations[0].label, discActive(p.discount) ? p.durations[0].price : 0) + '</div><span class="pc-order">اطلب الآن ←</span></div></a>';
    }).join('');
  }

  /* static "related products" cards on product pages follow the catalog (price / stock / hidden) */
  function syncStaticRelated(list) {
    document.querySelectorAll('a.rp-card[href]').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (!/^[\w-]+\.html$/.test(href)) return;
      var p = list.filter(function (x) { return x.id === href.replace(/\.html$/, ''); })[0];
      if (!p) return;
      if (p.status === 'hidden') { a.remove(); return; }
      var price = a.querySelector('.price');
      if (price && p.durations.length) price.innerHTML = priceHtml(finalPrice(p.durations[0].price, p.discount), p.durations[0].label, discActive(p.discount) ? p.durations[0].price : 0);
      var pill = a.querySelector('.pc-price-pill');
      if (p.status === 'soldout') {
        if (!pill) { pill = document.createElement('span'); pill.className = 'pc-price-pill'; var top = a.querySelector('.pc-top'); if (top) top.appendChild(pill); }
        if (pill) { pill.textContent = 'نفد المخزون'; pill.classList.add('pc-soldout-pill'); }
      }
    });
  }

  function notFound() {
    var info = document.querySelector('.pm-info'), form = document.getElementById('poForm');
    if (info) info.innerHTML = '<h1 style="font-size:26px;font-weight:800;margin-bottom:14px;">المنتج غير موجود</h1><p class="desc">تعذّر العثور على هذا المنتج. <a href="index.html#products" style="text-decoration:underline;">العودة إلى المنتجات</a></p>';
    if (form) form.style.display = 'none';
  }

  /* ----------------------------------------------------------------- boot */
  function boot() {
    var cached = readCache();
    if (document.getElementById('productsGrid')) {
      if (cached) renderIndex(cached);
      fetchAll(function (err, list) { if (err || !list || !list.length) return; writeCache(list); renderIndex(list); });
      return;
    }
    if (document.getElementById('poForm') && document.querySelector('.pm-info')) {
      var id = pageId(), generic = /(^|\/)product(\.html)?$/i.test(location.pathname);
      if (!id) { if (generic) notFound(); return; }
      if (cached) {
        var c = cached.filter(function (p) { return p.id === id; })[0];
        if (c) { applyToPage(c, generic); }
        relatedCards(cached, id); syncStaticRelated(cached);
      }
      fetchOne(id, function (err, p) {
        if (err) return;
        if (!p) { if (generic && !(cached && cached.some(function (x) { return x.id === id; }))) notFound(); return; }
        applyToPage(p, generic);
        fetchAll(function (e2, list) { if (!e2 && list) { writeCache(list); relatedCards(list, id); syncStaticRelated(list); } });
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.PetyaCatalog = { fetchAll: fetchAll, normalize: normalize, finalPrice: finalPrice, discActive: discActive };
})();
