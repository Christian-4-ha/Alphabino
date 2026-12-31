import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/latin-700.css';
import './styles.css';
import './parents.css';
import { createSpeaker } from './audio/speaker';
import './modes/letters';
import './modes/writing';
import { startFrame } from './screens/frame';
import { profilesScreen } from './screens/profiles';
import { createRotateNotice } from './screens/rotate';
import { listenToOtherTabs } from './storage/other-tabs';
import { keepUpToDate } from './updates';

const speaker = createSpeaker();

// Before the tapped button does anything, and on both events: iOS counts either
// as a tap but sends no click for taps beside a button.
for (const type of ['touchend', 'click']) {
  document.addEventListener(type, () => speaker.unlock(), { capture: true });
}
// Without a touch listener iOS never shows the pressed state of buttons.
document.addEventListener('touchstart', () => {}, { passive: true });

// A game that goes on here would write old progress into restored data.
listenToOtherTabs(() => location.reload());

// While developing, a stored version would hide every change.
if (import.meta.env.PROD) keepUpToDate();

document.body.append(createRotateNotice());
startFrame(document.querySelector<HTMLElement>('#app')!, speaker, profilesScreen);
