/* 日計表（1日1画面）。Excel の1日分と同じ並び：
   左と真ん中＝担当者①②（カルテ№・新・再・施術項目・現金・カード 12行／販売商品 3行／来客人数・売上金額・累計）
   右＝支払先・支払明細・金額 10行と、当日の現金売上・カード売上・合計・出金 */
(function () {
  'use strict';
  var App = window.App, h = App.h;
  var cur = null;        // 開いている日のデータ（入力のたびに書き換える）
  var mtdPrev = null;    // 前日までの月の累計

  var CIRCLED = ['①', '②', '③'];

  function moneyVal(v) { var n = App.int(v); return String(v).trim() === '' ? '' : App.num(n); }
  function cell(path, value, cls, opts) {
    opts = opts || {};
    return '<input type="text" class="c ' + (cls || '') + '" data-p="' + path + '" data-inp="cell" data-chg="cell" value="' +
      h(opts.money ? moneyVal(value) : value) + '"' +
      (opts.money ? ' inputmode="numeric" data-money="1"' : '') +
      (opts.list ? ' list="' + opts.list + '"' : '') +
      (opts.label ? ' aria-label="' + h(opts.label) + '"' : '') + ' autocomplete="off">';
  }
  function mark(path, value, label) {
    return '<button type="button" class="mk' + (value ? ' on' : '') + '" data-act="mark" data-p="' + path + '" aria-label="' + label + '">' + h(value) + '</button>';
  }

  function staffBlock(rec, i) {
    var st = rec.staff[i], name = rec.staffNames[i] || App.s.masters.staff[i] || '';
    var p = 'staff.' + i + '.';
    var rows = st.rows.map(function (r, j) {
      var q = p + 'rows.' + j + '.';
      return '<tr><td>' + cell(q + 'k', r.k, 'ctr', { label: 'カルテ番号' }) + '</td>' +
        '<td class="m">' + mark(q + 'n', r.n, '新') + '</td><td class="m">' + mark(q + 'r', r.r, '再') + '</td>' +
        '<td>' + cell(q + 'item', r.item, '', { list: 'dl-items', label: '施術項目' }) + '</td>' +
        '<td>' + cell(q + 'cash', r.cash, 'r', { money: true, label: '現金' }) + '</td>' +
        '<td>' + cell(q + 'card', r.card, 'r', { money: true, label: 'カード' }) + '</td></tr>';
    }).join('');
    var goods = st.goods.map(function (g, j) {
      var q = p + 'goods.' + j + '.';
      return '<tr><td colspan="3">' + cell(q + 'name', g.name, '', { list: 'dl-goods', label: '販売商品名' }) + '</td>' +
        '<td class="split"><span>' + cell(q + 'qty', g.qty, 'r', { money: true, label: '個数' }) + '</span><span>' +
        cell(q + 'price', g.price, 'r', { money: true, label: '単価' }) + '</span></td>' +
        '<td>' + cell(q + 'cash', g.cash, 'r', { money: true, label: '現金' }) + '</td>' +
        '<td>' + cell(q + 'card', g.card, 'r', { money: true, label: 'カード' }) + '</td></tr>';
    }).join('');
    return '<section class="blk">' +
      '<div class="who"><span>' + CIRCLED[i] + '　担当者</span><b>' + h(name || '（設定で名前を入れてください）') + '</b></div>' +
      '<table class="grid staff"><colgroup><col class="w-k"><col class="w-m"><col class="w-m"><col><col class="w-y"><col class="w-y"></colgroup>' +
      '<thead><tr><th>ｶﾙﾃ№</th><th>新</th><th>再</th><th>施術項目</th><th>現金</th><th>ｶｰﾄﾞ</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<thead><tr><th colspan="3">販売商品名</th><th class="split"><span>個数</span><span>単価</span></th><th>現金</th><th>ｶｰﾄﾞ</th></tr></thead><tbody>' + goods + '</tbody>' +
      '<tfoot>' +
        '<tr><th>来客人数</th><td class="n" data-t="s' + i + '.shin"></td><td class="n" data-t="s' + i + '.sai"></td>' +
          '<th class="lbl">売上金額<b data-t="s' + i + '.amount"></b></th><td class="n" data-t="s' + i + '.cash"></td><td class="n" data-t="s' + i + '.card"></td></tr>' +
        '<tr class="cum"><th>累計人数</th><td class="n" data-t="s' + i + '.cshin"></td><td class="n" data-t="s' + i + '.csai"></td>' +
          '<th class="lbl">累計金額<b data-t="s' + i + '.camount"></b></th><td colspan="2"></td></tr>' +
      '</tfoot></table></section>';
  }

  function payBlock(rec) {
    var rows = rec.pays.map(function (pp, j) {
      var q = 'pays.' + j + '.';
      return '<tr><td>' + cell(q + 'to', pp.to, '', { list: 'dl-payees', label: '支払先' }) + '</td>' +
        '<td>' + cell(q + 'detail', pp.detail, '', { list: 'dl-details', label: '支払明細' }) + '</td>' +
        '<td>' + cell(q + 'amt', pp.amt, 'r', { money: true, label: '金額' }) + '</td>' +
        '<td class="acct" data-t="acct.' + j + '"></td></tr>';
    }).join('');
    return '<section class="blk pay">' +
      '<table class="grid"><colgroup><col class="w-to"><col class="w-de"><col class="w-y"><col class="w-ac"></colgroup>' +
      '<thead><tr><th>支払先</th><th>支払明細</th><th>金額</th><th>科目</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="tot">' +
        '<div><span>当日現金売上金額</span><b data-t="cash"></b></div>' +
        '<div><span>当日ｶｰﾄﾞ売上金額</span><b data-t="card"></b></div>' +
        '<div class="strong"><span>当日合計金額</span><b data-t="total"></b></div>' +
        '<div class="out"><span>当日出金金額</span><b data-t="out"></b></div>' +
      '</div></section>';
  }

  function datalists() {
    var m = App.s.masters;
    var dl = function (id, list) {
      return '<datalist id="' + id + '">' + list.filter(Boolean).map(function (v) { return '<option value="' + h(v) + '">'; }).join('') + '</datalist>';
    };
    return dl('dl-items', m.items) + dl('dl-goods', m.goods) + dl('dl-payees', m.payees) +
      dl('dl-details', m.details.map(function (d) { return d.name; }));
  }

  App.views.day = function (main) {
    // 前の日の保存待ちがあれば、先に保存する（次の日に書き込まないように）
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (cur) save(); }
    var date = App.date;
    cur = App.dayOf(date);
    var prev = App.addDays(date, -1);
    mtdPrev = prev.slice(0, 7) === date.slice(0, 7) ? App.monthToDate(prev) : null;
    var wd = App.weekday(date);
    var saved = App.hasDay(date);
    main.innerHTML =
      '<div class="day">' +
        '<div class="daybar">' +
          '<button data-act="day-move" data-n="-1" aria-label="前の日">◀</button>' +
          '<label class="datepick"><span class="d' + (wd === 0 ? ' sun' : wd === 6 ? ' sat' : '') + '">' +
            date.slice(0, 4) + '年 ' + App.dateLabel(date) + '</span>' +
            '<input type="date" value="' + date + '" data-chg="day-date" aria-label="日付を選ぶ"></label>' +
          '<button data-act="day-move" data-n="1" aria-label="次の日">▶</button>' +
          (date !== App.today() ? '<button data-act="day-today">今日</button>' : '') +
          '<span class="state">' + (saved ? '' : '未入力') + '</span>' +
          '<span class="title">日　計　表</span>' +
        '</div>' +
        '<form class="sheetgrid" data-date="' + date + '" onsubmit="return false" autocomplete="off">' +
          staffBlock(cur, 0) + staffBlock(cur, 1) + payBlock(cur) +
        '</form>' + datalists() +
      '</div>';
    paint();
  };

  /* 合計の欄だけを書き直す（入力中の欄はそのまま） */
  function paint() {
    var t = App.dayTotals(cur);
    var set = function (key, v) { var el = document.querySelector('[data-t="' + key + '"]'); if (el) el.textContent = v; };
    t.staff.forEach(function (s, i) {
      var c = mtdPrev ? mtdPrev[i] : { shin: 0, sai: 0, amount: 0 };
      set('s' + i + '.shin', s.shin); set('s' + i + '.sai', s.sai);
      set('s' + i + '.cash', App.num(s.cash)); set('s' + i + '.card', App.num(s.card));
      set('s' + i + '.amount', App.yen(s.amount));
      set('s' + i + '.cshin', c.shin + s.shin); set('s' + i + '.csai', c.sai + s.sai);
      set('s' + i + '.camount', App.yen(c.amount + s.amount));
    });
    set('cash', App.yen(t.cash)); set('card', App.yen(t.card)); set('total', App.yen(t.total)); set('out', App.yen(t.out));
    cur.pays.forEach(function (pp, j) {
      var el = document.querySelector('[data-t="acct.' + j + '"]');
      if (!el) return;
      var d = String(pp.detail).trim() ? App.findDetail(pp.detail) : null;
      var need = App.int(pp.amt) !== 0;
      el.textContent = d ? d.acct : (need ? '未設定' : '');
      el.classList.toggle('bad', !d && need);
    });
  }

  function setPath(path, value) {
    var parts = path.split('.'), obj = cur;
    while (parts.length > 1) obj = obj[parts.shift()];
    obj[parts[0]] = value;
  }
  function getPath(path) {
    var parts = path.split('.'), obj = cur;
    while (parts.length) obj = obj[parts.shift()];
    return obj;
  }
  /* 担当者と支払の欄がすべて空か（担当者の名前は数えない） */
  function isBlank(d) {
    function walk(v) {
      if (v === null || v === undefined || v === '' || v === 0) return true;
      if (Array.isArray(v)) return v.every(walk);
      if (typeof v === 'object') return Object.keys(v).every(function (k) { return walk(v[k]); });
      return String(v).trim() === '';
    }
    return walk(d.staff) && walk(d.pays);
  }
  function save() {
    dirty = false;
    var st0 = document.querySelector('.daybar .state');
    // 全部消して空になった日は、記録ごと消す（月の一覧に空の日が残らないように）
    if (isBlank(cur)) {
      if (App.hasDay(cur.id)) App.removeRecord('days', cur.id);
      if (st0) st0.textContent = '未入力';
      return;
    }
    if (!App.hasDay(cur.id)) cur.staffNames = App.s.masters.staff.slice(0, App.STAFF);
    App.putRecord('days', cur);
    var st = document.querySelector('.daybar .state');
    if (st) st.textContent = '';
  }

  /* 入力のたびに合計を直し、手が止まったら保存する（途中でアプリが閉じられても消えないように） */
  var saveTimer = null, dirty = false;
  App.inputs.cell = function (el) {
    dirty = true;
    setPath(el.dataset.p, el.dataset.money ? (el.value.trim() === '' ? '' : String(App.int(el.value))) : el.value);
    paint();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; save(); }, 800);
  };
  /* 欄を離れたときは必ず整えて保存する（全角入力のあとなど、change が来ない端末もあるため） */
  document.addEventListener('focusout', function (e) {
    var el = e.target;
    // 画面を描き直して消えた欄や、別の日の欄は扱わない（よその日に書き込まないように）
    if (App.view !== 'day' || !cur || !el.matches || !el.matches('input.c[data-p]') || !document.contains(el)) return;
    var form = el.closest('form[data-date]');
    if (form && form.dataset.date === cur.id) App.changes.cell(el);
  });
  App.changes.cell = function (el) {
    clearTimeout(saveTimer); saveTimer = null;
    var path = el.dataset.p;
    var nv = el.dataset.money ? (el.value.trim() === '' ? '' : String(App.int(el.value))) : el.value.trim();
    if (!dirty && String(getPath(path) == null ? '' : getPath(path)) === nv) {   // 触っただけ（書き換えていない）
      if (el.dataset.money) el.value = moneyVal(nv);
      return;
    }
    if (el.dataset.money) {
      var v = nv;
      setPath(path, v);
      el.value = moneyVal(v);
      // 販売商品：個数と単価を入れて、現金もカードも空なら、現金に 個数×単価 を入れる
      var m = /^(staff\.\d+\.goods\.\d+\.)(qty|price)$/.exec(path);
      if (m) {
        var g = getPath(m[1].slice(0, -1));
        if (App.int(g.qty) && App.int(g.price) && String(g.cash).trim() === '' && String(g.card).trim() === '') {
          g.cash = String(App.int(g.qty) * App.int(g.price));
          var c = document.querySelector('[data-p="' + m[1] + 'cash"]');
          if (c) c.value = moneyVal(g.cash);
        }
      }
    } else {
      setPath(path, el.value.trim());
    }
    save();
    paint();
  };
  /* 金額の欄に入ったら、カンマを外して全部選ぶ（打ち直しやすく） */
  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (el.matches && el.matches('input.c[data-money]')) {
      el.value = el.value.replace(/,/g, '');
      setTimeout(function () { try { el.select(); } catch (x) { /* 選べない端末もある */ } }, 0);
    }
  });

  App.actions.mark = function (el) {
    var marks = [''].concat(App.s.masters.marks.filter(Boolean));
    var now = getPath(el.dataset.p) || '';
    var i = marks.indexOf(now);
    var next = marks[(i + 1) % marks.length];
    setPath(el.dataset.p, next);
    el.textContent = next; el.classList.toggle('on', !!next);
    save(); paint();
  };

  App.actions['day-move'] = function (el) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    App.date = App.addDays(App.date, Number(el.dataset.n));
    App.render();
  };
  App.actions['day-today'] = function () { App.date = App.today(); App.render(); };
  App.changes['day-date'] = function (el) {
    if (!el.value) return;
    App.date = el.value;
    el.blur();
    App.render();
  };
  App.openDay = function (date) { App.date = date; App.go('day'); };
})();
