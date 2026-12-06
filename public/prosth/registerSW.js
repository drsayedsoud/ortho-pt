(function () {
  if (!('serviceWorker' in navigator)) return;

  var reloading = false;
  var hadController = !!navigator.serviceWorker.controller;

  function showBar(reg) {
    if (document.getElementById('prosth-update-bar')) return;
    var bar = document.createElement('div');
    bar.id = 'prosth-update-bar';
    bar.setAttribute('role', 'button');
    bar.textContent = 'فيه تحديث جديد، اضغط للتحديث';
    bar.style.cssText = [
      'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:99999',
      'background:#065f46', 'color:#fff', 'font:700 14px/1.4 system-ui,sans-serif',
      'text-align:center', 'padding:14px 16px', 'direction:rtl',
      'box-shadow:0 -4px 16px rgba(0,0,0,.25)', 'cursor:pointer'
    ].join(';');
    bar.addEventListener('click', function () {
      bar.textContent = 'بيتم التحديث…';
      var waiting = reg.waiting || reg.active;
      if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(function () { window.location.reload(); }, 1200);
    });
    document.body.appendChild(bar);
  }

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/prosth/sw.js', { scope: '/prosth/', updateViaCache: 'none' })
      .then(function (reg) {
        try { reg.update(); } catch (e) {}
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showBar(reg);
          });
        });
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') { try { reg.update(); } catch (e) {} }
        });
      })
      .catch(function () {});
  });
})();
