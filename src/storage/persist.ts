/**
 * Asks the browser not to clear the storage when space runs short. Browsers
 * decide by themselves, and some of these features are missing in old ones, so
 * nobody hears of the result.
 */
export async function keepStorage(): Promise<void> {
  try {
    if (!await navigator.storage.persisted()) await navigator.storage.persist();
  } catch {
    // Everything works without it, too.
  }
}
