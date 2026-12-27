#!/usr/bin/env python3
"""Makes the sounds of the letters in public/sounds/de with synthetic speech.

Not part of the build: run it by hand when a sound should become better, and
listen to every file before committing it.

    python3 -m venv venv
    venv/bin/pip install piper-tts numpy scipy matplotlib
    venv/bin/python scripts/make-letter-sounds.py VOICE.onnx WORK_FOLDER [LETTERS]

VOICE.onnx   the voice "Thorsten" (de-thorsten-low, 16 kHz) with its
             VOICE.onnx.json beside it, from the releases of Piper; dataset by
             Thorsten Mueller, CC0,
             https://github.com/thorstenMueller/Thorsten-Voice
WORK_FOLDER  keeps the spoken syllables and a spectrogram of each. Syllables
             that are there already are used again.
LETTERS      for example "SFW", to write only these; all without it

ffmpeg has to be installed as well. Do not commit the voice or the work folder.

The voice speaks a little differently every time, while SOUNDS says to a few
milliseconds where to cut. So after speaking a syllable anew, look at its
spectrogram and correct the numbers.
"""

import subprocess
import sys
from pathlib import Path

import numpy as np

TARGET = Path(__file__).resolve().parent.parent / 'public' / 'sounds' / 'de'
RATE = 16_000

# What is spoken, in IPA. A sound comes out cleanest between vowels.
SYLLABLES = {
    'a': 'zˈaːl, tˈaːk.', 'e': 'zˈeː, teː.', 'i': 'zˈiː, diː.', 'o': 'zˈoː, voː.', 'u': 'dˈuː, tsuː.',
    'f': 'ˈafːa, ˈafːə.', 'l': 'ˈalːa, ˈalːə.', 'm': 'ˈamːa, ˈamːə.', 'n': 'ˈanːa, ˈanːə.', 's': 'ˈasːa, ˈasːə.',
    'j': 'aːjˈaː jˈaː.', 'r': 'aːʁˈaː, ʁˈaː.', 'v': 'ˈøːvə, lˈøːvə, mˈøːvə.',
    'b': 'bˈə, bˈaː.', 'd': 'dˈə, dˈaː.', 'g': 'ɡˈə, ɡˈaː.', 'h': 'hˈaː, hˈaːt.',
    'k': 'kˈakaː, kˈaː.', 'p': 'pˈapa, pˈaː.', 't': 'hˈat, tˈaː.',
    'ks': 'hˈɛksə, tˈaksi.', 'kv': 'kvˈalə, kvˈaːk.', 'ts': 'kˈatsə, tsˈaː.',
}
# How slowly it is spoken.
SLOWNESS = {'v': 2.2}
USUAL_SLOWNESS = 1.6

# Letter: syllable, start and end of the cut in seconds, and for sounds that can
# be held how long they should last.
SOUNDS = {
    'A': ('a', .36, .60, .8), 'B': ('b', .375, .52, None), 'D': ('d', .045, .20, None), 'E': ('e', .44, .66, .8),
    'F': ('f', .215, .30, .8), 'G': ('g', .35, .50, None), 'H': ('h', .12, .205, None), 'I': ('i', .32, .50, .8),
    'J': ('j', .17, .245, .45), 'K': ('k', .775, .845, None), 'L': ('l', .19, .265, .8), 'M': ('m', .215, .295, .8),
    'N': ('n', .19, .27, .8), 'O': ('o', .64, .80, .8), 'P': ('p', .99, 1.03, None), 'Q': ('kv', .225, .36, None),
    'R': ('r', .19, .28, .7), 'S': ('s', .235, .325, .9), 'T': ('t', .42, .50, None), 'U': ('u', .38, .50, .8),
    'W': ('v', 1.88, 1.955, .7), 'X': ('ks', .50, .67, None), 'Z': ('ts', .295, .43, None),
}
# Hissing has no pitch and is lengthened in another way.
HISSING = 'FS'
# These sound the same at the beginning of the words in the app.
SAME = {'C': 'K', 'V': 'F', 'Y': 'J'}


def samples(seconds):
    return int(seconds * RATE)


def speak(voice, name):
    from piper import SynthesisConfig
    config = SynthesisConfig(length_scale=SLOWNESS.get(name, USUAL_SLOWNESS), noise_scale=.4, noise_w_scale=.2)
    audio = voice.phoneme_ids_to_audio(voice.phonemes_to_ids(list(SYLLABLES[name])), config)
    return np.asarray(audio[0] if isinstance(audio, tuple) else audio).squeeze()


