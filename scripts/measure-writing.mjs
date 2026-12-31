/*
 * How well the app reads children's writing, measured with letters that are
 * distorted at random: every letter against every other one.
 *
 *   node scripts/measure-writing.mjs [first seed] [seeds] [rounds]
 *
 * Seeds below 9200 were used while the check was built and adjusted. For
 * numbers that mean something take others, as the default does.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = async () => (await runnerImport(`${root}/src/writing/measure.testkit.ts`, { root, configFile: false, logLevel: 'error' })).module;
/** Leaves room for whatever else the machine is doing. */
const AT_ONCE = 2;

if (isMainThread) {
  const [first = 9201, seeds = 4, rounds = 5] = process.argv.slice(2).map(Number);
  const waiting = Array.from({ length: seeds }, (_, i) => first + i);
  const parts = [];
  const work = async () => {
    for (let seed = waiting.shift(); seed !== undefined; seed = waiting.shift()) {
      parts.push(await new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { seed, rounds } });
        worker.once('message', resolve);
        worker.once('error', reject);
      }));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const { add, timing } = await load();
  for (const [name, { of, hits, which }] of Object.entries(add(parts))) {
    console.log(`${name}: ${((100 * hits) / of).toFixed(2)} % (${hits} of ${of})`);
    const most = Object.entries(which).sort((a, b) => b[1] - a[1]);
    if (most.length > 0) console.log(`    ${most.slice(0, 40).map(([key, times]) => `${key} ${times}`).join(', ')}${most.length > 40 ? ', …' : ''}`);
  }
  console.log('milliseconds for one check:', timing(5));
} else {
  const { measure } = await load();
  parentPort.postMessage(measure(workerData.seed, workerData.rounds));
  parentPort.close();
}
