import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECORDING_LIMIT_MS, RecordingError, startRecording } from './recorder';
import type { RecorderDeps } from './recorder';

class FakeRecorder {
  static supported: string[] = [];
  static last: FakeRecorder;
  static data: Blob = new Blob([new Uint8Array(500)]);
  static isStuck = false;
  static isTypeSupported = (type: string) => FakeRecorder.supported.includes(type);
  state = 'inactive';
  mimeType: string;
  onstart: (() => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  constructor(readonly stream: unknown, options: { mimeType?: string } = {}) {
    this.mimeType = options.mimeType ?? '';
    FakeRecorder.last = this;
  }
  start = vi.fn(() => {
    this.state = 'recording';
    queueMicrotask(() => this.onstart?.());
  });
  stop = vi.fn(() => {
    if (this.state === 'inactive') throw new DOMException('inactive', 'InvalidStateError');
    this.state = 'inactive';
    if (FakeRecorder.isStuck) return;
    queueMicrotask(() => {
      this.ondataavailable?.({ data: FakeRecorder.data });
      this.onstop?.();
    });
  });
}

const track = { stop: vi.fn(), onended: null as (() => void) | null };
const getUserMedia = vi.fn();
const deps = (over: Partial<RecorderDeps> = {}): RecorderDeps => ({
  mediaDevices: { getUserMedia } as unknown as MediaDevices,
  Recorder: FakeRecorder as unknown as typeof MediaRecorder,
  isSecure: true,
  ...over,
});
const start = (over: Partial<RecorderDeps> = {}, signal?: AbortSignal) => startRecording({ signal, deps: deps(over) });
const reasonOf = (promise: Promise<unknown>) => promise.then(
  () => 'none', (error: unknown) => (error instanceof RecordingError ? error.reason : error));

beforeEach(() => {
  vi.useFakeTimers();
  track.stop.mockClear();
  track.onended = null;
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] });
  FakeRecorder.supported = ['audio/webm;codecs=opus', 'audio/webm'];
  FakeRecorder.data = new Blob([new Uint8Array(500)]);
  FakeRecorder.isStuck = false;
});
afterEach(() => { vi.useRealTimers(); });

describe('a recording', () => {
  it('gives bytes and MIME type, and lets go of the microphone', async () => {
    const recording = await start();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(track.stop).not.toHaveBeenCalled();
    const { bytes, mime } = await recording.stop();
    expect(bytes).toBeInstanceOf(ArrayBuffer);
    expect(bytes.byteLength).toBe(500);
    expect(mime).toBe('audio/webm;codecs=opus');
    expect(track.stop).toHaveBeenCalled();
  });

  it('is an MP4 where the device can do that, as Safari does', async () => {
    FakeRecorder.supported.push('audio/mp4;codecs=mp4a.40.2', 'audio/mp4');
    const recording = await start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await recording.stop()).mime).toMatch(/^audio\/mp4/);
  });

  it('leaves the choice to a device that knows none of the types', async () => {
    FakeRecorder.supported = [];
    const recording = await start();
    FakeRecorder.last.mimeType = 'audio/x-own';
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await recording.stop()).mime).toBe('audio/x-own');
  });

  it('ends by itself after ten seconds', async () => {
    const recording = await start();
    await vi.advanceTimersByTimeAsync(RECORDING_LIMIT_MS - 1);
    expect(track.stop).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(track.stop).toHaveBeenCalled();
    expect((await recording.result).bytes.byteLength).toBe(500);
    expect(await recording.stop()).toBe(await recording.result);
  });

  it('can be stopped twice', async () => {
    const recording = await start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await recording.stop()).toBe(await recording.stop());
    expect(FakeRecorder.last.stop).toHaveBeenCalledTimes(1);
  });

  it('is kept as far as it got when the microphone goes away', async () => {
    const recording = await start();
    await vi.advanceTimersByTimeAsync(2_000);
    track.onended?.();
    expect((await recording.result).bytes.byteLength).toBe(500);
  });
});

describe('is refused', () => {
  it.each([
    ['too-short', 200, new Blob([new Uint8Array(500)])],
    ['empty', 1_000, new Blob([])],
  ])('as %s', async (reason, ms, data) => {
    FakeRecorder.data = data;
    const recording = await start();
    await vi.advanceTimersByTimeAsync(ms);
    expect(await reasonOf(recording.stop())).toBe(reason);
    expect(track.stop).toHaveBeenCalled();
  });

  it.each([
    ['NotAllowedError', 'denied'], ['SecurityError', 'denied'], ['NotFoundError', 'no-microphone'], ['NotReadableError', 'failed'],
  ])('after %s as %s', async (name, reason) => {
    getUserMedia.mockRejectedValue(new DOMException('no', name));
    expect(await reasonOf(start())).toBe(reason);
  });

  it('without a secure page or without the means', async () => {
    expect(await reasonOf(start({ mediaDevices: undefined, isSecure: false }))).toBe('insecure');
    expect(await reasonOf(start({ mediaDevices: undefined }))).toBe('unsupported');
    expect(await reasonOf(start({ Recorder: undefined }))).toBe('unsupported');
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('when the recorder breaks or never answers', async () => {
    const broken = await start();
    FakeRecorder.last.onerror?.();
    expect(await reasonOf(broken.result)).toBe('failed');
    expect(track.stop).toHaveBeenCalledTimes(1);

    FakeRecorder.isStuck = true;
    const stuck = await start();
    await vi.advanceTimersByTimeAsync(1_000);
    const reason = reasonOf(stuck.stop());
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await reason).toBe('failed');
    expect(track.stop).toHaveBeenCalledTimes(2);
  });

  it('when the recorder cannot even start, without keeping the microphone', async () => {
    class Unwilling extends FakeRecorder {
      override start = vi.fn(() => { throw new DOMException('no', 'NotSupportedError'); });
    }
    expect(await reasonOf(start({ Recorder: Unwilling as unknown as typeof MediaRecorder }))).toBe('failed');
    expect(track.stop).toHaveBeenCalled();
  });
});

describe('cancelling', () => {
  it('lets go of the microphone at once', async () => {
    const abort = new AbortController();
    const recording = await start({}, abort.signal);
    const reason = reasonOf(recording.result);
    abort.abort();
    expect(track.stop).toHaveBeenCalled();
    expect(await reason).toBe('cancelled');
  });

  it('while the device still asks for permission: the microphone never stays open', async () => {
    let allow!: (stream: unknown) => void;
    getUserMedia.mockReturnValue(new Promise((resolve) => { allow = resolve; }));
    const abort = new AbortController();
    const reason = reasonOf(start({}, abort.signal));
    abort.abort();
    expect(await reason).toBe('cancelled');
    allow({ getTracks: () => [track], getAudioTracks: () => [track] });
    await vi.advanceTimersByTimeAsync(0);
    expect(track.stop).toHaveBeenCalled();
  });
});
