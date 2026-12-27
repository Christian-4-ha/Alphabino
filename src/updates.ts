/**
 * Stores the whole app for offline use and looks for new versions. A new one is
 * fetched in the background and waits until the app has been closed completely,
 * so nothing changes in the middle of playing.
 */
export function keepUpToDate(): void {
  if (!('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;

  // First the app itself, then the copy for later.
  window.addEventListener('load', () => {
    serviceWorker.register('sw.js').catch((error: unknown) => console.error('Not usable offline', error));
  });

  // Installed apps stay in memory for days, and browsers only look when a page is loaded.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => {
      // Offline; the next time will do.
    });
  });
}
