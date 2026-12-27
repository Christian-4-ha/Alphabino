/** True if the app was opened from the home screen rather than in a browser tab. */
export function isInstalled(): boolean {
  // The first is only known to Safari on iOS.
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
}

/** True in a browser tab on an iPad or iPhone, where the app can still go onto the home screen. */
export function isIosTab(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const isIos = /iPad|iPhone/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return isIos && !isInstalled();
}
