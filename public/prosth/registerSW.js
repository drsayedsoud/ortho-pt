if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/prosth/sw.js', { scope: '/prosth/' }).catch(function () {});
  });
}
