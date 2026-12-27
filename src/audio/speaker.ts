import type { Letter, Picture } from '../content';
import { getMediaUrl, getRecording } from '../storage/media';
import type { RecordingKey } from '../storage/media';
import { getSettings } from '../storage/settings';
import { letterSounds } from './letter-sounds';

/**
 * Says letters, words and other texts. A new call stops the previous one. The promises
 * resolve when the sound is over, was stopped or could not be played; they
 * never reject.
 */
export interface Speaker {
  /** As set by the parents: its sound, recorded or else bundled, or its name. Without any sound it is the name as well. */
  letter(letter: Letter): Promise<void>;
  picture(picture: Picture): Promise<void>;
  /** Only what is recorded, never the device voice. False if it could not be played. */
  recording(mediaId: string): Promise<boolean>;
  /** The sound that comes with the app, whatever is recorded or set. False if it could not be played. */
  bundledSound(letter: Letter): Promise<boolean>;
  /** Free text, always with the device voice. Starts at once, so that it still belongs to the tap. */
  say(text: string): Promise<void>;
  stop(): void;
  /** Ask again on the `voiceschanged` event of `speechSynthesis`: voices can load late. */
  hasGermanVoice(): boolean;
  /**
   * Call on every tap: iOS allows sound only after one. Does nothing once it
   * has worked, and waits for a later tap while a recording is playing.
   */
  unlock(): void;
}

export interface SpeakerDeps {
  /** Undefined where the browser has no speech synthesis. */
  synth: SpeechSynthesis | undefined;
  createUtterance(text: string): SpeechSynthesisUtterance;
  /** One element for everything, because iOS unlocks each element separately. */
  audio: HTMLAudioElement;
  getSettings: typeof getSettings;
  getRecording: typeof getRecording;
  getMediaUrl: typeof getMediaUrl;
  /** Address of the bundled sound. */
  getLetterSound(letter: Letter): Promise<string>;
}

const LANG = 'de-DE';
const VOICE_LIMIT_MS = 5_000;
/** Recordings may be up to 10 s long; bundled sounds are played in the same way. */
const RECORDING_LIMIT_MS = 12_000;
/** A recording that has not begun by then is taken for broken. */
const START_LIMIT_MS = 2_000;
/** A stuck database must not keep the child waiting for the device voice. */
const LOOKUP_LIMIT_MS = 2_000;
/** Two samples of silence. */
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

/**
 * Waits for the first call of `settle`, for the time limit or for the end of
 * the turn, whichever comes first; anything later is ignored. An ended turn
 * gives undefined, without even starting.
 */
function waitFor<T>(
  turn: AbortSignal,
  limitMs: number,
  onLimit: () => T,
  start: (settle: (value: T) => void) => void,
  onError: T,
): Promise<T | undefined> {
  return new Promise((resolve) => {
    if (turn.aborted) return resolve(undefined);
    const finish = (value: T | undefined) => {
      clearTimeout(timer);
      turn.removeEventListener('abort', onAbort);
      resolve(value);
    };
    const onAbort = () => finish(undefined);
    const timer = setTimeout(() => finish(onLimit()), limitMs);
    turn.addEventListener('abort', onAbort);
    try {
      start(finish);
    } catch {
      finish(onError);
    }
  });
}

function germanVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const language = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
  const german = voices.filter((v) => /^de(-|$)/.test(language(v)));
  const standard = german.filter((v) => language(v) === 'de-de');
  const candidates = standard.length > 0 ? standard : german;
  // Voices from the network would be silent offline.
  return candidates.find((v) => v.default) ?? candidates.find((v) => v.localService) ?? candidates[0];
}

function browserDeps(): SpeakerDeps {
  return {
    synth: globalThis.speechSynthesis,
    createUtterance: (text) => new SpeechSynthesisUtterance(text),
    audio: new Audio(),
    getSettings,
    getRecording,
    getMediaUrl,
    getLetterSound: letterSounds.urlOf,
  };
}

