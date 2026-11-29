/* 設定（お店・一覧・会計王の科目・連携・バックアップ）。
   お店と一覧と会計王の設定は masters にまとめ、連携でお店のタブレットと経理のパソコンを同じ内容にする。 */
(function () {
  'use strict';
  var App = window.App, h = App.h;
  var tab = 'store';
  App.settingsTab = tab;

  /* よく使う科目のコード（このお店の会計王の書き出しデータより） */
  var KNOWN = {
    '雑費': 790, '消耗品費': 741, '衛生費': 784, '接待交際費': 734, '水道光熱費': 726, '通信費': 722,
    '地代家賃': 746, '仕入高': 610, '給料賃金': 701, '給料手当': 701, '支払手数料': 762, '福利厚生費': 718
  };
  function knownCode(acct) { return KNOWN[String(acct || '').normalize('NFKC').replace(/\s+/g, '')] || 0; }

  function tabs() {
    var list = [['store', 'お店'], ['lists', '一覧'], ['kaikeio', '科目コード'], ['cloud', '連携'], ['backup', 'バックアップ']]
      .filter(function (x) { return x[0] !== 'kaikeio' || App.isKeiri(); });
    return '<div class="seg tabs">' + list.map(function (x) {
      return '<button class="' + (tab === x[0] ? 'on' : '') + '" data-act="st-tab" data-t="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  App.views.settings = function (main) {
    if (tab === 'kaikeio' && !App.isKeiri()) tab = App.settingsTab = 'store';
    var body = tab === 'store' ? storeView() : tab === 'lists' ? listsView() : tab === 'kaikeio' ? kaikeioView() : tab === 'cloud' ? App.cloudView() : backupView();
    main.innerHTML = '<div class="page narrow">' + tabs() + body + '</div>';
  };
  App.actions['st-tab'] = function (el) { tab = App.settingsTab = el.dataset.t; App.render(); };

  function saveMasters() { App.saveKv('masters'); App.applyStoreName(); }

  /* masters の1項目を変える（data-chg="ms" data-k="kaikeio.cashCode" data-type="int"） */
  App.changes.ms = function (el) {
    var path = el.dataset.k.split('.'), obj = App.s.masters, type = el.dataset.type;
    while (path.length > 1) obj = obj[path.shift()];
    var v = el.type === 'checkbox' ? el.checked : el.value.trim();
    if (type === 'int') v = App.int(v);
    obj[path[0]] = v;
    saveMasters();
    if (el.dataset.redraw) App.render();
  };
  function field(label, key, opts) {
    opts = opts || {};
    var path = key.split('.'), v = App.s.masters;
    path.forEach(function (p) { v = v[p]; });
    return '<label>' + label + '<input type="text"' + (opts.int ? ' inputmode="numeric" data-type="int" class="num"' : '') +
      ' value="' + h(v) + '" data-chg="ms" data-k="' + key + '" autocomplete="off"></label>';
  }

  /* ---------- お店 ---------- */
  function storeView() {
    return '<section class="card"><h3>お店</h3>' +
        field('お店の名前（画面の左上に出ます）', 'storeName') +
      '</section>' +
      '<section class="card"><h3>担当者</h3>' +
        field('① 担当者', 'staff.0') + field('② 担当者', 'staff.1') +
        '<p class="note">名前を変えると、まだ入力していない日から新しい名前になります（入力済みの日はそのときの名前のまま）。</p>' +
      '</section>' +
      '<section class="card"><h3>新・再の印</h3>' +
        field('1つ目の印', 'marks.0') + field('2つ目の印', 'marks.1') +
        '<p class="note">日計表の「新」「再」の欄は、押すたびに 空 → 1つ目 → 2つ目 → 空 と変わります。印が入っている欄を来客人数として数えます。</p>' +
      '</section>';
  }

  /* ---------- 一覧 ---------- */
  var TAX = [['std', '課税10%'], ['reduced', '軽減8%'], ['none', '対象外']];
  function listBox(title, key, note) {
    return '<section class="card"><h3>' + title + '</h3>' +
      '<textarea rows="6" data-chg="lst" data-k="' + key + '" aria-label="' + title + '">' + h(App.s.masters[key].join('\n')) + '</textarea>' +
      '<p class="note">1行に1つずつ書きます。' + (note || '') + '</p></section>';
  }
  function listsView() {
    var keiri = App.isKeiri();
    var det = App.s.masters.details.map(function (d, i) {
      return '<tr><td><input type="text" value="' + h(d.name) + '" data-chg="det" data-i="' + i + '" data-f="name" aria-label="支払明細"></td>' +
        '<td><input type="text" value="' + h(d.acct) + '" data-chg="det" data-i="' + i + '" data-f="acct" aria-label="勘定科目"></td>' +
        (keiri ? '<td><input type="text" inputmode="numeric" class="num" value="' + h(d.code || '') + '" data-chg="det" data-i="' + i + '" data-f="code" aria-label="会計王コード"></td>' +
        '<td><select data-chg="det" data-i="' + i + '" data-f="tax" aria-label="消費税">' + TAX.map(function (t) {
          return '<option value="' + t[0] + '"' + (d.tax === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
        }).join('') + '</select></td>' : '') +
        '<td><button class="danger-text" data-act="det-del" data-i="' + i + '" aria-label="この行を消す">×</button></td></tr>';
    }).join('');
    return '<section class="card"><h3>支払明細と勘定科目</h3>' +
        '<p class="note">日計表の「支払明細」から勘定科目を決めます。同じ言葉がなければ、頭の文字が合うもの（例：「灯油175ℓ」→「灯油」）を使います。</p>' +
        '<table class="tbl edit"><thead><tr><th>支払明細</th><th>勘定科目</th>' + (keiri ? '<th>会計王コード</th><th>消費税</th>' : '') + '<th></th></tr></thead><tbody>' + det + '</tbody></table>' +
        '<button data-act="det-add">＋ 行を足す</button></section>' +
      listBox('施術項目', 'items', '日計表で打つと候補に出ます。') +
      listBox('販売商品名', 'goods') +
      listBox('支払先', 'payees') +
      '<section class="card"><h3>Excel の master から取り込む</h3>' +
        '<p class="note">Excel の日計表の master シートで、見出しの行（新・再・施術項目・販売商品名・支払先・支払明細・勘定科目' + (keiri ? '・会計王コード' : '') + '）から下をまとめて選んでコピーし、ここに貼り付けてください。貼った列の一覧だけを入れ替えます。</p>' +
        '<textarea id="paste-master" rows="5" placeholder="ここに貼り付け"></textarea>' +
        '<button class="primary" data-act="paste-master">取り込む</button></section>';
  }
  App.changes.lst = function (el) {
    var seen = {};
    App.s.masters[el.dataset.k] = el.value.split(/\r?\n/).map(function (s) { return s.trim(); })
      .filter(function (s) { if (!s || seen[s]) return false; seen[s] = 1; return true; });
    saveMasters();
  };
  App.changes.det = function (el) {
    var d = App.s.masters.details[Number(el.dataset.i)], f = el.dataset.f;
    if (!d) return;
    d[f] = f === 'code' ? App.int(el.value) : el.value.trim();
    if (f === 'acct' && !App.int(d.code) && knownCode(d.acct)) { d.code = knownCode(d.acct); App.render(); }
    saveMasters();
  };
  App.actions['det-add'] = function () {
    App.s.masters.details.push({ name: '', acct: '', code: 0, tax: 'std' });
    saveMasters(); App.render();
  };
  App.actions['det-del'] = function (el) {
    var d = App.s.masters.details[Number(el.dataset.i)];
    App.confirm('「' + (d.name || '空の行') + '」を一覧から消します。', '消す', function () {
      App.s.masters.details.splice(Number(el.dataset.i), 1);
      saveMasters(); App.render();
    }, true);
  };

  /* Excel からの貼り付け（タブ区切り）を読む */
  App.parseMasterPaste = function (text) {
    var lines = String(text).split(/\r?\n/).filter(function (l) { return l.trim() !== ''; }).map(function (l) { return l.split('\t'); });
    if (!lines.length) throw new Error('貼り付けた内容がありません');
    var head = lines[0].map(function (s) { return s.trim(); });
    var col = function (name) { return head.indexOf(name); };
    var ci = { items: col('施術項目'), goods: col('販売商品名'), payees: col('支払先'), detail: col('支払明細'), acct: col('勘定科目'), code: col('会計王コード') };
    if (ci.items < 0 && ci.goods < 0 && ci.payees < 0 && ci.detail < 0) throw new Error('1行目に見出し（施術項目・販売商品名・支払先・支払明細など）が見つかりません');
    var out = {};
    ['items', 'goods', 'payees'].forEach(function (k) {
      if (ci[k] < 0) return;
      var seen = {};
      out[k] = lines.slice(1).map(function (r) { return String(r[ci[k]] || '').trim(); })
        .filter(function (s) { if (!s || seen[s]) return false; seen[s] = 1; return true; });
    });
    if (ci.detail >= 0) {
      var seenD = {};
      out.details = [];
      lines.slice(1).forEach(function (r) {
        var name = String(r[ci.detail] || '').trim();
        if (!name || seenD[name]) return;
        seenD[name] = 1;
        var acct = ci.acct >= 0 ? String(r[ci.acct] || '').trim() : '';
        if (acct === '現金') return;   // Excel の「当日売上 → 現金」は売上の行なので、支払の一覧には入れない
        var code = ci.code >= 0 ? App.int(r[ci.code]) : 0;
        if (!code) code = knownCode(acct);
        if (acct === '給料手当') acct = '給料賃金';
        out.details.push({ name: name, acct: acct, code: code, tax: /給料|賃金/.test(acct) ? 'none' : 'std' });
      });
    }
    return out;
  };
  App.actions['paste-master'] = function () {
    var text = App.$('#paste-master').value;
    var got;
    try { got = App.parseMasterPaste(text); } catch (err) { App.toast(err.message, true); return; }
    var NAMES = { items: '施術項目', goods: '販売商品名', payees: '支払先', details: '支払明細と勘定科目' };
    var msg = Object.keys(got).map(function (k) { return NAMES[k] + ' ' + got[k].length + '件'; }).join('、');
    App.confirm('次の一覧を、貼り付けた内容に入れ替えます：' + msg, '入れ替える', function () {
      Object.keys(got).forEach(function (k) { App.s.masters[k] = got[k]; });
      saveMasters(); App.render(); App.toast('取り込みました');
    });
  };

  /* ---------- 会計王 ---------- */
  function kaikeioView() {
    var pair = function (title, code, name) {
      return '<div class="acct"><b>' + title + '</b>' + field('科目コード', 'kaikeio.' + code, { int: true }) + field('科目名', 'kaikeio.' + name) + '</div>';
    };
    return '<section class="card"><h3>売上の科目</h3>' +
        pair('現金', 'cashCode', 'cashName') + pair('売上', 'salesCode', 'salesName') + pair('カード売上の相手（売掛金）', 'arCode', 'arName') +
        '<p class="note">カード売上がある日は「売掛金 ／ 売上」で出します。売掛金のコードが 0 のあいだは、カード売上を出力しません。</p>' +
      '</section>' +
      '<section class="card"><h3>消費税</h3>' +
        field('売上の課税区分コード（課税売上＝11）', 'kaikeio.salesTaxCode', { int: true }) +
        field('売上の税率', 'kaikeio.taxRate') +
        field('支払の課税区分コード（課税仕入＝21）', 'kaikeio.buyTaxCode', { int: true }) +
        field('対象外の支払の課税区分コード（対象外＝0）', 'kaikeio.freeTaxCode', { int: true }) +
        '<p class="note">支払ごとの税率（10%・8%・対象外）は「一覧」の支払明細で決めます。</p>' +
      '</section>' +
      '<section class="card"><h3>摘要</h3>' +
        field('現金売上の摘要', 'kaikeio.cashSummary') + field('カード売上の摘要', 'kaikeio.cardSummary') +
        '<p class="note">支払は、取引摘要に支払先、補助摘要に支払明細が入ります。</p>' +
      '</section>';
  }

  /* ---------- バックアップ ---------- */
  function backupView() {
    return '<section class="card"><h3>バックアップ</h3>' +
        '<p class="note">連携していないと、データはこのタブレットの中だけにあります。故障や Chrome のデータ消去で失われるので、定期的にバックアップを保存してください。</p>' +
        '<p>入力した日 ' + App.s.days.length + '日分</p>' +
        '<button class="primary big" data-act="bk-export">バックアップを保存する</button>' +
      '</section>' +
      '<section class="card"><h3>バックアップから戻す</h3>' +
        '<p class="note">いまのデータを、選んだバックアップの内容に丸ごと入れ替えます。</p>' +
        '<label class="filebtn">バックアップのファイルを選ぶ<input type="file" accept=".json,application/json" data-chg="bk-import" hidden></label>' +
      '</section>';
  }
  App.actions['bk-export'] = function () {
    var data = { app: 'nikkei-hyo', version: 1, savedAt: App.today() + ' ' + App.nowTime(), masters: App.s.masters, days: App.s.days };
    var d = new Date();
    var name = '日計表_バックアップ_' + App.today().replace(/-/g, '') + '_' + App.pad2(d.getHours()) + App.pad2(d.getMinutes()) + '.json';
    App.saveFile(new TextEncoder().encode(JSON.stringify(data)), name, 'application/json');
  };
  App.changes['bk-import'] = function (el) {
    var file = el.files && el.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (data.app !== 'nikkei-hyo' || !Array.isArray(data.days)) throw new Error('日計表のバックアップではありません');
      App.confirm('いまのデータを消して、バックアップ（' + String(data.savedAt || '').slice(0, 10) + ' 保存・' + data.days.length + '日分）に入れ替えます。',
        '入れ替える', function () { restore(data); }, true);
    }).catch(function (err) { App.toast('読み込めませんでした：' + (err && err.message ? err.message : err), true); });
    el.value = '';
  };
  function restore(data) {
    var days = data.days.map(function (d) { var c = Object.assign({}, d); delete c._synced; return c; });
    Promise.all([
      Store.replaceAll('days', days),
      Store.put('kv', { id: 'masters', value: data.masters || App.DEFAULT_MASTERS })
    ]).then(function () { return App.load(); }).then(function () {
      // 連携しているときは、戻した内容を送る
      if (App.sync && App.sync.adapter) {
        App.s.days.forEach(function (r) { App.putRecord('days', r); });
        App.saveKv('masters');
      }
      App.applyStoreName(); App.render(); App.toast('バックアップから戻しました');
    }).catch(App.fail);
  }
})();
