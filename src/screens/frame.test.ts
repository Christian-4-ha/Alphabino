// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Speaker } from '../audio/speaker';
import { startFrame } from './frame';
import type { Nav, Screen } from './frame';

let log: string[];
let host: HTMLElement;
let endSpeech: () => void;
let speaker: Speaker;

/** A screen that writes down its life; its latest `nav` lands in `navs`. */
const navs: Record<string, Nav> = {};
const screen = (name: string): Screen => (root, nav) => {
  log.push(`mount ${name}`);
  root.textContent = name;
  navs[name] = nav;
  return () => { log.push(`clean ${name}`); };
};

beforeEach(() => {
  log = [];
  host = document.createElement('main');
  speaker = {
    letter: async () => {},
    picture: async () => {},
    say: vi.fn((text: string) => {
      log.push(`say ${text}`);
      return new Promise<void>((resolve) => { endSpeech = resolve; });
    }),
    stop: () => { log.push('stop'); },
    hasGermanVoice: () => true,
    unlock: () => {},
  };
});

describe('startFrame', () => {
  it('cleans up and silences the old screen before it mounts the next', () => {
    startFrame(host, speaker, screen('a'));
    log = [];
    navs.a.go(screen('b'));
    expect(log).toEqual(['clean a', 'stop', 'mount b']);
    expect(host.textContent).toBe('b');
  });

  it('ignores a screen that has been left, even if it comes back to life late', () => {
    startFrame(host, speaker, screen('a'));
    navs.a.go(screen('b'));
    navs.a.go(screen('c'));
    expect(host.textContent).toBe('b');
  });

  it('keeps late drawing of a left screen off the page', async () => {
    let answer = () => {};
    const slow: Screen = (root, nav) => {
      navs.slow = nav;
      void new Promise<void>((resolve) => { answer = resolve; }).then(() => root.append('late'));
      return () => {};
    };
    startFrame(host, speaker, slow);
    navs.slow.go(screen('b'));
    answer();
    await Promise.resolve();
    expect(host.textContent).toBe('b');
  });

  it('allows a screen to pass on at once, and still cleans it up', () => {
    startFrame(host, speaker, (_, nav) => {
      nav.go(screen('b'));
      return () => { log.push('clean first'); };
    });
    expect(host.textContent).toBe('b');
    expect(log).toContain('clean first');
  });

  it('speaks the announcement after silencing the old screen and tells the new one when it is over', async () => {
    startFrame(host, speaker, screen('a'));
    log = [];
    navs.a.go(screen('b'), 'Hallo');
    expect(log).toEqual(['clean a', 'stop', 'say Hallo', 'mount b']);
    let over = false;
    void navs.b.announced.then(() => { over = true; });
    await Promise.resolve();
    expect(over).toBe(false);
    endSpeech();
    await navs.b.announced;
    expect(over).toBe(true);
  });

  it('hands the shared speaker to every screen', () => {
    startFrame(host, speaker, screen('a'));
    navs.a.go(screen('b'));
    expect(navs.a.speaker).toBe(speaker);
    expect(navs.b.speaker).toBe(speaker);
  });
});
