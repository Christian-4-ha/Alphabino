/** True if the app was opened from the home screen rather than in a browser tab. */
export function isInstalled(): boolean {
  // The first is only known to Safari on iOS.
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
}
