import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Picture } from '../content';
import { createSpeaker } from './speaker';
import type { SpeakerDeps } from './speaker';

const wal: Picture = { id: 'de:wal', letter: 'W', word: 'Wal', src: 'pictures/wal.svg' };
const anna = { name: 'Anna', lang: 'de-DE', default: false, localService: true } as SpeechSynthesisVoice;
const daniel = { name: 'Daniel', lang: 'en-GB', default: true, localService: true } as SpeechSynthesisVoice;

class FakeUtterance {
  lang = '';
  volume = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

class FakeSynth {
  voices: SpeechSynthesisVoice[] = [anna, daniel];
  spoken: FakeUtterance[] = [];
  getVoices = () => this.voices;
  speak = vi.fn((u: FakeUtterance) => { this.spoken.push(u); });
  cancel = vi.fn();
}

class FakeAudio {
  src = '';
  ended = false;
  paused = true;
  error: object | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play = vi.fn((): Promise<void> => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => { this.paused = true; });
  finish() { this.ended = this.paused = true; this.onended?.(); }
  fail() { this.error = {}; this.onerror?.(); }
}

let synth: FakeSynth;
let audio: FakeAudio;
let recordings: Record<string, string>;
/** Without them the name of a letter is spoken, which most tests use. */
let hasBundledSounds: boolean;

function speaker(change: Partial<SpeakerDeps> = {}) {
  return createSpeaker({
    synth: synth as unknown as SpeechSynthesis,
    createUtterance: (text) => new FakeUtterance(text) as unknown as SpeechSynthesisUtterance,
    audio: audio as unknown as HTMLAudioElement,
    getSettings: async () => ({ letterAudio: 'sound', standards: {}, hidden: [] }),
    getRecording: async (key) => recordings[key] ?? null,
    getMediaUrl: async (id) => `blob:${id}`,
    getLetterSound: async (letter) => (hasBundledSounds ? `blob:sound-${letter}` : Promise.reject(new Error('gone'))),
    ...change,
  });
}

/** Lets the lookups finish without moving the clock. */
const flush = () => vi.advanceTimersByTimeAsync(0);

function watch(promise: Promise<void>) {
  const state = { done: false };
  void promise.then(() => { state.done = true; });
  return state;
}

beforeEach(() => {
  vi.useFakeTimers();
  synth = new FakeSynth();
  audio = new FakeAudio();
  recordings = {};
  hasBundledSounds = false;
});
afterEach(() => { vi.useRealTimers(); });

describe('what is played', () => {
  it('prefers the recording of a picture and resolves at its end', async () => {
    recordings['picture:de:wal'] = 'm1';
    const call = watch(speaker().picture(wal));
    await flush();
    expect(audio.src).toBe('blob:m1');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(call.done).toBe(false);
    audio.finish();
    await flush();
    expect(call.done).toBe(true);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('lets the German device voice say the word without a recording', async () => {
    const call = watch(speaker().picture(wal));
    await flush();
    expect(synth.spoken[0]).toMatchObject({ text: 'Wal', lang: 'de-DE', voice: anna });
    expect(call.done).toBe(false);
    synth.spoken[0].onend?.();
    await flush();
    expect(call.done).toBe(true);
  });

  it('plays the recorded sound of a letter, or else the bundled one', async () => {
    hasBundledSounds = true;
    recordings['letter:A'] = 'm1';
    const s = speaker();
    void s.letter('A');
    await flush();
    expect(audio.src).toBe('blob:m1');
    const call = watch(s.letter('B'));
    await flush();
    expect(audio.src).toBe('blob:sound-B');
    audio.finish();
    await flush();
    expect(call.done).toBe(true);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('goes on to the bundled sound when the recording is broken, and only then to the name', async () => {
    hasBundledSounds = true;
    recordings['letter:S'] = 'm1';
    const played: string[] = [];
    audio.play.mockImplementation(async () => { played.push(audio.src); audio.fail(); });
    const call = watch(speaker().letter('S'));
    await flush();
    expect(played).toEqual(['blob:m1', 'blob:sound-S']);
    expect(synth.spoken.map((u) => u.text)).toEqual(['S']);
    synth.spoken[0].onend?.();
    await flush();
    expect(call.done).toBe(true);
  });

  it('says the name when the bundled sound cannot be loaded', async () => {
    void speaker({ getLetterSound: () => Promise.reject(new Error('offline')) }).letter('S');
    await flush();
    expect(audio.play).not.toHaveBeenCalled();
    expect(synth.spoken.map((u) => u.text)).toEqual(['S']);
  });

  it('does not wait for a bundled sound for ever', async () => {
    void speaker({ getLetterSound: () => new Promise(() => {}) }).letter('S');
    await vi.advanceTimersByTimeAsync(1999);
    expect(synth.speak).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(synth.spoken.map((u) => u.text)).toEqual(['S']);
  });

  it('starts no second sound after a stop between the two', async () => {
    recordings['letter:S'] = 'm1';
    let answer = (_: string) => {};
    const s = speaker({ getLetterSound: () => new Promise((resolve) => { answer = resolve; }) });
    audio.play.mockRejectedValueOnce(new Error('broken'));
    const call = watch(s.letter('S'));
    await flush();
    s.stop();
    answer('blob:sound-S');
    await flush();
    expect(call.done).toBe(true);
    expect(audio.src).toBe('blob:m1');
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('uses neither recorded nor bundled sound when set to letter names', async () => {
    hasBundledSounds = true;
    recordings['letter:A'] = 'm1';
    void speaker({ getSettings: async () => ({ letterAudio: 'name', standards: {}, hidden: [] }) }).letter('A');
    await flush();
    expect(audio.play).not.toHaveBeenCalled();
    expect(synth.spoken[0].text).toBe('A');
  });
});

describe('a recording by its id', () => {
  it('is played whatever the settings say, and true at its end', async () => {
    const played = speaker({ getSettings: async () => ({ letterAudio: 'name', standards: {}, hidden: [] }) }).recording('m1');
    await flush();
    expect(audio.src).toBe('blob:m1');
    audio.finish();
    expect(await played).toBe(true);
  });

  it('is false when it cannot be played, without a word of the device voice', async () => {
    const s = speaker();
    const broken = s.recording('m1');
    await flush();
    audio.fail();
    expect(await broken).toBe(false);
    expect(await speaker({ getMediaUrl: () => Promise.reject(new Error('gone')) }).recording('m2')).toBe(false);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('is no failure when something else cuts it off', async () => {
    const s = speaker();
    const played = s.recording('m1');
    await flush();
    s.stop();
    expect(await played).toBe(true);
  });
});

describe('the bundled sound of a letter', () => {
  it('is played whatever is recorded and set, and true at its end', async () => {
    hasBundledSounds = true;
    recordings['letter:M'] = 'm1';
    const played = speaker({ getSettings: async () => ({ letterAudio: 'name', standards: {}, hidden: [] }) }).bundledSound('M');
    await flush();
    expect(audio.src).toBe('blob:sound-M');
    audio.finish();
    expect(await played).toBe(true);
  });

  it('is false when it cannot be played, without a word of the device voice', async () => {
    expect(await speaker({ getLetterSound: () => Promise.reject(new Error('offline')) }).bundledSound('M')).toBe(false);
    expect(synth.speak).not.toHaveBeenCalled();
  });
});

describe('free text', () => {
  it('is spoken at once, so that it still belongs to the tap, and resolves at its end', async () => {
    const call = watch(speaker().say('Buchstaben lernen'));
    expect(synth.spoken[0]).toMatchObject({ text: 'Buchstaben lernen', lang: 'de-DE', voice: anna });
    await flush();
    expect(call.done).toBe(false);
    synth.spoken[0].onend?.();
    await flush();
    expect(call.done).toBe(true);
  });

  it('takes turns with letters and pictures', async () => {
    const s = speaker();
    const letter = watch(s.letter('A'));
    await flush();
    const text = watch(s.say('Hallo'));
    await flush();
    expect([letter.done, text.done]).toEqual([true, false]);
    void s.picture(wal);
    await flush();
    expect(text.done).toBe(true);
    expect(synth.spoken.map((u) => u.text)).toEqual(['A', 'Hallo', 'Wal']);
  });

  it('gives up after 5 s and survives a missing voice', async () => {
    const call = watch(speaker().say('Hallo'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(call.done).toBe(true);
    await expect(speaker({ synth: undefined }).say('Hallo')).resolves.toBeUndefined();
  });
});

describe('voices', () => {
  it('notices voices that load late', async () => {
    synth.voices = [];
    const s = speaker();
    expect(s.hasGermanVoice()).toBe(false);
    synth.voices = [daniel, anna];
    expect(s.hasGermanVoice()).toBe(true);
    void s.letter('A');
    await flush();
    expect(synth.spoken[0].voice).toBe(anna);
  });

  it('prefers de-DE over other German voices and accepts an underscore', async () => {
    const austrian = { ...anna, name: 'Austrian', lang: 'de-AT' };
    const german = { ...anna, name: 'German', lang: 'de_DE' };
    synth.voices = [austrian, german];
    void speaker().letter('A');
    await flush();
    expect(synth.spoken[0].voice).toBe(german);
  });

  it('still asks for German when no German voice is listed', async () => {
    synth.voices = [daniel];
    const s = speaker();
    expect(s.hasGermanVoice()).toBe(false);
    void s.letter('A');
    await flush();
    expect(synth.spoken[0]).toMatchObject({ lang: 'de-DE', voice: null });
  });
});

describe('nothing hangs', () => {
  it('resolves without any speech synthesis', async () => {
    const s = speaker({ synth: undefined });
    expect(s.hasGermanVoice()).toBe(false);
    await expect(s.letter('A')).resolves.toBeUndefined();
    s.unlock();
    s.stop();
  });

  it('resolves when the voice reports an error or throws', async () => {
    const s = speaker();
    const call = watch(s.letter('A'));
    await flush();
    synth.spoken[0].onerror?.();
    await flush();
    expect(call.done).toBe(true);
    synth.speak.mockImplementation(() => { throw new Error('blocked'); });
    await expect(s.letter('A')).resolves.toBeUndefined();
  });

  it('gives up on a silent voice after 5 s and silences it', async () => {
    const call = watch(speaker().letter('A'));
    await flush();
    synth.cancel.mockClear();
    await vi.advanceTimersByTimeAsync(4999);
    expect(call.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(call.done).toBe(true);
    expect(synth.cancel).toHaveBeenCalled();
  });

  it('gives a recording 12 s', async () => {
    recordings['letter:A'] = 'm1';
    const call = watch(speaker().letter('A'));
    await flush();
    audio.pause.mockClear();
    await vi.advanceTimersByTimeAsync(11_999);
    expect(call.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(call.done).toBe(true);
    expect(audio.pause).toHaveBeenCalled();
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('uses the device voice when a recording has not begun after 2 s', async () => {
    recordings['picture:de:wal'] = 'm1';
    audio.play.mockReturnValue(new Promise(() => {}));
    const call = watch(speaker().picture(wal));
    await flush();
    audio.pause.mockClear();
    await vi.advanceTimersByTimeAsync(1999);
    expect(synth.speak).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(audio.pause).toHaveBeenCalled();
    expect(synth.spoken.map((u) => u.text)).toEqual(['Wal']);
    expect(call.done).toBe(false);
    synth.spoken[0].onend?.();
    await flush();
    expect(call.done).toBe(true);
  });

  it('uses the device voice when a recording breaks off', async () => {
    recordings['picture:de:wal'] = 'm1';
    void speaker().picture(wal);
    await vi.advanceTimersByTimeAsync(3000);
    audio.fail();
    await flush();
    expect(synth.spoken.map((u) => u.text)).toEqual(['Wal']);
  });

  it.each([
    ['is refused', () => { audio.play.mockRejectedValue(new Error('NotAllowedError')); }],
    ['throws', () => { audio.play.mockImplementation(() => { throw new Error('broken'); }); }],
    ['is damaged', () => { audio.play.mockImplementation(async () => { audio.fail(); }); }],
  ])('uses the device voice when a recording %s', async (_, prepare) => {
    recordings['picture:de:wal'] = 'm1';
    prepare();
    const call = watch(speaker().picture(wal));
    await flush();
    expect(synth.spoken.map((u) => u.text)).toEqual(['Wal']);
    synth.spoken[0].onend?.();
    await flush();
    expect(call.done).toBe(true);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('database'))],
    ['never answers', () => new Promise<never>(() => {})],
  ])('does without the storage when a lookup %s', async (_, lookup) => {
    hasBundledSounds = true;
    const s = speaker({ getSettings: lookup, getRecording: lookup });
    void s.picture(wal);
    await vi.advanceTimersByTimeAsync(2000);
    expect(synth.spoken.map((u) => u.text)).toEqual(['Wal']);
    void s.letter('A');
    await vi.advanceTimersByTimeAsync(2000);
    expect(audio.src).toBe('blob:sound-A');
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
});

describe('a new call stops the previous one', () => {
  it('resolves the old promise and silences voice and recording', async () => {
    const s = speaker();
    const first = watch(s.letter('A'));
    await flush();
    synth.cancel.mockClear();
    const second = watch(s.picture(wal));
    expect(synth.cancel).toHaveBeenCalled();
    expect(audio.pause).toHaveBeenCalled();
    await flush();
    expect([first.done, second.done]).toEqual([true, false]);
  });

  it('ignores late events of a cancelled utterance', async () => {
    const s = speaker();
    void s.letter('A');
    await flush();
    const second = watch(s.letter('B'));
    synth.spoken[0].onend?.();
    await flush();
    synth.spoken[0].onerror?.();
    await flush();
    expect(second.done).toBe(false);
    expect(synth.spoken.map((u) => u.text)).toEqual(['A', 'B']);
  });

  it('ignores the old timeout', async () => {
    const s = speaker();
    void s.letter('A');
    await vi.advanceTimersByTimeAsync(4000);
    const second = watch(s.letter('B'));
    await flush();
    synth.cancel.mockClear();
    await vi.advanceTimersByTimeAsync(1500);
    expect(second.done).toBe(false);
    expect(synth.cancel).not.toHaveBeenCalled();
  });

  it('plays nothing for an earlier lookup that finishes late', async () => {
    let answer = (_: string | null) => {};
    const s = speaker({
      getRecording: (key) => key === 'letter:A' ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve(null),
    });
    const first = watch(s.letter('A'));
    await flush();
    void s.letter('B');
    await flush();
    expect(first.done).toBe(true);
    answer('m1');
    await flush();
    expect(audio.play).not.toHaveBeenCalled();
    expect(synth.spoken.map((u) => u.text)).toEqual(['B']);
  });

  it('is not disturbed by the interrupted recording', async () => {
    recordings = { 'letter:A': 'm1', 'letter:B': 'm2' };
    let interrupt = () => {};
    audio.play.mockImplementationOnce(() => new Promise((_, reject) => { interrupt = () => reject(new Error('AbortError')); }));
    const s = speaker();
    void s.letter('A');
    await flush();
    const second = watch(s.letter('B'));
    await flush();
    interrupt();
    // Events of the old source that were already queued: the element itself has moved on.
    audio.onended?.();
    audio.onerror?.();
    await flush();
    expect(audio.src).toBe('blob:m2');
    expect(second.done).toBe(false);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('stop() resolves the call and nothing follows', async () => {
    const s = speaker();
    const beforeLookup = watch(s.letter('A'));
    s.stop();
    await flush();
    expect(beforeLookup.done).toBe(true);
    expect(synth.speak).not.toHaveBeenCalled();
    const speaking = watch(s.letter('A'));
    await flush();
    s.stop();
    await flush();
    expect(speaking.done).toBe(true);
  });
});

describe('unlock', () => {
  it('starts silent sound and speech within the tap, once', () => {
    const s = speaker();
    s.unlock();
    s.unlock();
    expect(audio.src).toMatch(/^data:audio\/wav/);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0].volume).toBe(0);
  });

  it('can be tried again when the browser refused', async () => {
    audio.play.mockRejectedValueOnce(new DOMException('no tap', 'NotAllowedError'));
    const s = speaker();
    s.unlock();
    await flush();
    s.unlock();
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it('leaves a sound that is playing alone', async () => {
    recordings['letter:A'] = 'm1';
    const s = speaker();
    s.unlock();
    void s.letter('A');
    await flush();
    s.unlock();
    expect(audio.src).toBe('blob:m1');
  });

  it('does not cut off a recording that plays before the first tap, and catches up at the next tap', async () => {
    recordings['letter:A'] = 'm1';
    const s = speaker();
    const call = watch(s.letter('A'));
    await flush();
    s.unlock();
    await flush();
    expect(audio.src).toBe('blob:m1');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(call.done).toBe(false);
    audio.finish();
    await flush();
    s.unlock();
    expect(audio.src).toMatch(/^data:audio\/wav/);
    expect(synth.spoken[0].volume).toBe(0);
  });

  it('does not cancel a voice that is speaking', async () => {
    const s = speaker();
    const call = watch(s.letter('A'));
    await flush();
    synth.cancel.mockClear();
    s.unlock();
    await flush();
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(call.done).toBe(false);
  });
});
