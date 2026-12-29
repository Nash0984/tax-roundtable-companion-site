(function () {
  try {
    var stored = localStorage.getItem("color-scheme");
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta && (stored === "light" || stored === "dark")) {
      meta.setAttribute("content", stored);
    }
  } catch (_err) {
    // Storage may be unavailable in restricted browsing contexts.
  }
})();
