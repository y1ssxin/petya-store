/* Petya design — store look controlled from the admin dashboard (Firestore: settings/design).
   Loaded in <head> on every page: applies the cached design instantly (no flash), then refreshes it.
   Inside the dashboard preview frame it also reacts to live "petya-design-preview" messages.        */
(function () {
  'use strict';
  var KEY = 'petya-design-v1';
  var DEFAULT_FONT = 'IBM Plex Sans Arabic';
  var FONTS = {
    'IBM Plex Sans Arabic': '400;500;600;700',
    'Cairo': '400;500;600;700;800',
    'Tajawal': '400;500;700;800',
    'Almarai': '400;700;800',
    'Noto Kufi Arabic': '400;500;600;700',
    'Readex Pro': '400;500;600;700',
    'Changa': '400;500;600;700;800',
    'El Messiri': '400;500;600;700',
    'Rubik': '400;500;600;700;800',
    'Reem Kufi': '400;500;600;700',
    'Baloo Bhaijaan 2': '400;500;600;700;800',
    'Lemonada': '400;500;600;700',
    'Amiri': '400;700'
  };
  var RADIUS = { sharp: 0.4, normal: 1, round: 1.4 };

  function hex(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : null; }
  function num(v, a, b, d) { v = Number(v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }
  function mix(a, pct, b) { return 'color-mix(in srgb,' + a + ' ' + pct + '%,' + b + ')'; }
  function alpha(c, a) { return 'color-mix(in srgb,' + c + ' ' + Math.round(a * 100) + '%,transparent)'; }

  function build(d) {
    d = d || {};
    var o = [], dark = [], light = [], all = [];
    var ac = hex(d.accent), ac2 = hex(d.accent2), bgD = hex(d.bgDark), bgL = hex(d.bgLight);
    if (ac) all.push('--accent:' + ac, '--accent-soft:' + alpha(ac, 0.2));
    if (ac2) all.push('--accent-2:' + ac2, '--gold-soft:' + alpha(ac2, 0.16));
    if (bgD) dark.push('--bg:' + bgD, '--bg-elev:' + mix(bgD, 90, '#fff'), '--surface:' + mix(bgD, 82, '#fff'), '--surface-2:' + mix(bgD, 72, '#fff'));
    if (bgL) light.push('--bg:' + bgL, '--bg-elev:' + mix(bgL, 70, '#fff'), '--surface:' + mix(bgL, 60, '#fff'), '--surface-2:' + mix(bgL, 88, '#000'));
    var k = RADIUS[d.radius];
    if (k && k !== 1) all.push('--radius-lg:' + Math.round(24 * k) + 'px', '--radius-md:' + Math.round(16 * k) + 'px', '--radius-sm:' + Math.round(10 * k) + 'px');
    if (all.length) o.push('html body,html body.light{' + all.join(';') + '}');
    if (dark.length) o.push('html body:not(.light){' + dark.join(';') + '}');
    if (light.length) o.push('html body.light{' + light.join(';') + '}');
    if (bgD) o.push('html body:not(.light) header{background:' + mix(bgD, 92, '#fff') + ' !important}');
    if (bgL) o.push('html body.light header{background:' + mix(bgL, 88, '#fff') + ' !important}');

    /* font */
    var f = d.font && FONTS[d.font] ? d.font : null;
    if (f && f !== DEFAULT_FONT) o.push('html body,html body *:not(svg):not(svg *){font-family:"' + f + '","' + DEFAULT_FONT + '",sans-serif !important}');

    /* background glow */
    if (d.aurora === false) o.push('html body::before{display:none !important}');
    else if (ac || ac2 || d.auroraStrength != null) {
      var A = ac || 'var(--accent)', B = ac2 || 'var(--accent-2)';
      var s = num(d.auroraStrength, 0, 100, 100) / 100;
      o.push('html body::before{opacity:' + s + ' !important}');
      if (ac || ac2) o.push('html body::before{background:radial-gradient(55% 45% at 85% 0%,' + alpha(A, 0.34) + ',transparent 70%),radial-gradient(45% 40% at 0% 30%,' + alpha(B, 0.26) + ',transparent 70%),radial-gradient(60% 50% at 100% 85%,' + alpha(A, 0.22) + ',transparent 70%),radial-gradient(50% 45% at 5% 100%,' + alpha(B, 0.2) + ',transparent 70%) !important}');
    }

    /* product cards */
    var r = d.cardRadius != null ? num(d.cardRadius, 0, 44, 26) : null;
    if (r != null) o.push('html .product-card{border-radius:' + r + 'px !important}');
    if (d.cardStyle === 'solid') o.push('html .product-card{background:var(--surface) !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;box-shadow:var(--shadow-card) !important}');
    if (d.cardStyle === 'outline') o.push('html .product-card{background:transparent !important;border:1.5px solid var(--border-strong) !important;box-shadow:none !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important}');
    if (d.cardGlow != null) o.push('html .product-card::before{opacity:' + (num(d.cardGlow, 0, 100, 100) / 100 * 0.5) + ' !important}');
    var cols = Number(d.cols);
    if (cols >= 2 && cols <= 4) o.push('@media(min-width:1000px){html #productsGrid{grid-template-columns:repeat(' + cols + ',minmax(0,1fr)) !important}}');
    var bs = { pill: '999px', round: '14px', square: '5px' }[d.btnShape];
    if (bs) o.push('html .pc-order,html .pc-duration-btn,html .btn-primary,html .btn-ghost,html .btn{border-radius:' + bs + ' !important}');
    if (d.showFeatures === false) o.push('html .product-card .pc-features{display:none !important}');
    if (d.showPill === false) o.push('html .product-card .pc-price-pill:not(.pc-soldout-pill){display:none !important}');
    /* show / hide sections (and their links in the menu) */
    var SECTIONS = { showStats: '.hero-stats', showTrust: '.trust-row', showMarquee: '.marquee-wrap', showPayments: '.payment-methods', showWhy: '#why', showHow: '#how', showFaq: '#faq', showContact: '#contact' };
    var LINKS = { showWhy: '#why', showHow: '#how', showFaq: '#faq', showContact: '#contact' };
    Object.keys(SECTIONS).forEach(function (k) {
      if (d[k] === false) {
        o.push('html body ' + SECTIONS[k] + '{display:none !important}');
        if (LINKS[k]) o.push('html body li:has(>a[href$="' + LINKS[k] + '"]){display:none !important}');
      }
    });
    if (d.btnStyle === 'solid') o.push('html body .btn-primary{background:var(--accent) !important;box-shadow:0 10px 26px ' + alpha(ac || 'var(--accent)', 0.35) + ' !important}');
    return o.join('\n');
  }

  function fontLink(name) {
    var id = 'petya-design-font', el = document.getElementById(id);
    if (!name || !FONTS[name] || name === DEFAULT_FONT) { if (el) el.remove(); return; }
    var href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@' + FONTS[name] + '&display=swap';
    if (el && el.getAttribute('href') === href) return;
    if (!el) { el = document.createElement('link'); el.id = id; el.rel = 'stylesheet'; document.head.appendChild(el); }
    el.href = href;
  }

  function apply(d) {
    var st = document.getElementById('petya-design');
    if (!st) { st = document.createElement('style'); st.id = 'petya-design'; document.head.appendChild(st); }
    st.textContent = build(d);
    fontLink(d && d.font);
  }

  /* ---------- texts, announcement bar, contact links (DOM) ---------- */
  function setText(el, val) {
    if (!el) return;
    if (el.dataset.po === undefined) el.dataset.po = el.textContent;
    el.textContent = val ? val : el.dataset.po;
  }
  function handle(v) { return String(v || '').trim().replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me|instagram\.com)\//i, '').replace(/^@/, '').replace(/\/.*$/, '').replace(/\?.*$/, ''); }
  function waHref(v) {
    v = String(v || '').trim(); if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    var n = v.replace(/[^\d]/g, ''); if (n.charAt(0) === '0') n = '213' + n.slice(1);
    return n ? 'https://wa.me/' + n : '';
  }
  function content(d) {
    d = d || {};
    var hero = document.querySelector('.hero');
    if (hero) {
      setText(hero.querySelector('.eyebrow'), d.heroEyebrow);
      var l1 = hero.querySelector('.hero-line1');
      if (l1) {
        var g = l1.querySelector('.grad');
        if (l1.dataset.po === undefined) { l1.dataset.po = (l1.firstChild && l1.firstChild.nodeType === 3 ? l1.firstChild.nodeValue : ''); }
        if (l1.firstChild && l1.firstChild.nodeType === 3) l1.firstChild.nodeValue = d.heroLine1 ? d.heroLine1 + ' ' : l1.dataset.po;
        setText(g, d.heroGrad);
      }
      setText(hero.querySelector('.hero-line2'), d.heroLine2);
      setText(hero.querySelector('.lead'), d.heroLead);
      var b = hero.querySelectorAll('.hero-actions a');
      setText(b[0], d.heroBtn1); setText(b[1], d.heroBtn2);
    }
    /* announcement bar */
    var bar = document.getElementById('petya-announce');
    if (d.announceOn && d.announceText) {
      if (!bar) { bar = document.createElement('div'); bar.id = 'petya-announce'; document.body.insertBefore(bar, document.body.firstChild); }
      bar.style.cssText = 'background:' + (hex(d.announceBg) || '#3B82F6') + ';color:' + (hex(d.announceFg) || '#fff') + ';text-align:center;padding:9px 16px;font-size:14px;font-weight:700;line-height:1.6;position:relative;z-index:120';
      bar.innerHTML = '';
      var node;
      if (d.announceLink) { node = document.createElement('a'); node.href = d.announceLink; node.style.cssText = 'color:inherit;text-decoration:underline;text-underline-offset:3px'; }
      else node = document.createElement('span');
      node.textContent = d.announceText; bar.appendChild(node);
    } else if (bar) bar.remove();
    /* contact links (static links in the page) */
    document.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.dataset.po || a.getAttribute('href') || '', key = null;
      if (/wa\.me\//i.test(h)) key = 'whatsapp';
      else if (/t\.me\/petyaservice/i.test(h)) key = 'telegramSupport';
      else if (/t\.me\/petyastoredz/i.test(h)) key = 'telegramChannel';
      else if (/instagram\.com\/petya/i.test(h)) key = 'instagram';
      else if (/^mailto:/i.test(h)) key = 'email';
      if (!key) return;
      if (a.dataset.po === undefined) a.dataset.po = h;
      var v = d[key], href = h, user = null;
      if (v) {
        if (key === 'whatsapp') href = waHref(v) || h;
        else if (key === 'email') href = 'mailto:' + String(v).trim();
        else { user = handle(v); if (user) href = key === 'instagram' ? 'https://www.instagram.com/' + user + '/' : 'https://t.me/' + user; }
      }
      a.setAttribute('href', href);
      var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = w.nextNode())) {
        var tx = n.nodeValue.trim();
        if (n.__po === undefined && ((key === 'email' && /@[\w.-]+\.\w+/.test(tx)) || ((key === 'telegramSupport' || key === 'telegramChannel' || key === 'instagram') && /^@[\w.]+$/.test(tx)))) n.__po = n.nodeValue;
        if (n.__po !== undefined) {
          if (key === 'email') n.nodeValue = v ? String(v).trim() : n.__po;
          else n.nodeValue = user ? '@' + user : n.__po;
        }
      }
    });
  }
  function whenReady(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }

  function readCache() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function writeCache(d) { try { if (d && Object.keys(d).length) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY); } catch (e) {} }

  var preview = window.self !== window.top;
  var c = readCache();
  if (c && !preview) apply(c);
  function defaultTheme(d, now) {
    try {
      if (d && (d.theme === 'light' || d.theme === 'dark') && !localStorage.getItem('petya-theme')) {
        localStorage.setItem('petya-theme', d.theme);
        if (now && document.body) document.body.classList.toggle('light', d.theme === 'light');   /* first visit: apply right away */
      }
    } catch (e) {}
  }
  if (c && !preview) defaultTheme(c);

  if (c && !preview) whenReady(function () { content(c); });
  if (preview) {
    window.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'petya-design-preview') { apply(e.data.design || {}); whenReady(function () { content(e.data.design || {}); }); }
    });
    return;
  }

  function withDb(cb, n) {
    n = n || 0;
    if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) { cb(firebase.firestore()); return; }
    if (n > 80) return;
    setTimeout(function () { withDb(cb, n + 1); }, 100);
  }
  function load() {
    withDb(function (db) {
      db.collection('settings').doc('design').get().then(function (doc) {
        var d = doc.exists ? doc.data() : {};
        writeCache(d); apply(d); defaultTheme(d, true); content(d);
      }).catch(function () {});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
  window.PetyaDesign = { apply: apply, build: build, FONTS: FONTS };
})();
