/** Resolves when `work` is done or has failed, at the latest after `limitMs`. Never rejects. */
export async function patiently(work: Promise<unknown>, limitMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise((resolve) => { timer = setTimeout(resolve, limitMs); });
  await Promise.race([work.catch(() => {}), limit]);
  clearTimeout(timer!);
}
