/* NOFAL STORE — تطبيق العملاء
   - الدخول: رقم الهاتف + كلمة المرور (يُنشئها البائع)
   - clients/{uid}      : ربط الحساب بالبائع + رمز صفحة الحساب
   - shares/{token}     : الرصيد والمعاملات (يحدّثها البائع)
   - shares/{token}/tx  : صورة المعاملة وصورة الإيصال
   - msgs               : الرسائل وطلبات الخدمة */
(function () {
  'use strict';
  var DOMAIN = 'client.nofalstore.app';
  firebase.initializeApp(window.NS.FIREBASE_CONFIG);
  var auth = firebase.auth(), db = firebase.firestore();
  try { db.enablePersistence().catch(function () { }); } catch (e) { }

  var $ = function (id) { return document.getElementById(id); };
  var S = { user: null, client: null, data: null, msgs: [], view: 'account', shown: 60, unsubs: [] };
  var I = function (n, sz) { return window.icon ? window.icon(n, sz || 20) : ''; };
  var VERSION = '1.3';

  // ---------- الإعدادات المحلية (المظهر، حجم الخط، إخفاء الرصيد) ----------
  var PREF = { theme: 'auto', font: 'm', hideBal: false };
  try { PREF = Object.assign(PREF, JSON.parse(localStorage.getItem('nofal_client_prefs')) || {}); } catch (e) { }
  function savePrefs() { try { localStorage.setItem('nofal_client_prefs', JSON.stringify(PREF)); } catch (e) { } applyPrefs(); }
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function applyPrefs() {
    var dark = PREF.theme === 'dark' || (PREF.theme === 'auto' && mq && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.font = PREF.font;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0f1518' : '#0f8b82';
  }
  if (mq && mq.addEventListener) mq.addEventListener('change', applyPrefs);
  applyPrefs();
  document.querySelectorAll('[data-ic]').forEach(function (e) { e.innerHTML = I(e.dataset.ic, +e.dataset.size || 22); });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function latin(s) { return String(s || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }); }
  function num(n) { n = Math.round((Number(n) || 0) * 100) / 100; return n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function when(ts, mode) {
    if (mode === 2) return '';
    var d = new Date(ts), day = d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    return mode === 1 ? day : day + ' • ' + d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  }
  function normPhone(p) {
    var d = latin(p).replace(/\D/g, '');
    if (d.indexOf('0020') === 0) d = d.slice(4); else if (d.indexOf('20') === 0 && d.length === 12) d = d.slice(2);
    if (d.length === 10 && d[0] === '1') d = '0' + d;
    return d;
  }
  var tt = null;
  function toast(m) { var t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(tt); tt = setTimeout(function () { t.classList.add('hidden'); }, 3200); }

  // ---------- النوافذ ----------
  function sheet(html, onReady) { $('sheetBody').innerHTML = html; $('sheet').classList.remove('hidden'); if (onReady) onReady($('sheetBody')); }
  function closeSheet() { $('sheet').classList.add('hidden'); $('sheetBody').innerHTML = ''; }
  $('sheetX').onclick = closeSheet;
  $('sheet').onclick = function (e) { if (e.target === $('sheet')) closeSheet(); };
  function full(src) {
    var d = document.createElement('div'); d.className = 'full';
    d.innerHTML = '<button>' + I('x', 18) + ' إغلاق</button><img src="' + src + '" alt="">';
    d.querySelector('button').onclick = function () { d.remove(); };
    document.body.appendChild(d);
  }
  // زرار الرجوع في أندرويد
  try {
    var App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (App) App.addListener('backButton', function () {
      var f = document.querySelector('.full');
      if (f) return f.remove();
      if (!$('sheet').classList.contains('hidden')) return closeSheet();
      if (!$('drawer').classList.contains('hidden')) return closeDrawer();
      if (S.user && S.view !== 'account') return go('account');
      App.exitApp();
    });
  } catch (e) { }

  // ---------- الدخول ----------
  $('lGo').onclick = async function () {
    var phone = normPhone($('lPhone').value), pass = $('lPass').value;
    $('lErr').textContent = '';
    if (!/^01\d{9}$/.test(phone)) return ($('lErr').textContent = 'أدخل رقم هاتف صحيحًا مكوّنًا من 11 رقمًا');
    if (!pass) return ($('lErr').textContent = 'أدخل كلمة المرور');
    var b = $('lGo'); b.disabled = true; b.textContent = 'جارٍ تسجيل الدخول…';
    try {
      var l = await db.collection('logins').doc(phone).get();
      if (!l.exists || !l.data().customerKey) throw { code: 'no-account' };
      await auth.signInWithEmailAndPassword(phone + '.' + l.data().v + '@' + DOMAIN, pass);
    } catch (e) {
      var c = e && (e.code || e.message) || '';
      $('lErr').textContent = c === 'no-account' ? 'لا يوجد حساب مرتبط بهذا الرقم، يُرجى التواصل مع البائع'
        : /wrong-password|invalid-credential|invalid-login/.test(c) ? 'كلمة المرور غير صحيحة'
        : /too-many/.test(c) ? 'محاولات كثيرة، يُرجى الانتظار قليلًا ثم المحاولة مجددًا'
        : /network|unavailable/.test(c) ? 'لا يوجد اتصال بالإنترنت' : 'تعذّر تسجيل الدخول: ' + c;
    } finally { b.disabled = false; b.textContent = 'تسجيل الدخول'; }
  };
  $('lPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('lGo').click(); });
  // آيفون من المتصفح: إرشاده لإضافة الصفحة إلى الشاشة الرئيسية
  try {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !standalone && !localStorage.getItem('nofal_a2hs')) {
      setTimeout(function () { sheet('<h3 class="sh-t">أضِف التطبيق إلى الشاشة الرئيسية</h3><div style="line-height:2">1. اضغط زر المشاركة ' + I('upload', 16) + ' أسفل متصفح Safari<br>2. اختر <b>«إضافة إلى الشاشة الرئيسية»</b><br>3. اضغط <b>«إضافة»</b>، وستظهر أيقونة NOFAL STORE على الشاشة</div><button class="btn pri" id="a2hsOk">حسنًا</button>', function () { $('a2hsOk').onclick = function () { localStorage.setItem('nofal_a2hs', '1'); closeSheet(); }; }); }, 1500);
    }
  } catch (e) { }

  // ---------- لوحة الإعدادات الجانبية ----------
  function shopPhones() { return ((S.data && S.data.shop && S.data.shop.phones) || '').split(/[-–,،\s]+/).filter(function (x) { return /\d{6,}/.test(x); }); }
  function wa(p) { var d = latin(p).replace(/\D/g, ''); if (d[0] === '0') d = '2' + d; return 'https://wa.me/' + d; }
  function openUrl(u) { try { window.open(u, '_system'); } catch (e) { location.href = u; } }
  function seg(name, opts, cur) { return '<div class="seg" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" class="' + (o[0] === cur ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function closeDrawer() { $('drawer').classList.add('hidden'); }
  function openDrawer() {
    var name = (S.data && S.data.name) || (S.client && S.client.name) || '', phone = (S.client && S.client.phone) || '';
    var shop = (S.data && S.data.shop && S.data.shop.name) || 'NOFAL STORE';
    var h = '<div class="dr-head"><div class="dr-av">' + I('user', 26) + '</div><div><b>' + esc(name) + '</b><div class="mut small" dir="ltr">' + esc(phone) + '</div></div></div>' +
      '<div class="dr-sec">التواصل مع البائع</div><div class="dr-card"><div class="dr-shop">' + I('store', 18) + ' <b>' + esc(shop) + '</b></div>' +
      shopPhones().map(function (p) { return '<div class="dr-row2"><span dir="ltr">' + esc(p) + '</span><span class="grow"></span><button class="ib" data-tel="' + esc(p) + '" aria-label="اتصال">' + I('phone', 18) + '</button><button class="ib" data-wa="' + esc(p) + '" aria-label="واتساب">' + I('msg', 18) + '</button></div>'; }).join('') +
      '<button class="dr-item" id="drChat">' + I('chat', 20) + '<span class="grow">مراسلة البائع من التطبيق</span>' + I('left', 16) + '</button></div>' +
      '<div class="dr-sec">المظهر</div><div class="dr-card">' +
      '<div class="dr-lbl">' + I('palette', 18) + ' السمة</div>' + seg('theme', [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']], PREF.theme) +
      '<div class="dr-lbl">' + I('fontSize', 18) + ' حجم الخط</div>' + seg('font', [['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير']], PREF.font) + '</div>' +
      '<div class="dr-sec">الخصوصية</div><div class="dr-card"><label class="dr-item">' + I('eyeOff', 20) + '<span class="grow">إخفاء الرصيد عند فتح التطبيق</span><input type="checkbox" class="switch-in" id="drHide"' + (PREF.hideBal ? ' checked' : '') + '></label></div>' +
      '<div class="dr-card"><button class="dr-item danger" id="drOut">' + I('logout', 20) + '<span class="grow">تسجيل الخروج</span></button></div>' +
      '<div class="foot">NOFAL STORE • الإصدار ' + VERSION + '</div>';
    $('drawerBody').innerHTML = h;
    $('drawer').classList.remove('hidden');
    var el = $('drawerBody');
    el.querySelectorAll('[data-tel]').forEach(function (b) { b.onclick = function () { openUrl('tel:' + b.dataset.tel); }; });
    el.querySelectorAll('[data-wa]').forEach(function (b) { b.onclick = function () { openUrl(wa(b.dataset.wa)); }; });
    el.querySelectorAll('[data-seg]').forEach(function (box) { box.querySelectorAll('button').forEach(function (b) { b.onclick = function () {
      PREF[box.dataset.seg] = b.dataset.v; savePrefs(); box.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    }; }); });
    $('drHide').onchange = function () { PREF.hideBal = this.checked; S.hideNow = PREF.hideBal; savePrefs(); if (S.view === 'account') renderAccount(); };
    $('drChat').onclick = function () { closeDrawer(); go('chat'); };
    $('drOut').onclick = async function () { closeDrawer(); await stopPush(); auth.signOut(); };
  }
  $('menuBtn').onclick = openDrawer;
  $('drawer').onclick = function (e) { if (e.target === $('drawer')) closeDrawer(); };
  $('drawerX').onclick = closeDrawer;
  // زر التواصل السريع في الأعلى
  $('contactBtn').onclick = function () {
    var ph = shopPhones();
    sheet('<h3 class="sh-t">التواصل مع البائع</h3><div class="menu">' +
      ph.map(function (p) { return '<button data-tel="' + esc(p) + '">' + I('phone', 20) + ' اتصال <span dir="ltr">' + esc(p) + '</span></button><button data-wa="' + esc(p) + '">' + I('msg', 20) + ' واتساب <span dir="ltr">' + esc(p) + '</span></button>'; }).join('') +
      '<button id="ctChat">' + I('chat', 20) + ' مراسلة البائع من التطبيق</button></div>', function (el) {
      el.querySelectorAll('[data-tel]').forEach(function (b) { b.onclick = function () { openUrl('tel:' + b.dataset.tel); }; });
      el.querySelectorAll('[data-wa]').forEach(function (b) { b.onclick = function () { openUrl(wa(b.dataset.wa)); }; });
      $('ctChat').onclick = function () { closeSheet(); go('chat'); };
    });
  };
  S.hideNow = PREF.hideBal;

  auth.onAuthStateChanged(function (u) {
    S.unsubs.forEach(function (f) { try { f(); } catch (e) { } }); S.unsubs = [];
    S.user = u; S.client = null; S.data = null; S.msgs = [];
    if (!u) { show('login'); $('tabs').classList.add('hidden'); $('menuBtn').classList.add('hidden'); $('contactBtn').classList.add('hidden'); $('who').textContent = ''; return; }
    $('tabs').classList.remove('hidden'); $('menuBtn').classList.remove('hidden'); $('contactBtn').classList.remove('hidden');
    go('account');
    $('account').innerHTML = '<div class="spin"></div>';
    S.unsubs.push(db.collection('clients').doc(u.uid).onSnapshot(function (d) {
      if (!d.exists) { toast('تم إيقاف هذا الحساب، يُرجى التواصل مع البائع'); auth.signOut(); return; }
      var c = d.data(), first = !S.client || S.client.token !== c.token;
      S.client = c; $('who').textContent = (S.data && S.data.name) || c.name || '';
      if (first) watchShare(c.token);
    }, function (e) { toast('تعذّر فتح الحساب: ' + (e.code || e.message)); }));
    initPush(u);
    S.unsubs.push(db.collection('msgs').where('client', '==', u.uid).onSnapshot(function (snap) {
      S.msgs = snap.docs.map(function (d) { var m = d.data(); m.id = d.id; return m; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      badge(); if (S.view === 'chat') renderChat(); if (S.view === 'request') renderRequest();
    }, function () { }));
  });

  // ---------- الإشعارات (تنفيذ الطلب، رسالة من البائع، معاملة جديدة) ----------
  var pushOn = false, pushToken = null;
  async function initPush(u) {
    var PN = window.NOFAL_PUSH && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins.PushNotifications;
    if (!PN || pushOn) return;
    pushOn = true;
    try {
      await PN.createChannel({ id: 'nofal', name: 'الحساب والطلبات', importance: 5, visibility: 1, sound: 'default', vibration: true }).catch(function () { });
      var p = await PN.checkPermissions();
      if (p.receive !== 'granted') p = await PN.requestPermissions();
      if (p.receive !== 'granted') return;
      await PN.addListener('registration', function (t) {
        pushToken = t.value;
        db.collection('pushTokens').doc(t.value).set({ uid: u.uid, app: 'client', at: Date.now(), platform: 'android' }).catch(function () { });
      });
      await PN.addListener('pushNotificationActionPerformed', function (a) {
        var d = (a && a.notification && a.notification.data) || {};
        go(d.go === 'account' ? 'account' : d.go === 'request' ? 'request' : 'chat');
      });
      await PN.register();
    } catch (e) { pushOn = false; }
  }
  async function stopPush() { if (pushToken) { try { await db.collection('pushTokens').doc(pushToken).delete(); } catch (e) { } } pushOn = false; }

  var shareUnsub = null;
  function watchShare(token) {
    if (shareUnsub) shareUnsub();
    shareUnsub = db.collection('shares').doc(token).onSnapshot(function (d) {
      if (!d.exists) { $('account').innerHTML = '<div class="card empty">الحساب غير متاح حاليًا، يُرجى التواصل مع البائع.</div>'; return; }
      try { S.data = JSON.parse(d.data().data); } catch (e) { return; }
      if (S.data.shop && S.data.shop.name) $('shopName').textContent = S.data.shop.name;
      if (S.data.name) $('who').textContent = S.data.name;   // الاسم من صفحة الحساب (يتحدّث مع أي تعديل لدى البائع)
      if (S.view === 'account') renderAccount();
      if (S.view === 'request') renderRequest();
    }, function (e) { if (!S.data) $('account').innerHTML = '<div class="card empty">تعذّر فتح الحساب.<br>تحقّق من اتصالك بالإنترنت.</div>'; });
    S.unsubs.push(function () { if (shareUnsub) shareUnsub(); shareUnsub = null; });
  }

  // ---------- التنقل ----------
  function show(id) { ['login', 'account', 'request', 'chat'].forEach(function (v) { $(v).classList.toggle('hidden', v !== id); }); }
  function go(v) {
    S.view = v; show(v);
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
    if (v === 'account') renderAccount(); else if (v === 'request') renderRequest(); else renderChat();
    window.scrollTo(0, v === 'chat' ? document.body.scrollHeight : 0);
  }
  document.querySelectorAll('#tabs button').forEach(function (b) { b.onclick = function () { go(b.dataset.v); }; });
  function badge() {
    var n = S.msgs.filter(function (m) { return m.from === 'shop' && !m.seenByClient; }).length +
      S.msgs.filter(function (m) { return m.kind === 'req' && m.from === 'client' && m.status !== 'pending' && !m.seenByClient; }).length;
    $('badge').textContent = n ? String(n) : '';
  }

  // ---------- حسابي ----------
  var DOTS = '••••••';
  function renderAccount() {
    var d = S.data, el = $('account');
    if (!d) return;
    var bal = Number(d.balance) || 0, cur = d.currency || 'جنيه';
    var hid = S.hideNow && bal !== 0;
    var lbl = bal < 0 ? 'مستحق عليك' : bal > 0 ? 'رصيد لك' : 'الحساب مسدَّد';
    var h = '<div class="card bal"><div class="bal-top"><span>الرصيد الحالي</span><button class="eye" id="balEye" aria-label="إظهار أو إخفاء الرصيد">' + I(S.hideNow ? 'eyeOff' : 'eye', 20) + '</button></div>' +
      '<div class="amt"><span dir="ltr">' + (hid ? DOTS : num(Math.abs(bal))) + '</span> <small>' + esc(cur) + '</small></div>' +
      '<span class="lbl">' + lbl + '</span><div class="upd">آخر تحديث: ' + esc(when(d.at || Date.now())) + '</div></div>';
    var tx = (d.txns || []).slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var run = bal - tx.reduce(function (s, t) { return s + (t.type === 'give' ? -1 : 1) * t.amount; }, 0);
    tx.forEach(function (t) { run += (t.type === 'give' ? -1 : 1) * t.amount; t._run = run; });
    tx.reverse();
    h += '<h2>المعاملات (' + tx.length + ')</h2><div class="card list">';
    if (!tx.length) h += '<div class="empty">لا توجد معاملات بعد</div>';
    tx.slice(0, S.shown).forEach(function (t, i) {
      var g = t.type === 'give';
      h += '<div class="tx" data-i="' + i + '"><div class="txi ' + t.type + '">' + I(g ? 'up' : 'down', 18) + '</div>' +
        '<div class="grow"><div class="note">' + esc((t.note || (g ? 'خدمة' : 'دفعة')).split('\n')[0]) + '</div>' + (t.d === 2 ? '' : '<div class="when">' + esc(when(t.at, t.d)) + '</div>') +
        (t.x ? '<div class="att">' + I('clip', 12) + ' مرفق</div>' : '') + '</div>' +
        '<div class="end"><div class="a ' + t.type + '" dir="ltr">' + num(t.amount) + '</div><div class="run">' + (g ? 'مستحق' : 'مدفوع') + ' • الرصيد ' + (hid && t._run ? DOTS : num(Math.abs(t._run))) + '</div></div></div>';
    });
    if (tx.length > S.shown) h += '<button class="btn" id="more">عرض المعاملات الأقدم (' + (tx.length - S.shown) + ')</button>';
    h += '</div>';
    if (d.archivedCount) h += '<div class="foot">توجد ' + d.archivedCount + ' معاملة قديمة مؤرشفة غير معروضة هنا</div>';
    el.innerHTML = h;
    el.querySelectorAll('.tx').forEach(function (r) { r.onclick = function () { detail(tx[+r.dataset.i]); }; });
    var m = $('more'); if (m) m.onclick = function () { S.shown += 100; renderAccount(); };
    $('balEye').onclick = function () { S.hideNow = !S.hideNow; renderAccount(); };
  }

  function detail(t) {
    var g = t.type === 'give';
    sheet('<div class="dt-amt ' + 'a ' + t.type + '">' + num(t.amount) + ' ' + esc(S.data.currency || 'جنيه') + '</div>' +
      '<div style="text-align:center;font-weight:700" class="mut">' + (g ? 'مستحق عليك (خدمة من البائع)' : 'دفعة مسدَّدة للبائع') + '</div>' +
      (t.d === 2 ? '' : '<div style="text-align:center" class="mut small">' + esc(when(t.at, t.d)) + '</div>') +
      '<div class="dt-note">' + esc(t.note || '') + '</div><div class="thumbs" id="thumbs">' + (t.x ? '<div class="spin"></div>' : '') + '</div>', function () {
      if (!t.x || !t.id) return;
      db.collection('shares').doc(S.client.token).collection('tx').doc(t.id).get().then(function (d) {
        var box = $('thumbs'); if (!box) return;
        var x = d.exists ? d.data() : {};
        box.innerHTML = '';
        [['receipt', 'الإيصال'], ['photo', 'الصورة المرفقة']].forEach(function (k) {
          if (!x[k[0]]) return;
          var w = document.createElement('div');
          w.innerHTML = '<img alt=""><div class="mut small">' + k[1] + '</div>';
          w.querySelector('img').src = x[k[0]];
          w.querySelector('img').onclick = function () { full(x[k[0]]); };
          box.appendChild(w);
        });
        if (!box.children.length) box.innerHTML = '<div class="mut small">لم يكتمل رفع الصورة بعد، يُرجى المحاولة لاحقًا</div>';
      }).catch(function () { var box = $('thumbs'); if (box) box.innerHTML = '<div class="mut small">تعذّر تحميل الصورة حاليًا</div>'; });
    });
  }

  // ---------- طلب خدمة ----------
  var ST = { pending: I('wait', 14) + ' قيد الانتظار', done: I('ok', 14) + ' تم التنفيذ', rejected: I('no', 14) + ' مرفوض' };
  var CATS = window.NOFAL_SERVICES || [];
  var RQ = { cat: null, q: '' };
  function reqCard(m) {
    var f = (m.fields || []).map(function (x) { return '<div class="mut small">' + esc(x.label) + ': <b dir="auto">' + esc(x.value) + '</b></div>'; }).join('');
    return '<div class="req"><b>' + esc(m.service || 'خدمة') + '</b>' + (m.amount ? ' — <span dir="ltr">' + num(m.amount) + '</span>' : '') + f +
      (m.text ? '<div class="mut small" style="white-space:pre-line">' + esc(m.text) + '</div>' : '') +
      '<div class="st ' + m.status + '">' + (ST[m.status] || m.status) + '</div>' + (m.reply ? '<div class="small">رد البائع: ' + esc(m.reply) + '</div>' : '') +
      '<div class="mut small">' + esc(when(m.at)) + '</div></div>';
  }
  function renderRequest() {
    var el = $('request');
    var h = '';
    var mine = S.msgs.filter(function (m) { return m.kind === 'req'; }).reverse();
    var pend = mine.filter(function (m) { return m.status === 'pending'; });
    if (pend.length) h += '<h2>طلبات قيد الانتظار (' + pend.length + ')</h2><div class="card">' + pend.map(reqCard).join('') + '</div>';
    h += '<div class="svc-q-wrap">' + I('search', 18) + '<input id="svcQ" class="svc-q" placeholder="ابحث عن خدمة (فودافون، كهرباء، فاتورة…)" value="' + esc(RQ.q) + '"></div>';
    var q = RQ.q.trim();
    if (q) {
      var hits = [];
      CATS.forEach(function (c) { c.items.forEach(function (it) { if ((it.name + ' ' + c.name).indexOf(q) >= 0) hits.push([c, it]); }); });
      h += '<div class="tiles">' + hits.map(function (x) { return tile(x[1].icon, x[1].name, 'data-svc="' + x[0].id + '|' + x[1].id + '"', x[1].color || x[0].color); }).join('') + '</div>';
      if (!hits.length) h += '<div class="empty">لا توجد خدمة بهذا الاسم، جرّب «خدمات أخرى»</div>';
    } else if (RQ.cat) {
      var c = CATS.filter(function (x) { return x.id === RQ.cat; })[0];
      h += '<div class="crumb"><button id="svcBack">' + I('right', 16) + ' جميع الخدمات</button><b>' + esc(c.name) + '</b></div>';
      h += '<div class="tiles">' + c.items.map(function (it) { return tile(it.icon, it.name, 'data-svc="' + c.id + '|' + it.id + '"', it.color || c.color); }).join('') + '</div>';
    } else {
      h += '<h2>الخدمات</h2><div class="tiles">' + CATS.map(function (c) { return tile(c.icon, c.name, 'data-cat="' + c.id + '"', c.color); }).join('') + '</div>';
    }
    var old = mine.filter(function (m) { return m.status !== 'pending'; });
    if (old.length) h += '<h2>الطلبات السابقة (' + old.length + ')</h2><div class="card">' + old.slice(0, 30).map(reqCard).join('') + '</div>';
    el.innerHTML = h;
    var qi = $('svcQ');
    qi.oninput = function () { RQ.q = qi.value; var pos = qi.selectionStart; renderRequest(); var n = $('svcQ'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } };
    el.querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { RQ.cat = b.dataset.cat; renderRequest(); window.scrollTo(0, 0); }; });
    el.querySelectorAll('[data-svc]').forEach(function (b) { b.onclick = function () { var p = b.dataset.svc.split('|'); openService(p[0], p[1]); }; });
    var bk = $('svcBack'); if (bk) bk.onclick = function () { RQ.cat = null; renderRequest(); };
    seen(mine.filter(function (m) { return m.status !== 'pending' && !m.seenByClient; }));
  }
  function tile(icon, name, attr, color) {
    color = color || '#0f8b82';
    return '<button class="tile" ' + attr + '><span class="ti" style="background:' + color + '1a;color:' + color + '">' + I(icon, 24) + '</span><span class="tn">' + esc(name) + '</span></button>';
  }

  // فورم الخدمة
  function openService(cid, sid) {
    var c = CATS.filter(function (x) { return x.id === cid; })[0], it = c.items.filter(function (x) { return x.id === sid; })[0];
    var last = {}; try { last = JSON.parse(localStorage.getItem('nofal_last_' + sid)) || {}; } catch (e) { }
    var me = (S.client && S.client.phone) || '';
    var col = it.color || c.color;
    var h = '<div class="svc-head"><span class="ti big" style="background:' + col + '1a;color:' + col + '">' + I(it.icon, 28) + '</span><div><b>' + esc(it.name) + '</b><div class="mut small">' + esc(c.name) + '</div></div></div>';
    it.fields.forEach(function (f, i) {
      var v = last[f.k] || (f.k === 'mobile' && f.type === 'tel' ? me : '');
      h += '<label>' + esc(f.label) + '</label>';
      if (f.type === 'choice') h += '<div class="chips" data-f="' + i + '">' + f.options.map(function (o) { return '<button type="button" class="chip' + (o === v ? ' on' : '') + '">' + esc(o) + '</button>'; }).join('') + '</div>';
      else h += '<input data-f="' + i + '" ' + (f.type === 'tel' ? 'type="tel" inputmode="numeric" dir="ltr"' : 'type="text"') + ' placeholder="' + esc(f.ph || '') + '" value="' + esc(v) + '">' +
        (f.k === 'mobile' && me ? '<button type="button" class="mini" data-me="' + i + '">' + I('mobile', 14) + ' استخدام رقمي (' + esc(me) + ')</button>' : '');
    });
    h += '<label>المبلغ' + (it.amountOptional ? ' (اتركه فارغًا إن لم يكن معلومًا)' : '') + '</label><input id="svA" type="text" inputmode="decimal" dir="ltr" placeholder="0">';
    if (it.amounts) h += '<div class="chips amt">' + it.amounts.map(function (a) { return '<button type="button" class="chip" data-a="' + a + '">' + a + '</button>'; }).join('') + '</div>';
    h += '<label>ملاحظة (اختياري)</label><textarea id="svN" rows="2"></textarea><div id="svErr" class="err"></div><button class="btn pri" id="svGo">متابعة</button>';
    sheet(h, function (el) {
      el.querySelectorAll('.chips[data-f]').forEach(function (box) { box.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { box.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); }; }); });
      el.querySelectorAll('[data-me]').forEach(function (b) { b.onclick = function () { el.querySelector('input[data-f="' + b.dataset.me + '"]').value = me; }; });
      el.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { $('svA').value = b.dataset.a; el.querySelectorAll('[data-a]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      $('svGo').onclick = function () {
        var vals = [], bad = '';
        it.fields.forEach(function (f, i) {
          var v = '';
          if (f.type === 'choice') { var on = el.querySelector('.chips[data-f="' + i + '"] .chip.on'); v = on ? on.textContent : ''; }
          else { v = el.querySelector('input[data-f="' + i + '"]').value.trim(); if (f.type === 'tel') v = latin(v).replace(/[^\d+]/g, ''); }
          if (!v && !bad) bad = 'يُرجى إدخال: ' + f.label;
          else if (v && f.re && !new RegExp(f.re).test(v) && !bad) bad = f.err || ('تحقّق من: ' + f.label);
          vals.push({ k: f.k, label: f.label, value: v });
        });
        var a = Number(latin($('svA').value).replace(/[^\d.]/g, '')) || 0;
        if (!a && !it.amountOptional && !bad) bad = 'أدخل المبلغ';
        if (bad) { $('svErr').textContent = bad; return; }
        var note = $('svN').value.trim();
        var m = {}; vals.forEach(function (v) { m[v.k] = v.value; }); try { localStorage.setItem('nofal_last_' + sid, JSON.stringify(m)); } catch (e) { }
        confirmReq(c, it, vals, a, note);
      };
    });
  }
  // تأكيد قبل الإرسال
  function confirmReq(c, it, vals, a, note) {
    var h = '<h3 class="sh-t">تأكيد الطلب</h3><div class="confirm"><div class="row"><span>الخدمة</span><b>' + esc(it.name) + '</b></div>' +
      vals.map(function (v) { return '<div class="row"><span>' + esc(v.label) + '</span><b dir="auto">' + esc(v.value) + '</b></div>'; }).join('') +
      '<div class="row"><span>المبلغ</span><b>' + (a ? '<span dir="ltr">' + num(a) + '</span> ' + esc((S.data && S.data.currency) || 'جنيه') : 'حسب قيمة الفاتورة') + '</b></div>' +
      (note ? '<div class="row"><span>ملاحظة</span><b>' + esc(note) + '</b></div>' : '') + '</div>' +
      '<button class="btn pri" id="cfGo">' + I('send', 18) + ' إرسال الطلب</button><button class="btn" id="cfBack">تعديل البيانات</button>';
    sheet(h, function () {
      $('cfBack').onclick = function () { openService(c.id, it.id); };
      $('cfGo').onclick = async function () {
        var b = $('cfGo'); b.disabled = true; b.textContent = 'جارٍ الإرسال…';
        try {
          await db.collection('msgs').add({ owner: S.client.owner, client: S.user.uid, customerKey: S.client.customerKey, customerName: (S.data && S.data.name) || S.client.name || '',
            from: 'client', kind: 'req', service: it.name, svcId: it.id, cat: c.name, fields: vals, amount: a, text: note, status: 'pending', at: Date.now(), seenByShop: false, seenByClient: true });
          closeSheet(); RQ.cat = null; RQ.q = '';
          toast('تم إرسال الطلب، وسيصلك إشعار عند تنفيذه');
          renderRequest(); window.scrollTo(0, 0);
        } catch (e) { b.disabled = false; b.textContent = 'إرسال الطلب'; toast('تعذّر الإرسال: ' + (e.code || e.message)); }
      };
    });
  }

  // ---------- الرسائل ----------
  function renderChat() {
    var el = $('chat');
    var h = '<div class="chat">';
    if (!S.msgs.length) h += '<div class="empty">' + I('chat', 32) + '<br>يمكنك مراسلة البائع من هنا</div>';
    S.msgs.forEach(function (m) {
      var me = m.from === 'client';
      var t = '<div class="t">' + esc(new Date(m.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + (me && m.seenByShop ? ' ✓✓' : '') + '</div>';
      if (m.kind === 'req') h += '<div class="bub ' + (me ? 'me' : 'them') + ' rq"><b>طلب: ' + esc(m.service || '') + '</b>' + (m.amount ? ' — <span dir="ltr">' + num(m.amount) + '</span>' : '') + (m.fields || []).map(function (x) { return '\n' + esc(x.label) + ': ' + esc(x.value); }).join('') + (m.text ? '\n' + esc(m.text) : '') + '\n<span class="st ' + m.status + '">' + (ST[m.status] || '') + '</span>' + (m.reply ? '\nرد البائع: ' + esc(m.reply) : '') + t + '</div>';
      else h += '<div class="bub ' + (me ? 'me' : 'them') + '">' + esc(m.text) + t + '</div>';
    });
    h += '</div><div class="composer"><textarea id="cIn" placeholder="اكتب رسالتك…"></textarea><button class="btn pri" id="cGo" aria-label="إرسال">' + I('send', 20) + '</button></div>';
    var keep = ($('cIn') || {}).value;
    el.innerHTML = h;
    if (keep) $('cIn').value = keep;
    $('cGo').onclick = async function () {
      var t = $('cIn').value.trim(); if (!t) return;
      $('cIn').value = '';
      try { await db.collection('msgs').add({ owner: S.client.owner, client: S.user.uid, customerKey: S.client.customerKey, from: 'client', kind: 'msg', customerName: (S.data && S.data.name) || '', text: t, at: Date.now(), seenByShop: false, seenByClient: true }); }
      catch (e) { $('cIn').value = t; toast('تعذّر الإرسال: ' + (e.code || e.message)); }
    };
    seen(S.msgs.filter(function (m) { return !m.seenByClient && (m.from === 'shop' || m.kind === 'req'); }));
    setTimeout(function () { window.scrollTo(0, document.body.scrollHeight); }, 30);
  }
  function seen(list) { list.forEach(function (m) { db.collection('msgs').doc(m.id).update({ seenByClient: true }).catch(function () { }); }); }
})();
