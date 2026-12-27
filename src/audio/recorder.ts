import { toAudioType } from '../storage/media-type';

export const RECORDING_LIMIT_MS = 10_000;
/** Anything shorter is a slip of the finger. */
const SHORTEST_MS = 300;
/** Some browsers do not say that they have started. */
const START_LIMIT_MS = 1_000;
const STOP_LIMIT_MS = 3_000;
/** AAC first: Safari records it, and every device plays it. */
const MIME_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];

export type RecordingProblem =
  | 'insecure' | 'unsupported' | 'denied' | 'no-microphone' | 'failed' | 'too-short' | 'empty' | 'cancelled';

export class RecordingError extends Error {
  constructor(readonly reason: RecordingProblem) {
    super(`Recording: ${reason}`);
  }
}

export interface Recording {
  bytes: ArrayBuffer;
  mime: string;
}

export interface RunningRecording {
  /** Ends the recording; the same as `result`. */
  stop(): Promise<Recording>;
  /** Settles however the recording ends, at the latest by itself after the time limit. Rejects with a `RecordingError`. */
  result: Promise<Recording>;
}

export interface RecorderDeps {
  mediaDevices: MediaDevices | undefined;
  Recorder: typeof MediaRecorder | undefined;
  isSecure: boolean;
}

const browserDeps = (): RecorderDeps => ({
  mediaDevices: navigator.mediaDevices,
  Recorder: globalThis.MediaRecorder,
  isSecure: globalThis.isSecureContext,
});

const problems: Record<string, RecordingProblem> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'no-microphone',
  OverconstrainedError: 'no-microphone',
};

const letGo = (stream: MediaStream): void => stream.getTracks().forEach((track) => track.stop());

/** The microphone, unless `signal` ends the waiting for the permission; if that comes later, the microphone is closed at once. */
function openMicrophone(devices: MediaDevices, signal: AbortSignal | undefined): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new RecordingError('cancelled'));
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });
    devices.getUserMedia({ audio: true }).then((stream) => {
      if (signal?.aborted) letGo(stream);
      else resolve(stream);
    }, (error: unknown) => {
      reject(new RecordingError(problems[(error as DOMException | undefined)?.name ?? ''] ?? 'failed'));
    }).finally(() => signal?.removeEventListener('abort', onAbort));
  });
}

/**
 * Asks for the microphone and resolves when the recording runs. The microphone
 * is closed however it ends. `signal` cancels at any time, also while the
 * device still asks for permission. Rejects with a `RecordingError`.
 */
export async function startRecording(
  { signal, deps = browserDeps() }: { signal?: AbortSignal; deps?: RecorderDeps } = {},
): Promise<RunningRecording> {
  const { mediaDevices, Recorder, isSecure } = deps;
  if (!isSecure) throw new RecordingError('insecure');
  if (!mediaDevices?.getUserMedia || !Recorder) throw new RecordingError('unsupported');

  const stream = await openMicrophone(mediaDevices, signal);
  try {
    return await run(stream, Recorder, signal);
  } catch (error) {
    letGo(stream);
    throw error instanceof RecordingError ? error : new RecordingError('failed');
  }
}

async function run(stream: MediaStream, Recorder: typeof MediaRecorder, signal: AbortSignal | undefined): Promise<RunningRecording> {
  const mimeType = MIME_TYPES.find((type) => Recorder.isTypeSupported(type));
  const recorder = new Recorder(stream, mimeType ? { mimeType } : {});
  const parts: Blob[] = [];
  /** Undefined as long as nothing is being recorded. */
  let startedAt: number | undefined;
  let stoppedAt: number | undefined;
  let isStopping = false;
  const timers: ReturnType<typeof setTimeout>[] = [];

  let settle!: { resolve(recording: Recording): void; reject(error: RecordingError): void };
  const result = new Promise<Recording>((resolve, reject) => { settle = { resolve, reject }; });
  // Whoever only calls stop() hears of it there.
  result.catch(() => {});

  let isOver = false;
  function end(finish: () => void): void {
    if (isOver) return;
    isOver = true;
    timers.forEach(clearTimeout);
    signal?.removeEventListener('abort', cancel);
    letGo(stream);
    finish();
  }
  const fail = (reason: RecordingProblem) => end(() => settle.reject(new RecordingError(reason)));

  function cancel(): void {
    fail('cancelled');
    if (recorder.state !== 'inactive') recorder.stop();
  }

  function stop(): Promise<Recording> {
    if (isStopping || isOver) return result;
    isStopping = true;
    stoppedAt = performance.now();
    timers.push(setTimeout(() => fail('failed'), STOP_LIMIT_MS));
    // It has stopped by itself and is about to deliver.
    if (recorder.state === 'inactive') return result;
    try {
      recorder.stop();
    } catch {
      fail('failed');
    }
    return result;
  }

  recorder.ondataavailable = ({ data }) => { parts.push(data); };
  recorder.onerror = () => fail('failed');
  // Also without stop(): the recorder may end by itself.
  recorder.onstop = () => {
    const duration = startedAt === undefined ? 0 : (stoppedAt ?? performance.now()) - startedAt;
    if (duration < SHORTEST_MS) return fail('too-short');
    const blob = new Blob(parts);
    if (blob.size === 0) return fail('empty');
    const mime = toAudioType(recorder.mimeType || mimeType || '');
    end(() => { blob.arrayBuffer().then((bytes) => settle.resolve({ bytes, mime }), () => settle.reject(new RecordingError('failed'))); });
  };
  // The device takes the microphone away, for example for a call.
  stream.getAudioTracks().forEach((track) => { track.onended = () => void stop(); });
  signal?.addEventListener('abort', cancel);

  const started = new Promise<void>((resolve) => {
    const begin = () => {
      startedAt ??= performance.now();
      resolve();
    };
    timers.push(setTimeout(begin, START_LIMIT_MS));
    recorder.onstart = begin;
    // No portions: Safari then delivers one complete file at the end.
    recorder.start();
  });
  // The recording may fail or be cancelled before it has begun.
  await Promise.race([result, started]);
  if (isOver) await result;
  else timers.push(setTimeout(() => void stop(), RECORDING_LIMIT_MS));
  return { stop, result };
}
