/* NOFAL STORE — تطبيق العملاء
   - الدخول: رقم الموبايل + الباسورد اللي المحل عمله
   - clients/{uid}      : ربط الحساب بالمحل + كود صفحة الحساب
   - shares/{token}     : الرصيد والمعاملات (المحل بيحدّثها)
   - shares/{token}/tx  : صورة المعاملة وصورة الإيصال
   - msgs               : الرسايل وطلبات الخدمة */
(function () {
  'use strict';
  var DOMAIN = 'client.nofalstore.app';
  firebase.initializeApp(window.NS.FIREBASE_CONFIG);
  var auth = firebase.auth(), db = firebase.firestore();
  try { db.enablePersistence().catch(function () { }); } catch (e) { }

  var $ = function (id) { return document.getElementById(id); };
  var S = { user: null, client: null, data: null, msgs: [], view: 'account', shown: 60, unsubs: [] };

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
    d.innerHTML = '<button>✕ إغلاق</button><img src="' + src + '" alt="">';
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
      if (S.user && S.view !== 'account') return go('account');
      App.exitApp();
    });
  } catch (e) { }

  // ---------- الدخول ----------
  $('lGo').onclick = async function () {
    var phone = normPhone($('lPhone').value), pass = $('lPass').value;
    $('lErr').textContent = '';
    if (!/^01\d{9}$/.test(phone)) return ($('lErr').textContent = 'اكتب رقم الموبايل صح (11 رقم)');
    if (!pass) return ($('lErr').textContent = 'اكتب الباسورد');
    var b = $('lGo'); b.disabled = true; b.textContent = '⏳ بيدخل…';
    try {
      var l = await db.collection('logins').doc(phone).get();
      if (!l.exists || !l.data().customerKey) throw { code: 'no-account' };
      await auth.signInWithEmailAndPassword(phone + '.' + l.data().v + '@' + DOMAIN, pass);
    } catch (e) {
      var c = e && (e.code || e.message) || '';
      $('lErr').textContent = c === 'no-account' ? 'الرقم ده ملوش حساب — كلم المحل'
        : /wrong-password|invalid-credential|invalid-login/.test(c) ? 'الباسورد غلط'
        : /too-many/.test(c) ? 'محاولات كتير — استنى شوية وجرّب تاني'
        : /network|unavailable/.test(c) ? 'مفيش نت' : 'تعذر الدخول: ' + c;
    } finally { b.disabled = false; b.textContent = 'دخول'; }
  };
  $('lPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('lGo').click(); });
  // آيفون من المتصفح: نقوله يضيف الصفحة للشاشة الرئيسية علشان تبقى زي التطبيق
  try {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !standalone && !localStorage.getItem('nofal_a2hs')) {
      setTimeout(function () { sheet('<h3 style="margin:4px 0 8px">📲 خلّيه زي التطبيق</h3><div style="line-height:2">1. دوس على زرار المشاركة <b>⬆️</b> تحت في سفاري<br>2. اختار <b>"إضافة إلى الشاشة الرئيسية"</b><br>3. دوس <b>إضافة</b> — وهتلاقي أيقونة NOFAL STORE على الشاشة</div><button class="btn pri" id="a2hsOk">تمام</button>', function () { $('a2hsOk').onclick = function () { localStorage.setItem('nofal_a2hs', '1'); closeSheet(); }; }); }, 1500);
    }
  } catch (e) { }

  $('menuBtn').onclick = function () {
    var ph = (S.data && S.data.shop && S.data.shop.phones || '').split(/[-–,،\s]+/).filter(function (x) { return /\d{6,}/.test(x); });
    sheet('<h3 style="margin:4px 0 6px">' + esc(S.client && S.client.name || '') + '</h3><div class="mut small" dir="ltr" style="text-align:right">' + esc(S.client && S.client.phone || '') + '</div><div class="menu">' +
      ph.map(function (p) { return '<button data-tel="' + esc(p) + '">📞 اتصل بالمحل <span dir="ltr">' + esc(p) + '</span></button>'; }).join('') +
      '<button id="mOut" style="color:var(--red)">🚪 تسجيل الخروج</button></div>', function (el) {
      el.querySelectorAll('[data-tel]').forEach(function (b) { b.onclick = function () { location.href = 'tel:' + b.dataset.tel; }; });
      el.querySelector('#mOut').onclick = async function () { closeSheet(); await stopPush(); auth.signOut(); };
    });
  };

  auth.onAuthStateChanged(function (u) {
    S.unsubs.forEach(function (f) { try { f(); } catch (e) { } }); S.unsubs = [];
    S.user = u; S.client = null; S.data = null; S.msgs = [];
    if (!u) { show('login'); $('tabs').classList.add('hidden'); $('menuBtn').classList.add('hidden'); $('who').textContent = ''; return; }
    $('tabs').classList.remove('hidden'); $('menuBtn').classList.remove('hidden');
    go('account');
    $('account').innerHTML = '<div class="spin"></div>';
    S.unsubs.push(db.collection('clients').doc(u.uid).onSnapshot(function (d) {
      if (!d.exists) { toast('الحساب ده اتقفل — كلم المحل'); auth.signOut(); return; }
      var c = d.data(), first = !S.client || S.client.token !== c.token;
      S.client = c; $('who').textContent = (S.data && S.data.name) || c.name || '';
      if (first) watchShare(c.token);
    }, function (e) { toast('مش قادرين نفتح الحساب: ' + (e.code || e.message)); }));
    initPush(u);
    S.unsubs.push(db.collection('msgs').where('client', '==', u.uid).onSnapshot(function (snap) {
      S.msgs = snap.docs.map(function (d) { var m = d.data(); m.id = d.id; return m; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      badge(); if (S.view === 'chat') renderChat(); if (S.view === 'request') renderRequest();
    }, function () { }));
  });

  // ---------- الإشعارات (لما المحل يخلّص طلبك / يبعتلك / معاملة جديدة) ----------
  var pushOn = false, pushToken = null;
  async function initPush(u) {
    var PN = window.NOFAL_PUSH && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins.PushNotifications;
    if (!PN || pushOn) return;
    pushOn = true;
    try {
      await PN.createChannel({ id: 'nofal', name: 'حسابك وطلباتك', importance: 5, visibility: 1, sound: 'default', vibration: true }).catch(function () { });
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
      if (!d.exists) { $('account').innerHTML = '<div class="card empty">الحساب مش متاح دلوقتي — كلم المحل.</div>'; return; }
      try { S.data = JSON.parse(d.data().data); } catch (e) { return; }
      if (S.data.shop && S.data.shop.name) $('shopName').textContent = S.data.shop.name;
      if (S.data.name) $('who').textContent = S.data.name;   // الاسم من صفحة الحساب (بتتحدث مع أي تعديل عند المحل)
      if (S.view === 'account') renderAccount();
      if (S.view === 'request') renderRequest();
    }, function (e) { if (!S.data) $('account').innerHTML = '<div class="card empty">مش قادرين نفتح الحساب.<br>اتأكد من النت.</div>'; });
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
  function renderAccount() {
    var d = S.data, el = $('account');
    if (!d) return;
    var bal = Number(d.balance) || 0, cur = d.currency || 'جنيه';
    var lbl = bal < 0 ? 'عليك' : bal > 0 ? 'ليك' : 'حسابك متصفّي ✓';
    var h = '<div class="card bal"><div>' + esc(d.name || '') + '</div><div class="amt">' + num(Math.abs(bal)) + ' <small style="font-size:16px">' + esc(cur) + '</small></div><br>' +
      '<span class="lbl">' + lbl + '</span><div class="upd">آخر تحديث: ' + esc(when(d.at || Date.now())) + '</div></div>';
    var tx = (d.txns || []).slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var run = bal - tx.reduce(function (s, t) { return s + (t.type === 'give' ? -1 : 1) * t.amount; }, 0);
    tx.forEach(function (t) { run += (t.type === 'give' ? -1 : 1) * t.amount; t._run = run; });
    tx.reverse();
    h += '<h2>المعاملات (' + tx.length + ')</h2><div class="card">';
    if (!tx.length) h += '<div class="empty">مفيش معاملات لسه</div>';
    tx.slice(0, S.shown).forEach(function (t, i) {
      var g = t.type === 'give';
      h += '<div class="tx" data-i="' + i + '"><div class="ic ' + t.type + '">' + (g ? '↑' : '↓') + '</div>' +
        '<div class="grow"><div class="note">' + esc((t.note || (g ? 'خدمة' : 'دفعة')).split('\n')[0]) + (t.x ? '<span class="clip">📎</span>' : '') + '</div>' + (t.d === 2 ? '' : '<div class="when">' + esc(when(t.at, t.d)) + '</div>') + '</div>' +
        '<div class="end"><div class="a ' + t.type + '">' + num(t.amount) + '</div><div class="run">' + (g ? 'عليك' : 'دفعت') + ' • الرصيد ' + num(Math.abs(t._run)) + '</div></div></div>';
    });
    if (tx.length > S.shown) h += '<button class="btn" id="more">عرض أقدم (' + (tx.length - S.shown) + ')</button>';
    h += '</div>';
    if (d.archivedCount) h += '<div class="foot">فيه ' + d.archivedCount + ' معاملة قديمة متقفلة مش ظاهرة هنا</div>';
    el.innerHTML = h;
    el.querySelectorAll('.tx').forEach(function (r) { r.onclick = function () { detail(tx[+r.dataset.i]); }; });
    var m = $('more'); if (m) m.onclick = function () { S.shown += 100; renderAccount(); };
  }

  function detail(t) {
    var g = t.type === 'give';
    sheet('<div class="dt-amt ' + 'a ' + t.type + '">' + num(t.amount) + ' ' + esc(S.data.currency || 'جنيه') + '</div>' +
      '<div style="text-align:center;font-weight:700" class="mut">' + (g ? 'عليك (خدمة من المحل)' : 'دفعت للمحل') + '</div>' +
      (t.d === 2 ? '' : '<div style="text-align:center" class="mut small">' + esc(when(t.at, t.d)) + '</div>') +
      '<div class="dt-note">' + esc(t.note || '') + '</div><div class="thumbs" id="thumbs">' + (t.x ? '<div class="spin"></div>' : '') + '</div>', function () {
      if (!t.x || !t.id) return;
      db.collection('shares').doc(S.client.token).collection('tx').doc(t.id).get().then(function (d) {
        var box = $('thumbs'); if (!box) return;
        var x = d.exists ? d.data() : {};
        box.innerHTML = '';
        [['receipt', '🧾 الإيصال'], ['photo', '📷 الصورة']].forEach(function (k) {
          if (!x[k[0]]) return;
          var w = document.createElement('div');
          w.innerHTML = '<img alt=""><div class="mut small">' + k[1] + '</div>';
          w.querySelector('img').src = x[k[0]];
          w.querySelector('img').onclick = function () { full(x[k[0]]); };
          box.appendChild(w);
        });
        if (!box.children.length) box.innerHTML = '<div class="mut small">الصورة لسه بتترفع من المحل — جرّب كمان شوية</div>';
      }).catch(function () { var box = $('thumbs'); if (box) box.innerHTML = '<div class="mut small">مش قادرين نجيب الصورة دلوقتي</div>'; });
    });
  }

  // ---------- طلب خدمة (زي مكنة الدفع) ----------
  var ST = { pending: '⏳ مستني المحل', done: '✅ اتعمل', rejected: '❌ اترفض' };
  var CATS = window.NOFAL_SERVICES || [];
  var RQ = { cat: null, q: '' };
  function reqCard(m) {
    var f = (m.fields || []).map(function (x) { return '<div class="mut small">' + esc(x.label) + ': <b dir="auto">' + esc(x.value) + '</b></div>'; }).join('');
    return '<div class="req"><b>' + esc(m.service || 'خدمة') + '</b>' + (m.amount ? ' — <span dir="ltr">' + num(m.amount) + '</span>' : '') + f +
      (m.text ? '<div class="mut small" style="white-space:pre-line">' + esc(m.text) + '</div>' : '') +
      '<div class="st ' + m.status + '">' + (ST[m.status] || m.status) + '</div>' + (m.reply ? '<div class="small">↩️ ' + esc(m.reply) + '</div>' : '') +
      '<div class="mut small">' + esc(when(m.at)) + '</div></div>';
  }
  function renderRequest() {
    var el = $('request');
    var h = '';
    var mine = S.msgs.filter(function (m) { return m.kind === 'req'; }).reverse();
    var pend = mine.filter(function (m) { return m.status === 'pending'; });
    if (pend.length) h += '<h2>⏳ طلبات مستنية (' + pend.length + ')</h2><div class="card">' + pend.map(reqCard).join('') + '</div>';
    h += '<input id="svcQ" class="svc-q" placeholder="🔎 دوّر على خدمة… (فودافون، كهرباء، فاتورة)" value="' + esc(RQ.q) + '">';
    var q = RQ.q.trim();
    if (q) {
      var hits = [];
      CATS.forEach(function (c) { c.items.forEach(function (it) { if ((it.name + ' ' + c.name).indexOf(q) >= 0) hits.push([c, it]); }); });
      h += '<div class="tiles">' + hits.map(function (x) { return tile(x[1].icon, x[1].name, 'data-svc="' + x[0].id + '|' + x[1].id + '"', x[0].color); }).join('') + '</div>';
      if (!hits.length) h += '<div class="empty">مفيش خدمة بالاسم ده — جرّب "خدمات تانية"</div>';
    } else if (RQ.cat) {
      var c = CATS.filter(function (x) { return x.id === RQ.cat; })[0];
      h += '<div class="crumb"><button id="svcBack">‹ كل الخدمات</button><b>' + c.icon + ' ' + esc(c.name) + '</b></div>';
      h += '<div class="tiles">' + c.items.map(function (it) { return tile(it.icon, it.name, 'data-svc="' + c.id + '|' + it.id + '"', c.color); }).join('') + '</div>';
    } else {
      h += '<h2>🧾 الخدمات</h2><div class="tiles">' + CATS.map(function (c) { return tile(c.icon, c.name, 'data-cat="' + c.id + '"', c.color); }).join('') + '</div>';
    }
    var old = mine.filter(function (m) { return m.status !== 'pending'; });
    if (old.length) h += '<h2>طلباتي السابقة (' + old.length + ')</h2><div class="card">' + old.slice(0, 30).map(reqCard).join('') + '</div>';
    el.innerHTML = h;
    var qi = $('svcQ');
    qi.oninput = function () { RQ.q = qi.value; var pos = qi.selectionStart; renderRequest(); var n = $('svcQ'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } };
    el.querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { RQ.cat = b.dataset.cat; renderRequest(); window.scrollTo(0, 0); }; });
    el.querySelectorAll('[data-svc]').forEach(function (b) { b.onclick = function () { var p = b.dataset.svc.split('|'); openService(p[0], p[1]); }; });
    var bk = $('svcBack'); if (bk) bk.onclick = function () { RQ.cat = null; renderRequest(); };
    seen(mine.filter(function (m) { return m.status !== 'pending' && !m.seenByClient; }));
  }
  function tile(icon, name, attr, color) {
    return '<button class="tile" ' + attr + '><span class="ti" style="background:' + (color || '#0f8b82') + '1f;color:' + (color || '#0f8b82') + '">' + icon + '</span><span class="tn">' + esc(name) + '</span></button>';
  }

  // فورم الخدمة
  function openService(cid, sid) {
    var c = CATS.filter(function (x) { return x.id === cid; })[0], it = c.items.filter(function (x) { return x.id === sid; })[0];
    var last = {}; try { last = JSON.parse(localStorage.getItem('nofal_last_' + sid)) || {}; } catch (e) { }
    var me = (S.client && S.client.phone) || '';
    var h = '<div class="svc-head"><span class="ti big" style="background:' + c.color + '1f;color:' + c.color + '">' + it.icon + '</span><div><b>' + esc(it.name) + '</b><div class="mut small">' + esc(c.name) + '</div></div></div>';
    it.fields.forEach(function (f, i) {
      var v = last[f.k] || (f.k === 'mobile' && f.type === 'tel' ? me : '');
      h += '<label>' + esc(f.label) + '</label>';
      if (f.type === 'choice') h += '<div class="chips" data-f="' + i + '">' + f.options.map(function (o) { return '<button type="button" class="chip' + (o === v ? ' on' : '') + '">' + esc(o) + '</button>'; }).join('') + '</div>';
      else h += '<input data-f="' + i + '" ' + (f.type === 'tel' ? 'type="tel" inputmode="numeric" dir="ltr"' : 'type="text"') + ' placeholder="' + esc(f.ph || '') + '" value="' + esc(v) + '">' +
        (f.k === 'mobile' && me ? '<button type="button" class="mini" data-me="' + i + '">📱 رقمي (' + esc(me) + ')</button>' : '');
    });
    h += '<label>المبلغ' + (it.amountOptional ? ' (لو مش عارفه سيبه فاضي)' : '') + '</label><input id="svA" type="text" inputmode="decimal" dir="ltr" placeholder="0">';
    if (it.amounts) h += '<div class="chips amt">' + it.amounts.map(function (a) { return '<button type="button" class="chip" data-a="' + a + '">' + a + '</button>'; }).join('') + '</div>';
    h += '<label>ملاحظة (اختياري)</label><textarea id="svN" rows="2"></textarea><div id="svErr" class="err"></div><button class="btn pri" id="svGo">متابعة ›</button>';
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
          if (!v && !bad) bad = 'اختار/اكتب ' + f.label;
          else if (v && f.re && !new RegExp(f.re).test(v) && !bad) bad = f.err || ('راجع ' + f.label);
          vals.push({ k: f.k, label: f.label, value: v });
        });
        var a = Number(latin($('svA').value).replace(/[^\d.]/g, '')) || 0;
        if (!a && !it.amountOptional && !bad) bad = 'اكتب المبلغ';
        if (bad) { $('svErr').textContent = bad; return; }
        var note = $('svN').value.trim();
        var m = {}; vals.forEach(function (v) { m[v.k] = v.value; }); try { localStorage.setItem('nofal_last_' + sid, JSON.stringify(m)); } catch (e) { }
        confirmReq(c, it, vals, a, note);
      };
    });
  }
  // تأكيد قبل الإرسال
  function confirmReq(c, it, vals, a, note) {
    var h = '<h3 style="margin:4px 0 10px">تأكيد الطلب</h3><div class="confirm"><div class="row"><span>الخدمة</span><b>' + it.icon + ' ' + esc(it.name) + '</b></div>' +
      vals.map(function (v) { return '<div class="row"><span>' + esc(v.label) + '</span><b dir="auto">' + esc(v.value) + '</b></div>'; }).join('') +
      '<div class="row"><span>المبلغ</span><b>' + (a ? '<span dir="ltr">' + num(a) + '</span> ' + esc((S.data && S.data.currency) || 'جنيه') : 'حسب الفاتورة') + '</b></div>' +
      (note ? '<div class="row"><span>ملاحظة</span><b>' + esc(note) + '</b></div>' : '') + '</div>' +
      '<button class="btn pri" id="cfGo">✅ ابعت الطلب</button><button class="btn" id="cfBack">‹ تعديل</button>';
    sheet(h, function () {
      $('cfBack').onclick = function () { openService(c.id, it.id); };
      $('cfGo').onclick = async function () {
        var b = $('cfGo'); b.disabled = true; b.textContent = '⏳ بيتبعت…';
        try {
          await db.collection('msgs').add({ owner: S.client.owner, client: S.user.uid, customerKey: S.client.customerKey, customerName: (S.data && S.data.name) || S.client.name || '',
            from: 'client', kind: 'req', service: it.name, svcId: it.id, cat: c.name, fields: vals, amount: a, text: note, status: 'pending', at: Date.now(), seenByShop: false, seenByClient: true });
          closeSheet(); RQ.cat = null; RQ.q = '';
          toast('✅ الطلب اتبعت — هيوصلك إشعار لما المحل يخلّصه');
          renderRequest(); window.scrollTo(0, 0);
        } catch (e) { b.disabled = false; b.textContent = '✅ ابعت الطلب'; toast('مااتبعتش: ' + (e.code || e.message)); }
      };
    });
  }

  // ---------- الرسايل ----------
  function renderChat() {
    var el = $('chat');
    var h = '<div class="chat">';
    if (!S.msgs.length) h += '<div class="empty">ابعت للمحل أي رسالة هنا 👋</div>';
    S.msgs.forEach(function (m) {
      var me = m.from === 'client';
      var t = '<div class="t">' + esc(new Date(m.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + (me && m.seenByShop ? ' ✓✓' : '') + '</div>';
      if (m.kind === 'req') h += '<div class="bub ' + (me ? 'me' : 'them') + ' rq"><b>🧾 ' + esc(m.service || 'طلب') + '</b>' + (m.amount ? ' — <span dir="ltr">' + num(m.amount) + '</span>' : '') + (m.fields || []).map(function (x) { return '\n' + esc(x.label) + ': ' + esc(x.value); }).join('') + (m.text ? '\n' + esc(m.text) : '') + '\n<span class="st ' + m.status + '">' + (ST[m.status] || '') + '</span>' + (m.reply ? '\n↩️ ' + esc(m.reply) : '') + t + '</div>';
      else h += '<div class="bub ' + (me ? 'me' : 'them') + '">' + esc(m.text) + t + '</div>';
    });
    h += '</div><div class="composer"><textarea id="cIn" placeholder="اكتب رسالة…"></textarea><button class="btn pri" id="cGo">ابعت</button></div>';
    var keep = ($('cIn') || {}).value;
    el.innerHTML = h;
    if (keep) $('cIn').value = keep;
    $('cGo').onclick = async function () {
      var t = $('cIn').value.trim(); if (!t) return;
      $('cIn').value = '';
      try { await db.collection('msgs').add({ owner: S.client.owner, client: S.user.uid, customerKey: S.client.customerKey, from: 'client', kind: 'msg', customerName: (S.data && S.data.name) || '', text: t, at: Date.now(), seenByShop: false, seenByClient: true }); }
      catch (e) { $('cIn').value = t; toast('مااتبعتش: ' + (e.code || e.message)); }
    };
    seen(S.msgs.filter(function (m) { return !m.seenByClient && (m.from === 'shop' || m.kind === 'req'); }));
    setTimeout(function () { window.scrollTo(0, document.body.scrollHeight); }, 30);
  }
  function seen(list) { list.forEach(function (m) { db.collection('msgs').doc(m.id).update({ seenByClient: true }).catch(function () { }); }); }
})();
