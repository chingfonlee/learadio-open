/* 原型專用：把使用者看得到的「AI 匯入」顯示成「AI 搜尋」，預覽改名後的樣子（正式版是直接改 web/ 的文字）。 */
(function () {
  function walk() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, list = [];
    while ((n = w.nextNode())) if (n.nodeValue.indexOf('AI 匯入') >= 0) list.push(n);
    list.forEach(function (t) { t.nodeValue = t.nodeValue.replace(/AI 匯入/g, 'AI 搜尋'); });
    document.querySelectorAll('[aria-label*="AI 匯入"],[title*="AI 匯入"]').forEach(function (e) {
      ['aria-label', 'title'].forEach(function (a) { var v = e.getAttribute(a); if (v) e.setAttribute(a, v.replace(/AI 匯入/g, 'AI 搜尋')); });
    });
  }
  window.__lrRename = walk;
  if (document.readyState !== 'loading') walk(); else document.addEventListener('DOMContentLoaded', walk);
  new MutationObserver(function () { clearTimeout(window.__lrRt); window.__lrRt = setTimeout(walk, 30); }).observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
})();
