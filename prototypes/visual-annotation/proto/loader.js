/* 由預覽伺服器注入到首頁。?tour=a|b|c 才會載入導覽；?force=1 忽略「已看過」旗標且結束時不寫入旗標（展示頁用）。 */
(function () {
  var q = new URLSearchParams(location.search), v = q.get('tour');
  if (!/^[abc]$/.test(v || '')) return;
  window.__lrTourParams = { v: v, force: q.get('force') === '1', stage: q.get('stage'), replay: q.get('replay') === '1' };   // stage=2／3：直接從第 2／3 頁開始（展示頁用）；stage=hint：不啟動導覽，改開設定顯示 AI 搜尋提示
  var base = '/__proto/';
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + 'tour.css'; document.head.appendChild(l);
  function load(i, list) {
    if (i >= list.length) { LRTour.injectRestart(v); LRTour.autoStart(v); return; }
    var s = document.createElement('script'); s.src = base + list[i]; s.onload = function () { load(i + 1, list); }; document.head.appendChild(s);
  }
  load(0, ['rename-shim.js', 'tour-core.js', 'variant-' + v + '.js', 'variant-a2.js', 'settings-hint.js']);
})();
