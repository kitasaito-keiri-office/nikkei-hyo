/* Firebase（Google のデータの置き場所）につなぐ部分と、ログイン・連携の画面。
   ログインはメールアドレスとパスワード（ホーム画面のアプリの中でも確実に使えるため）。
   置き場所の形：shops/{お店}/days/{日付}、shops/{お店}/meta/masters
   見られるのは、shops/{お店} の members に入っている人（お店と経理の担当）だけ（Firestore のルール）。 */
(function () {
  'use strict';
  var App = window.App, h = App.h;
  var V = '13.4.0';
  var BASE = 'https://www.gstatic.com/firebasejs/' + V + '/firebase-';
  var C = App.cloud = { configured: !!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey), ready: false, user: null, loadError: '' };
  var fb = null;   // 読み込んだ Firebase の部品

  function load() {
    return Promise.all([import(BASE + 'app.js'), import(BASE + 'auth.js'), import(BASE + 'firestore.js')]).then(function (m) {
      var appMod = m[0], auth = m[1], fs = m[2];
      var app = appMod.initializeApp(window.FIREBASE_CONFIG);
      fb = {
        auth: auth.getAuth(app), authMod: auth, fs: fs,
        db: fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentSingleTabManager() }) })
      };
      C.ready = true;
      auth.onAuthStateChanged(fb.auth, function (user) {
        C.user = user ? { uid: user.uid, email: user.email } : null;
        if (user) App.sync.start(adapterFor(window.SHOP_ID || 'shop'));
        else App.sync.stop();
        App.applyRole();
        App.renderSoon();
      });
    });
  }

  function adapterFor(shop) {
    var fs = fb.fs, db = fb.db;
    var col = function (name) { return fs.collection(db, 'shops', shop, name); };
    var one = function (name, id) { return fs.doc(db, 'shops', shop, name, id); };
    return {
      subscribeList: function (name, cb, onErr) {
        return fs.onSnapshot(col(name), { includeMetadataChanges: true }, function (snap) {
          cb({
            fromCache: snap.metadata.fromCache,
            ids: new Set(snap.docs.map(function (d) { return d.id; })),
            changes: snap.docChanges().map(function (c) {
              return { type: c.type, id: c.doc.id, data: c.doc.data(), pending: c.doc.metadata.hasPendingWrites };
            })
          });
        }, onErr);
      },
      subscribeDoc: function (name, cb, onErr) {
        return fs.onSnapshot(one('meta', name), { includeMetadataChanges: true }, function (snap) {
          cb(snap.exists() ? snap.data() : null, { fromCache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites });
        }, onErr);
      },
      put: function (name, id, data) { return fs.setDoc(one(name, id), data); },
      remove: function (name, id) { return fs.deleteDoc(one(name, id)); },
      putDoc: function (name, data) { return fs.setDoc(one('meta', name), data); }
    };
  }

  function rerender() {
    if (App.view === 'settings' && App.settingsTab === 'cloud') App.renderSoon();
  }

  C.start = function () {
    if (!C.configured) return;
    load().catch(function (err) {
      // 電波が無くて部品を読めないときも、日計表はそのまま使える
      C.loadError = String(err && err.message || err);
      App.sync.state = 'error'; App.sync.error = '連携の部品を読み込めませんでした（電波を確かめてください）';
      rerender();
    });
  };

  /* ---------- 連携の画面（設定の中） ---------- */
  var MESSAGES = {
    'auth/invalid-credential': 'メールアドレスかパスワードが違います',
    'auth/wrong-password': 'メールアドレスかパスワードが違います',
    'auth/user-not-found': 'メールアドレスかパスワードが違います',
    'auth/invalid-email': 'メールアドレスの形が正しくありません',
    'auth/too-many-requests': '何度も失敗したので、しばらく待ってからもう一度試してください',
    'auth/network-request-failed': 'インターネットにつながっていません'
  };
  App.cloudView = function () {
    var S = App.sync;
    if (!C.configured) {
      return '<section class="card"><h3>タブレットとパソコンの連携</h3>' +
        '<p>まだ設定されていません。</p>' +
        '<p class="note">Firebase（Google のデータの置き場所）の登録が済むと、ここからログインできるようになります。</p></section>';
    }
    if (!C.ready) {
      return '<section class="card"><h3>タブレットとパソコンの連携</h3><p>' +
        (C.loadError ? '連携の部品を読み込めませんでした。電波を確かめて、アプリを開き直してください。' : '準備しています…') + '</p></section>';
    }
    if (!C.user) {
      return '<section class="card"><h3>タブレットとパソコンの連携</h3>' +
        '<p class="note">お店のタブレットと経理のパソコンでログインすると、同じ内容になります。お店では電波が無くても入力でき、家の Wi-Fi につながったときに自動で送ります。</p>' +
        '<label>メールアドレス<input type="email" id="cl-email" autocomplete="username" inputmode="email"></label>' +
        '<label>パスワード<input type="password" id="cl-pass" autocomplete="current-password"></label>' +
        '<button class="primary big" data-act="cloud-login">ログイン</button></section>';
    }
    var state = S.state === 'online' ? (S.pending ? '送っています（' + S.pending + '件）' : '同じ内容になっています')
      : S.state === 'connecting' ? 'つないでいます…（電波が無いときは、Wi-Fi につながったら自動で送ります）'
      : S.state === 'error' ? 'うまく合わせられません：' + h(S.error) : '止まっています';
    return '<section class="card"><h3>タブレットとパソコンの連携</h3>' +
      '<div class="kv"><span>ログイン中</span><b>' + h(C.user.email) + '</b></div>' +
      '<div class="kv"><span>状態</span><b class="' + (S.state === 'error' ? 'bad-text' : '') + '">' + state + '</b></div>' +
      '<p class="note">合わせるのは、日計表と、' + (App.isKeiri() ? 'お店・一覧・科目コード' : 'お店・一覧') + 'の設定です。</p>' +
      '<button data-act="cloud-logout">ログアウト</button></section>';
  };

  App.actions['cloud-login'] = function (el) {
    var email = (App.$('#cl-email').value || '').trim(), pass = App.$('#cl-pass').value || '';
    if (!email || !pass) { App.toast('メールアドレスとパスワードを入れてください', true); return; }
    el.disabled = true;
    fb.authMod.signInWithEmailAndPassword(fb.auth, email, pass).then(function () {
      App.toast('ログインしました');
    }).catch(function (err) {
      el.disabled = false;
      App.toast(MESSAGES[err && err.code] || ('ログインできませんでした：' + (err && err.message || err)), true);
    });
  };
  App.actions['cloud-logout'] = function () {
    App.confirm('ログアウトすると、この端末の日計表は送られなくなります（入力した内容はこの端末に残ります）。', 'ログアウト', function () {
      fb.authMod.signOut(fb.auth);
    });
  };
})();
