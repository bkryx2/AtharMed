(function () {
  if (window.__atharNativeInstalled) return;
  window.__atharNativeInstalled = true;

  // Ask the engine to keep IndexedDB/localStorage (the user's progress).
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}

  // --- Back-button handling -------------------------------------------------
  // Keep our own stack of in-app screens (hash routes). WebView/Electron
  // history does not reliably report same-document hash navigations, so
  // relying on canGoBack() could exit the app instead of stepping back.
  var stack = [location.hash || '#/home'];
  var suppressNext = false;

  window.addEventListener('hashchange', function () {
    var current = location.hash || '#/home';
    if (suppressNext) {
      suppressNext = false;
      return;
    }
    if (stack[stack.length - 1] !== current) {
      stack.push(current);
      if (stack.length > 100) stack.shift();
    }
  });

  // Returns true if the back press was handled inside the app:
  // first close an open dialog, otherwise go to the previous screen.
  // Adapted to the first-version app (v1.2.0 content, shipped as 1.4.0):
  // hash routes (#/home, #/s?id=..., #/report, ...), native <dialog>
  // modals via showModal(), in-page <details> sections (not modals, so
  // back does not close them).
  window.__atharHandleBack = function () {
    var dialogs = document.querySelectorAll('dialog[open]');
    if (dialogs.length) {
      try { dialogs[dialogs.length - 1].close(); } catch (e) {}
      return true;
    }
    // Inside a session (#/s), back acts like the app's own ✕ button
    // («حفظ وخروج» / «العودة إلى التقرير»), so leaving a strict
    // simulation still asks for confirmation inside the app.
    var hash = location.hash || '#/home';
    if (hash.indexOf('#/s') === 0 && (hash.length === 3 || hash[3] === '?')) {
      var exitBtn = document.querySelector(
        'button[aria-label="حفظ وخروج"], button[aria-label="العودة إلى التقرير"]');
      if (exitBtn) { exitBtn.click(); return true; }
    }
    if (stack.length > 1) {
      stack.pop();
      var target = stack[stack.length - 1];
      if ((location.hash || '#/home') !== target) {
        suppressNext = true;
        location.hash = target;
        // If no hashchange fires (target equals current), clear the flag.
        setTimeout(function () { suppressNext = false; }, 300);
      }
      return true;
    }
    if (hash !== '#/home') {
      suppressNext = true;
      location.hash = '#/home';
      setTimeout(function () { suppressNext = false; }, 300);
      stack = ['#/home'];
      return true;
    }
    return false;
  };

  // --- Downloads (Android only) ---------------------------------------------
  // Route blob:/data: downloads (backup export etc.) to the native bridge,
  // which saves them into the Downloads folder. On desktop there is no
  // bridge and the normal download flow is left untouched.
  var blobs = new Map();
  var origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    var url = origCreate(obj);
    try { blobs.set(url, obj); } catch (e) {}
    return url;
  };

  document.addEventListener('click', function (e) {
    if (!window.AtharAndroid || !window.AtharAndroid.saveFile) return;
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var name = a.getAttribute('download') || 'athar-med-file';
    if (href.indexOf('blob:') === 0 && blobs.has(href)) {
      e.preventDefault();
      e.stopPropagation();
      var blob = blobs.get(href);
      var reader = new FileReader();
      reader.onload = function () {
        var s = String(reader.result || '');
        var i = s.indexOf(',');
        window.AtharAndroid.saveFile(
          name, blob.type || 'application/octet-stream', i >= 0 ? s.slice(i + 1) : '');
      };
      reader.readAsDataURL(blob);
    } else if (href.indexOf('data:') === 0) {
      e.preventDefault();
      e.stopPropagation();
      var comma = href.indexOf(',');
      var meta = href.slice(5, comma);
      var mime = meta.split(';')[0] || 'application/octet-stream';
      var data = meta.indexOf('base64') >= 0
        ? href.slice(comma + 1)
        : btoa(unescape(encodeURIComponent(decodeURIComponent(href.slice(comma + 1)))));
      window.AtharAndroid.saveFile(name, mime, data);
    }
  }, true);
})();
