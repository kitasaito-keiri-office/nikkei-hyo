/* 日計表アプリの土台：データの読み込み・保存、画面の切り替え、共通の部品。
   形は Excel の日計表（1日1枚・担当者ごとの施術と販売・支払先10行）に合わせている。担当者は2人。 */
(function () {
  'use strict';

  var App = window.App = {
    s: {},            // 読み込んだデータ全部
    views: {},        // 画面ごとの描画
    actions: {},      // data-act のボタン
    changes: {},      // data-chg（確定時）
    inputs: {},       // data-inp（入力のたび）
    view: 'day',
    date: null        // 日計表で開いている日
  };

  App.STAFF = 2;      // 担当者の人数
  App.ROWS = 12;      // 施術の行数（1人あたり）
  App.GOODS = 3;      // 販売商品の行数（1人あたり）
  App.PAYS = 10;      // 支払先の行数

  /* ---------- 小さな道具 ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  App.h = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };
  App.num = function (n) { return Math.round(Number(n) || 0).toLocaleString('ja-JP'); };
  App.yen = function (n) { return '¥' + App.num(n); };
  App.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  App.dateStr = function (d) { return d.getFullYear() + '-' + App.pad2(d.getMonth() + 1) + '-' + App.pad2(d.getDate()); };
  App.today = function () { return App.dateStr(new Date()); };
  App.nowTime = function () { var d = new Date(); return App.pad2(d.getHours()) + ':' + App.pad2(d.getMinutes()); };
  App.parseDate = function (s) { var p = s.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); };
  App.addDays = function (s, n) { var d = App.parseDate(s); d.setDate(d.getDate() + n); return App.dateStr(d); };
  App.WEEK = ['日', '月', '火', '水', '木', '金', '土'];
  App.weekday = function (s) { return App.parseDate(s).getDay(); };
  App.dateLabel = function (s) {
    var d = App.parseDate(s);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日(' + App.WEEK[d.getDay()] + ')';
  };
  App.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  /* 全角の数字・カンマ・円記号も読めるようにして整数に */
  App.int = function (v) {
    var t = String(v == null ? '' : v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[－−ー]/g, '-').replace(/[^\d\-]/g, '');
    var n = parseInt(t, 10);
    return isNaN(n) ? 0 : n;
  };
  App.$ = function (sel) { return document.querySelector(sel); };
  App.sum = function (list, pick) { return list.reduce(function (t, x) { return t + (pick(x) || 0); }, 0); };

  /* ---------- 初期値 ----------
     masters はお店と経理の担当で同じ内容にする（連携で合わせる）。
     会計王の科目コードは、このお店の会計王の書き出しデータで使われていたもの。 */
  var D = function (name, acct, code, tax) { return { name: name, acct: acct, code: code, tax: tax || 'std' }; };
  App.DEFAULT_MASTERS = {
    storeName: '',
    staff: ['', ''],
    marks: ['〇', '+'],   // 新・再の欄に入れる印（押すたびに 空 → 〇 → + → 空）
    items: ['カット', 'カラー', 'カラーカット', 'パーマ', 'パーマカット', 'シャンプー・ブロー', 'セット', '着付け', '顔そり', 'トリートメント'],
    goods: [],
    payees: [],
    // 支払明細 → 勘定科目（tax: std=課税10% / reduced=軽減8% / none=対象外）
    details: [
      D('本', '雑費', 790), D('雑貨', '消耗品費', 741), D('マット・モップ', '衛生費', 784), D('飲食代', '接待交際費', 734),
      D('ゴミ処理', '衛生費', 784), D('電気代', '水道光熱費', 726), D('電話代', '通信費', 722), D('駐車場', '地代家賃', 746),
      D('家賃', '地代家賃', 746), D('美材', '仕入高', 610), D('灯油', '水道光熱費', 726), D('携帯', '通信費', 722),
      D('給料', '給料賃金', 701, 'none'), D('手数料', '支払手数料', 762), D('交際', '接待交際費', 734), D('花', '消耗品費', 741),
      D('水道代', '水道光熱費', 726)
    ],
    kaikeio: {
      cashCode: 100, cashName: '現      金',
      salesCode: 502, salesName: '売　　　上', salesTaxCode: 11, taxRate: '10%',
      arCode: 0, arName: '売  掛  金',
      buyTaxCode: 21, freeTaxCode: 0,
      cashSummary: '現金売上', cardSummary: 'カード売上',
      startSlipNo: 1, format: 'csv'
    }
  };
  var DEFAULT_SETTINGS = { lastView: 'day' };   // この端末だけの設定

  function merge(base, over) {
    var out = {};
    Object.keys(base).forEach(function (k) {
      var b = base[k], o = over ? over[k] : undefined;
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, o);
      else out[k] = (o === undefined || o === null) ? b : o;
    });
    return out;
  }
  App.mergeMasters = function (m) {
    var out = merge(App.DEFAULT_MASTERS, m || {});
    while (out.staff.length < App.STAFF) out.staff.push('');
    return out;
  };

  /* ---------- 1日分のデータ ---------- */
  function blankRows(n, make) { var a = []; for (var i = 0; i < n; i++) a.push(make()); return a; }
  App.emptyDay = function (date) {
    var staff = [];
    for (var i = 0; i < App.STAFF; i++) {
      staff.push({
        rows: blankRows(App.ROWS, function () { return { k: '', n: '', r: '', item: '', cash: '', card: '' }; }),
        goods: blankRows(App.GOODS, function () { return { name: '', qty: '', price: '', cash: '', card: '' }; })
      });
    }
    return {
      id: date, date: date,
      staffNames: App.s.masters.staff.slice(0, App.STAFF),
      staff: staff,
      pays: blankRows(App.PAYS, function () { return { to: '', detail: '', amt: '' }; })
    };
  };
  /* 保存されていない日は空の1日を返す（書き込むまで保存しない） */
  App.dayOf = function (date) {
    var rec = App.s.days.find(function (x) { return x.id === date; });
    if (!rec) return App.emptyDay(date);
    // 古い形や欠けた行を補う
    var empty = App.emptyDay(date);
    for (var i = 0; i < App.STAFF; i++) {
      if (!rec.staff[i]) rec.staff[i] = empty.staff[i];
      while (rec.staff[i].rows.length < App.ROWS) rec.staff[i].rows.push(empty.staff[i].rows[0]);
      while (rec.staff[i].goods.length < App.GOODS) rec.staff[i].goods.push(empty.staff[i].goods[0]);
    }
    while (rec.pays.length < App.PAYS) rec.pays.push({ to: '', detail: '', amt: '' });
    if (!rec.staffNames) rec.staffNames = empty.staffNames;
    return rec;
  };
  App.hasDay = function (date) { return App.s.days.some(function (x) { return x.id === date; }); };

  /* 1日の合計（Excel の 来客人数・売上金額・当日現金/カード/合計/出金 と同じ数え方） */
  App.dayTotals = function (rec) {
    var t = { staff: [], cash: 0, card: 0, total: 0, out: 0, guests: 0 };
    rec.staff.forEach(function (st) {
      var s = {
        shin: st.rows.filter(function (r) { return String(r.n).trim() !== ''; }).length,
        sai: st.rows.filter(function (r) { return String(r.r).trim() !== ''; }).length,
        cash: App.sum(st.rows, function (r) { return App.int(r.cash); }) + App.sum(st.goods, function (g) { return App.int(g.cash); }),
        card: App.sum(st.rows, function (r) { return App.int(r.card); }) + App.sum(st.goods, function (g) { return App.int(g.card); })
      };
      s.amount = s.cash + s.card;
      t.staff.push(s);
      t.cash += s.cash; t.card += s.card; t.guests += s.shin + s.sai;
    });
    t.total = t.cash + t.card;
    t.out = App.sum(rec.pays, function (p) { return App.int(p.amt); });
    return t;
  };

  /* 月初めからその日までの累計（担当者ごとの 新・再・金額） */
  App.monthToDate = function (date) {
    var first = date.slice(0, 8) + '01', out = [];
    for (var i = 0; i < App.STAFF; i++) out.push({ shin: 0, sai: 0, amount: 0 });
    App.s.days.forEach(function (rec) {
      if (rec.id < first || rec.id > date) return;
      App.dayTotals(App.dayOf(rec.id)).staff.forEach(function (s, i) {
        out[i].shin += s.shin; out[i].sai += s.sai; out[i].amount += s.amount;
      });
    });
    return out;
  };

  /* 支払明細 → 勘定科目（完全一致、なければ一番長い前方一致。Excel の修正版マクロと同じ） */
  function narrow(s) {
    return String(s == null ? '' : s).normalize('NFKC').replace(/\s+/g, '');
  }
  App.findDetail = function (text) {
    var t = narrow(text);
    if (!t) return null;
    var best = null;
    App.s.masters.details.forEach(function (d) {
      var k = narrow(d.name);
      if (!k) return;
      if (k === t) { if (!best || !best.exact) best = { d: d, exact: true, len: k.length }; return; }
      if (t.indexOf(k) === 0 && (!best || (!best.exact && k.length > best.len))) best = { d: d, exact: false, len: k.length };
    });
    return best ? best.d : null;
  };

  /* ---------- 読み込みと保存 ---------- */
  App.load = function () {
    return Store.open().then(function () {
      return Promise.all(Store.STORES.map(function (name) { return Store.all(name); }));
    }).then(function (res) {
      var s = App.s, kv = {};
      s.days = res[0] || [];
      (res[1] || []).forEach(function (r) { kv[r.id] = r.value; });
      s.settings = merge(DEFAULT_SETTINGS, kv.settings);
      s.masters = App.mergeMasters(kv.masters);
      s.syncMeta = kv.syncMeta || {};
      if (!kv.masters) return App.saveKv('masters');
    });
  };

  App.fail = function (err) {
    console.error(err);
    App.toast('保存に失敗しました：' + (err && err.message ? err.message : err), true);
  };
  App.saveKv = function (key) { return Store.put('kv', { id: key, value: App.s[key] }).catch(App.fail); };
  App.putRecord = function (store, rec) {
    var list = App.s[store], i = list.findIndex(function (r) { return r.id === rec.id; });
    if (i >= 0) list[i] = rec; else list.push(rec);
    return Store.put(store, rec).catch(App.fail);
  };
  App.removeRecord = function (store, id) {
    App.s[store] = App.s[store].filter(function (r) { return r.id !== id; });
    return Store.remove(store, id).catch(App.fail);
  };

  /* ---------- 画面の切り替え ---------- */
  /* 経理の担当（お店用ログイン以外でログインした人）だけに、会計王の出力と科目コードを見せる。
     ログインしていないとき・お店用ログインのときは隠す（お店には見せない）。 */
  App.isKeiri = function () {
    var u = App.cloud && App.cloud.user;
    return !!(u && u.email && u.email.toLowerCase() !== String(window.SHOP_LOGIN || '').toLowerCase());
  };
  App.applyRole = function () {
    var k = App.isKeiri();
    document.querySelectorAll('[data-keiri]').forEach(function (el) { el.hidden = !k; });
    if (!k && App.view === 'kaikeio') App.view = 'day';
    if (!k && App.settingsTab === 'kaikeio') App.settingsTab = 'store';
    document.querySelectorAll('#nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === App.view); });
  };
  App.go = function (view) {
    if (view === 'kaikeio' && !App.isKeiri()) view = 'day';
    App.view = view;
    document.querySelectorAll('#nav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.view === view);
    });
    App.render();
    App.$('#main').scrollTop = 0;
  };
  App.render = function () {
    var v = App.views[App.view];
    if (v) v(App.$('#main'));
  };
  App.actions.go = function (el) { App.go(el.dataset.view); };

  /* 入力中は画面を描き直さない（打っている字が消えないように）。手が離れたら描き直す */
  App.typing = function () {
    var a = document.activeElement;
    return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && App.$('#main').contains(a));
  };
  App.renderSoon = function () {
    if (App.typing() || !App.$('#modal').hidden) { App.pendingRender = true; return; }
    App.render();
  };
  document.addEventListener('focusout', function () {
    setTimeout(function () {
      if (App.pendingRender && !App.typing() && App.$('#modal').hidden) { App.pendingRender = false; App.render(); }
    }, 50);
  });

  /* ---------- 入力窓（モーダル） ---------- */
  App.modal = function (html, opts) {
    var m = App.$('#modal');
    m.innerHTML = '<div class="sheet' + (opts && opts.wide ? ' wide' : '') + '" role="dialog">' + html + '</div>';
    m.hidden = false;
  };
  App.closeModal = function () {
    var m = App.$('#modal');
    m.hidden = true; m.innerHTML = '';
    if (App.pendingRender && !App.typing()) { App.pendingRender = false; App.render(); }
  };
  App.actions['modal-close'] = function () { App.closeModal(); };

  App.confirm = function (message, okLabel, onOk, danger) {
    App._onConfirm = onOk;
    App.modal(
      '<h2>確認</h2><p class="confirm-msg">' + App.h(message) + '</p>' +
      '<div class="sheet-btns"><button data-act="modal-close">やめる</button>' +
      '<button class="' + (danger ? 'danger' : 'primary') + '" data-act="confirm-ok">' + App.h(okLabel) + '</button></div>');
  };
  App.actions['confirm-ok'] = function () {
    var fn = App._onConfirm; App._onConfirm = null;
    App.closeModal();
    if (fn) fn();
  };

  var toastTimer = null;
  App.toast = function (msg, bad) {
    var t = App.$('#toast');
    t.textContent = msg; t.hidden = false;
    t.classList.toggle('bad', !!bad);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, bad ? 6000 : 2400);
  };

  /* ---------- ファイルを渡す（ダウンロード） ---------- */
  App.saveFile = function (bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return Promise.resolve();
  };

  /* ---------- 画面の操作をまとめて受ける ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (el) {
      var fn = App.actions[el.dataset.act];
      if (fn) { e.preventDefault(); fn(el, e); }
      return;
    }
    var m = App.$('#modal');
    if (e.target === m) App.closeModal();
  });
  document.addEventListener('change', function (e) {
    var el = e.target.closest('[data-chg]');
    if (el && App.changes[el.dataset.chg]) App.changes[el.dataset.chg](el, e);
  });
  document.addEventListener('input', function (e) {
    var el = e.target.closest('[data-inp]');
    if (el && App.inputs[el.dataset.inp]) App.inputs[el.dataset.inp](el, e);
  });

  function tick() {
    App.$('#clock').textContent = App.dateLabel(App.today()) + ' ' + App.nowTime();
  }

  App.start = function () {
    App.load().then(function () {
      App.date = App.today();
      tick(); setInterval(tick, 20000);
      App.applyStoreName();
      App.go('day');
      if (App.cloud) App.cloud.start();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      if ('serviceWorker' in navigator && secure) navigator.serviceWorker.register('sw.js').catch(function () {});
    }).catch(function (err) {
      console.error(err);
      App.$('#main').innerHTML = '<p class="loading">データを開けませんでした。シークレットモードでは使えません。<br>' +
        App.h(err && err.message ? err.message : err) + '</p>';
    });
  };
  App.applyStoreName = function () {
    var n = App.s.masters.storeName;
    App.$('#store').textContent = n || '日計表';
    document.title = (n ? n + ' ' : '') + '日計表';
  };
})();
