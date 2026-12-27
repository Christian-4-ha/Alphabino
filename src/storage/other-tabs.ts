const REPLACED = 'replaced';

let channel: BroadcastChannel | undefined;

/** Safari has it since version 15.4. */
const open = (): BroadcastChannel | undefined =>
  (typeof BroadcastChannel === 'function' ? new BroadcastChannel('alphabino') : undefined);

/** Calls `onReplaced` when another tab has replaced everything in the storage. */
export function listenToOtherTabs(onReplaced: () => void): void {
  channel ??= open();
  channel?.addEventListener('message', ({ data }) => { if (data === REPLACED) onReplaced(); });
}

/** Tells the other tabs that what they have in memory is out of date. */
export function tellOtherTabs(): void {
  try {
    // A channel does not hear itself, but another one in the same tab would.
    const sender = channel ?? open();
    sender?.postMessage(REPLACED);
    if (sender !== channel) sender?.close();
  } catch {
    // What was restored is safe all the same.
  }
}
