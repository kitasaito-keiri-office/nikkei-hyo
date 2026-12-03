/* 月の一覧（日ごとの合計）と、会計王の取込ファイルの出力。 */
(function () {
  'use strict';
  var App = window.App, h = App.h, num = App.num, yen = App.yen;
  var month = null;      // 'YYYY-MM'
  var ex = null;         // 出力の期間 {from, to}

  function daysIn(ym) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    return new Date(y, m, 0).getDate();
  }
  function shiftMonth(ym, n) {
    var d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1);
    return d.getFullYear() + '-' + App.pad2(d.getMonth() + 1);
  }
  function unsetPays(rec) {
    return rec.pays.filter(function (p) {
      if (!App.int(p.amt)) return false;
      var d = App.findDetail(p.detail);
      return !d || !App.int(d.code);
    }).length;
  }

  /* ---------- 月の一覧 ---------- */
  App.views.month = function (main) {
    if (!month) month = (App.date || App.today()).slice(0, 7);
    var n = daysIn(month), rows = '', sum = { shin: 0, sai: 0, cash: 0, card: 0, total: 0, out: 0, unset: 0 };
    for (var d = 1; d <= n; d++) {
      var date = month + '-' + App.pad2(d), wd = App.weekday(date);
      var has = App.hasDay(date);
      var t = has ? App.dayTotals(App.dayOf(date)) : null;
      var shin = t ? App.sum(t.staff, function (s) { return s.shin; }) : 0;
      var sai = t ? App.sum(t.staff, function (s) { return s.sai; }) : 0;
      var un = has ? unsetPays(App.dayOf(date)) : 0;
      if (t) { sum.shin += shin; sum.sai += sai; sum.cash += t.cash; sum.card += t.card; sum.total += t.total; sum.out += t.out; sum.unset += un; }
      rows += '<tr data-act="open-day" data-d="' + date + '" class="' + (has ? '' : 'none') + '">' +
        '<td class="' + (wd === 0 ? 'sun' : wd === 6 ? 'sat' : '') + '">' + App.dateLabel(date) + '</td>' +
        '<td class="r">' + (t ? shin : '') + '</td><td class="r">' + (t ? sai : '') + '</td>' +
        '<td class="r">' + (t ? num(t.cash) : '') + '</td><td class="r">' + (t ? num(t.card) : '') + '</td>' +
        '<td class="r strong">' + (t ? num(t.total) : '') + '</td><td class="r">' + (t ? num(t.out) : '') + '</td>' +
        '<td class="r' + (un ? ' bad' : '') + '">' + (un ? un + '件' : '') + '</td></tr>';
    }
    main.innerHTML = '<div class="page">' +
      '<div class="monthbar"><button data-act="mon-move" data-n="-1" aria-label="前の月">◀</button>' +
        '<b>' + month.slice(0, 4) + '年' + Number(month.slice(5, 7)) + '月</b>' +
        '<button data-act="mon-move" data-n="1" aria-label="次の月">▶</button></div>' +
      '<table class="tbl month"><thead><tr><th>日付</th><th class="r">新</th><th class="r">再</th><th class="r">現金売上</th><th class="r">カード売上</th><th class="r">合計</th><th class="r">出金</th><th class="r">科目未設定</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td>月の合計</td><td class="r">' + sum.shin + '</td><td class="r">' + sum.sai + '</td><td class="r">' + num(sum.cash) + '</td><td class="r">' + num(sum.card) + '</td>' +
        '<td class="r">' + num(sum.total) + '</td><td class="r">' + num(sum.out) + '</td><td class="r' + (sum.unset ? ' bad' : '') + '">' + (sum.unset ? sum.unset + '件' : '') + '</td></tr></tfoot></table>' +
      '<p class="note">日付を押すと、その日の日計表を開きます。「科目未設定」は、支払明細から勘定科目が決まらない支払です（設定 → 一覧 で足せます）。</p>' +
      '</div>';
  };
  App.actions['mon-move'] = function (el) { month = shiftMonth(month, Number(el.dataset.n)); App.render(); };
  App.actions['open-day'] = function (el) { App.openDay(el.dataset.d); };

  /* ---------- 会計王 ---------- */
  function initExport() {
    var today = App.today(), first = today.slice(0, 8) + '01';
    // 月初めの数日は前の月を出すことが多いので、前月を初期値にする
    if (Number(today.slice(8)) <= 10) {
      var lastPrev = App.addDays(first, -1);
      ex = { from: lastPrev.slice(0, 8) + '01', to: lastPrev };
    } else ex = { from: first, to: today };
  }

  /* 期間内の仕訳を組み立てる */
  App.kaikeioPlan = function (from, to) {
    var k = App.s.masters.kaikeio, entries = [], problems = [], sum = { cash: 0, card: 0, out: 0, skipped: 0 };
    var cash = { code: k.cashCode, name: k.cashName, taxCode: 0, taxRate: '0%' };
    var ar = { code: k.arCode, name: k.arName, taxCode: 0, taxRate: '0%' };
    var sales = { code: k.salesCode, name: k.salesName, taxCode: k.salesTaxCode, taxRate: k.taxRate || '10%' };
    var store = App.s.masters.storeName || '';
    App.s.days.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (raw) {
      if (raw.id < from || raw.id > to) return;
      var rec = App.dayOf(raw.id), t = App.dayTotals(rec), label = App.dateLabel(rec.id);
      if (t.cash < 0) problems.push(label + '：現金売上がマイナスです（出力しません）');
      else if (t.cash > 0) { entries.push({ date: rec.id, amount: t.cash, debit: cash, credit: sales, summary: k.cashSummary || '現金売上', sub: store }); sum.cash += t.cash; }
      if (t.card < 0) problems.push(label + '：カード売上がマイナスです（出力しません）');
      else if (t.card > 0) {
        if (!App.int(k.arCode)) problems.push(label + '：カード売上 ' + yen(t.card) + ' は、売掛金の科目コードが未設定のため出力しません（設定 → 科目コード）');
        else { entries.push({ date: rec.id, amount: t.card, debit: ar, credit: sales, summary: k.cardSummary || 'カード売上', sub: store }); sum.card += t.card; }
      }
      rec.pays.forEach(function (p) {
        var amt = App.int(p.amt);
        if (!amt) return;
        var who = (p.to || '（支払先なし）') + '／' + (p.detail || '（明細なし）') + ' ' + yen(amt);
        if (amt < 0) { problems.push(label + '：' + who + ' はマイナスのため出力しません'); sum.skipped += 1; return; }
        var d = App.findDetail(p.detail);
        if (!d || !App.int(d.code)) { problems.push(label + '：' + who + ' は勘定科目が決まりません'); sum.skipped += 1; return; }
        var free = d.tax === 'none';
        // 軽減は会計王の受入の表記「8%軽」で書く（「8%」と書くと旧税率の8%で登録される）
        entries.push({
          date: rec.id, amount: amt,
          debit: { code: d.code, name: d.acct, taxCode: free ? k.freeTaxCode : k.buyTaxCode, taxRate: free ? '0%' : d.tax === 'reduced' ? '8%軽' : '10%' },
          credit: cash, summary: p.to, sub: p.detail
        });
        sum.out += amt;
      });
    });
    return { entries: entries, problems: problems, sum: sum };
  };

  App.views.kaikeio = function (main) {
    if (!ex) initExport();
    var k = App.s.masters.kaikeio, p = App.kaikeioPlan(ex.from, ex.to);
    main.innerHTML = '<div class="page narrow">' +
      '<section class="card"><h3>1. 期間</h3>' +
        '<div class="row"><input type="date" value="' + ex.from + '" data-chg="ex-f" data-f="from" aria-label="開始日"><span>〜</span>' +
        '<input type="date" value="' + ex.to + '" data-chg="ex-f" data-f="to" aria-label="終了日"></div></section>' +
      '<section class="card"><h3>2. 中身を確かめる</h3>' +
        '<div class="kv"><span>現金売上（現金 ／ 売上）</span><b>' + yen(p.sum.cash) + '</b></div>' +
        '<div class="kv"><span>カード売上（売掛金 ／ 売上）</span><b>' + yen(p.sum.card) + '</b></div>' +
        '<div class="kv"><span>支払（各科目 ／ 現金）</span><b>' + yen(p.sum.out) + '</b></div>' +
        '<div class="kv strong"><span>仕訳の数</span><b>' + p.entries.length + '伝票</b></div>' +
        (p.problems.length
          ? '<div class="warn-line"><b>出力しないもの ' + p.problems.length + '件</b>（会計王で手入力するか、設定 → 一覧 で科目を足してから出し直してください）<br>' +
            p.problems.slice(0, 30).map(h).join('<br>') + (p.problems.length > 30 ? '<br>ほか ' + (p.problems.length - 30) + '件' : '') + '</div>'
          : '<p class="ok-line">すべての売上と支払に科目が決まっています。</p>') +
      '</section>' +
      '<section class="card"><h3>3. 出力</h3>' +
        '<div class="row">' +
          '<label class="inline">開始伝票番号<input type="text" inputmode="numeric" value="' + h(k.startSlipNo) + '" data-chg="ex-k" data-f="startSlipNo" class="num"></label>' +
          '<div class="seg"><button class="' + (k.format !== 'xlsx' ? 'on' : '') + '" data-act="ex-fmt" data-v="csv">CSV</button>' +
          '<button class="' + (k.format === 'xlsx' ? 'on' : '') + '" data-act="ex-fmt" data-v="xlsx">Excel（.xlsx）</button></div>' +
        '</div>' +
        '<button class="primary big" data-act="ex-go"' + (p.entries.length ? '' : ' disabled') + '>会計王の取込ファイルを出力（' + p.entries.length + '伝票）</button>' +
        '<p class="note">形式は会計王の仕訳データ受入（SFD SIWAKE）です。科目コードは「設定 → 科目コード」「設定 → 一覧」で変えられます。</p>' +
      '</section></div>';
  };
  App.changes['ex-f'] = function (el) {
    if (!el.value) return;
    ex[el.dataset.f] = el.value;
    if (ex.from > ex.to) { if (el.dataset.f === 'from') ex.to = ex.from; else ex.from = ex.to; }
    App.render();
  };
  App.changes['ex-k'] = function (el) {
    App.s.masters.kaikeio[el.dataset.f] = Math.max(1, App.int(el.value));
    App.saveKv('masters'); App.render();
  };
  App.actions['ex-fmt'] = function (el) { App.s.masters.kaikeio.format = el.dataset.v; App.saveKv('masters'); App.render(); };
  App.actions['ex-go'] = function () {
    var k = App.s.masters.kaikeio, p = App.kaikeioPlan(ex.from, ex.to);
    try {
      var rows = Kaikeio.buildRows(p.entries, k.startSlipNo);
      if (!rows.length) { App.toast('出力する仕訳がありません', true); return; }
      var xlsx = k.format === 'xlsx';
      var bytes = xlsx ? Kaikeio.xlsxBytes(rows) : Kaikeio.csvBytes(rows);
      var name = '会計王取込_' + ex.from.replace(/-/g, '') + '-' + ex.to.replace(/-/g, '') + (xlsx ? '.xlsx' : '.csv');
      App.saveFile(bytes, name, xlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv');
      App.toast(rows.length + '伝票を出力しました（伝票番号 ' + rows[0][0] + '〜' + rows[rows.length - 1][0] + '）');
    } catch (err) {
      App.toast(err && err.message ? err.message : String(err), true);
    }
  };
})();