export function createSpeaker(deps: SpeakerDeps = browserDeps()): Speaker {
  const { synth, audio } = deps;
  let turn = new AbortController();
  let unlocked = false;
  /** Browsers may drop an utterance nobody refers to, and its events with it. */
  let utterance: SpeechSynthesisUtterance | undefined;

  // The list is read afresh each time, because voices can load late.
  const voice = () => germanVoice(synth?.getVoices() ?? []);

  function stop(): void {
    turn.abort();
    synth?.cancel();
    audio.pause();
  }

  function speak(signal: AbortSignal, text: string): Promise<void> {
    return waitFor<void>(signal, VOICE_LIMIT_MS, () => synth?.cancel(), (settle) => {
      if (!synth) return settle();
      utterance = deps.createUtterance(text);
      utterance.lang = LANG;
      utterance.voice = voice() ?? null;
      utterance.onend = () => settle();
      utterance.onerror = () => settle();
      synth.speak(utterance);
    }, undefined);
  }

  /** True if the recording failed, so that the device voice has to step in. */
  async function playFails(signal: AbortSignal, url: string): Promise<boolean> {
    const giveUp = <T>(result: T) => () => {
      audio.pause();
      return result;
    };
    let over: Promise<'ended' | 'failed'> | undefined;
    const start = await waitFor<'playing' | 'ended' | 'failed'>(signal, START_LIMIT_MS, giveUp('failed'), (settle) => {
      over = new Promise((resolve) => {
        // The checks sort out events of the previous source that were still queued.
        audio.onended = () => { if (audio.ended) resolve('ended'); };
        audio.onerror = () => { if (audio.error) resolve('failed'); };
      });
      void over.then(settle);
      audio.src = url;
      audio.play().then(() => settle('playing'), () => settle('failed'));
    }, 'failed');
    if (start !== 'playing') return start === 'failed';
    const end = await waitFor(signal, RECORDING_LIMIT_MS, giveUp('ended'), (settle) => {
      void over?.then(settle);
    }, 'failed');
    return end === 'failed';
  }

  function nextTurn(): AbortSignal {
    stop();
    turn = new AbortController();
    return turn.signal;
  }

  /** What `find` finds, or null if it fails or takes too long. Undefined once the turn has ended. */
  const lookUp = <T>(signal: AbortSignal, find: () => Promise<T | null>): Promise<T | null | undefined> =>
    waitFor<T | null>(signal, LOOKUP_LIMIT_MS, () => null, (settle) => {
      find().then(settle, () => settle(null));
    }, null);

  /** False if there was nothing that could be played. */
  async function playFound(signal: AbortSignal, find: () => Promise<string | null>): Promise<boolean> {
    const url = await lookUp(signal, find);
    return signal.aborted || (!!url && !await playFails(signal, url));
  }

  async function recordingUrl(key: RecordingKey): Promise<string | null> {
    const id = await deps.getRecording(key);
    return id === null ? null : deps.getMediaUrl(id);
  }

  return {
    async letter(letter) {
      const signal = nextTurn();
      const own = await lookUp(signal, async () => {
        const { letterAudio } = await deps.getSettings();
        return letterAudio === 'name' ? { isName: true, url: null } : { isName: false, url: await recordingUrl(`letter:${letter}`) };
      });
      // Settings that cannot be read are taken for the usual ones.
      const sources = own?.isName ? [] : [async () => own?.url ?? null, () => deps.getLetterSound(letter)];
      for (const find of sources) if (await playFound(signal, find)) return;
      await speak(signal, letter);
    },
    async picture(picture) {
      const signal = nextTurn();
      if (!await playFound(signal, () => recordingUrl(`picture:${picture.id}`))) await speak(signal, picture.word);
    },
    recording: (mediaId) => playFound(nextTurn(), () => deps.getMediaUrl(mediaId)),
    bundledSound: (letter) => playFound(nextTurn(), () => deps.getLetterSound(letter)),
    say: (text) => speak(nextTurn(), text),
    stop,
    hasGermanVoice: () => voice() !== undefined,
    unlock() {
      // Changing the source would cut off a recording. The next tap will do as well.
      const playing = !audio.paused && !audio.ended;
      if (unlocked || playing) return;
      unlocked = true;
      audio.src = SILENCE;
      audio.play().catch((error: unknown) => {
        // Not a real tap after all. Other errors only mean that a sound took over.
        if (error instanceof DOMException && error.name === 'NotAllowedError') unlocked = false;
      });
      if (!synth) return;
      const silent = deps.createUtterance(' ');
      silent.volume = 0;
      synth.speak(silent);
    },
  };
}