def save_spectrogram(audio, title, file):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    figure, axes = plt.subplots(figsize=(15, 4))
    axes.specgram(audio + 1e-6, NFFT=256, Fs=RATE, noverlap=208, cmap='magma', vmin=-110, vmax=-35)
    axes.set_title(title)
    axes.set_xticks(np.arange(0, len(audio) / RATE, .05))
    axes.tick_params(labelsize=7)
    figure.tight_layout()
    figure.savefig(file, dpi=65)
    plt.close(figure)


def syllables(voice_file, work, names):
    """The spoken syllables by name; speaks those that are not in `work` yet."""
    work.mkdir(parents=True, exist_ok=True)
    voice = None
    spoken = {}
    for name in names:
        file = work / f'{name}.npy'
        if not file.exists():
            if voice is None:
                from piper import PiperVoice
                voice = PiperVoice.load(voice_file)
                if voice.config.sample_rate != RATE:
                    sys.exit(f'The voice has to have {RATE} Hz.')
            np.save(file, speak(voice, name))
            save_spectrogram(np.load(file), f'{name}: {SYLLABLES[name]}', work / f'{name}.png')
        spoken[name] = np.load(file).astype(float)
    return spoken


def hold_hissing(cut, seconds, random):
    """Random overlapping grains, so that it does not sound like a loop."""
    length, grain = samples(seconds), samples(.05)
    window = np.hanning(grain)
    held = np.zeros(length + grain)
    for at in range(0, length, grain // 2):
        start = random.integers(0, len(cut) - grain)
        held[at:at + grain] += cut[start:start + grain] * window
    return held[:length]


def hold_voiced(cut, seconds):
    """Repeats the part whose ends fit together best, with a short cross-fade."""
    length, fade, shortest = samples(seconds), samples(.012), samples(.03)
    best = (-1, 0, 0)
    for start in range(0, len(cut) // 3, 8):
        for end in range(start + shortest, len(cut) - fade):
            u, v = cut[start:start + fade], cut[end:end + fade]
            match = (u @ v) / np.sqrt((u @ u) * (v @ v) + 1e-12)
            # Of two equal matches the longer loop sounds more natural.
            match += .0001 * (end - start) / 16
            if match > best[0]:
                best = (match, start, end)
    _, start, end = best
    ramp = np.linspace(0, 1, fade)
    loop = cut[start:end].copy()
    loop[:fade] = cut[end:end + fade] * (1 - ramp) + cut[start:start + fade] * ramp
    return np.concatenate([cut[:end]] + [loop] * (length // len(loop) + 1))[:length]


def sound_of(letter, spoken, random):
    from scipy.signal import butter, sosfilt
    name, start, end, seconds = SOUNDS[letter]
    sound = spoken[name][samples(start):samples(end)]
    if seconds is None:
        fade_in, fade_out, loudness = .004, .03, .16
    else:
        sound = hold_hissing(sound, seconds, random) if letter in HISSING else hold_voiced(sound, seconds)
        fade_in, fade_out, loudness = .04, .15, .12
    # Without rumble, with soft ends and about as loud as the others.
    sound = sosfilt(butter(2, 70, 'hp', fs=RATE, output='sos'), sound)
    sound[:samples(fade_in)] *= np.linspace(0, 1, samples(fade_in))
    sound[-samples(fade_out):] *= np.linspace(1, 0, samples(fade_out)) ** 1.5
    sound *= min(.85 / abs(sound).max(), loudness / np.sqrt((sound ** 2).mean()))
    return np.concatenate([np.zeros(samples(.025)), sound, np.zeros(samples(.05))])


def write_mp3(sound, file):
    pcm = (sound * 32_000).clip(-32_768, 32_767).astype('<i2').tobytes()
    subprocess.run(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
         '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', str(file)],
        input=pcm, check=True)


def main():
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    voice_file, work = sys.argv[1], Path(sys.argv[2])
    wanted = (sys.argv[3] if len(sys.argv) == 4 else 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').upper()
    made = {SAME.get(letter, letter) for letter in wanted}
    spoken = syllables(voice_file, work, dict.fromkeys(SOUNDS[letter][0] for letter in SOUNDS if letter in made))
    random = np.random.default_rng(3)
    sounds = {letter: sound_of(letter, spoken, random) for letter in SOUNDS if letter in made}
    TARGET.mkdir(parents=True, exist_ok=True)
    for letter in wanted:
        write_mp3(sounds[SAME.get(letter, letter)], TARGET / f'{letter.lower()}.mp3')


if __name__ == '__main__':
    main()
