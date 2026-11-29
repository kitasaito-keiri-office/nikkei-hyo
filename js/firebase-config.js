/* Firebase の設定（サロンレジと同じ置き場所を使い、お店ごとに SHOP_ID で分ける）。
   この中身は秘密の鍵ではなく、データは Firestore のルールとログインで守る。
   空（null）のあいだは、連携せずにタブレットの中だけで動く。 */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCjoM0kaoFJwUP6RVReiF2MgX01TYH22Vw',
  authDomain: 'salon-regi.firebaseapp.com',
  projectId: 'salon-regi',
  storageBucket: 'salon-regi.firebasestorage.app',
  messagingSenderId: '330574745879',
  appId: '1:330574745879:web:ffc8c527d9011edba3e752'
};
/* お店ごとの置き場所の名前（店名が外から分からない名前にしている） */
window.SHOP_ID = 'nikkei1';
/* お店用のログイン（このログインでは会計王の出力と科目コードを隠す） */
window.SHOP_LOGIN = 'nikkei1@shop.invalid';
