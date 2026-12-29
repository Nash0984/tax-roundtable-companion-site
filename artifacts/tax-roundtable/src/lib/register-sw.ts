/** Registers the production service worker after window load. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener(
    "load",
    () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Ignore registration failures (for example in restricted browsing modes).
      });
    },
    { once: true },
  );
}
