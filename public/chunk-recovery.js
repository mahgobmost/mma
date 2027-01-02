// إصلاح ChunkLoadError بعد نشر جديد — ملف خارجي بدل inline.
(function () {
  var KEY = 'chunk-reload-at';
  function recent() {
    try {
      var at = Number(sessionStorage.getItem(KEY) || 0);
      return Date.now() - at < 30000;
    } catch (e) { return true; }
  }
  function recover(message) {
    if (!message || message.indexOf('ChunkLoadError') === -1) return;
    if (recent()) return;
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    window.location.reload();
  }
  window.addEventListener('error', function (event) {
    var target = event && event.target;
    if (target && target.tagName === 'SCRIPT' && target.src) { recover('ChunkLoadError'); return; }
    recover(event && event.message);
  }, true);
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    recover((reason && (reason.name + ' ' + reason.message)) || String(reason || ''));
  });
})();
