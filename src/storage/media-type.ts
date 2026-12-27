export type MediaKind = 'image' | 'audio';

/**
 * Whether media of this type may be in a backup. Whatever is stored has to pass
 * this as well. The part after the semicolon names the codec of recordings.
 */
export const isMediaType = (type: string, kind: MediaKind): boolean =>
  type.length <= 200
  && /^(image|audio)\/[a-z0-9.+-]+(;[ -~]*)?$/i.test(type)
  && type.toLowerCase().startsWith(`${kind}/`)
  // Could contain scripts.
  && !/^image\/svg/i.test(type);

/** `type` as a recorder gives it, in a form that `isMediaType` accepts. Some call a recording without a picture a video. */
export function toAudioType(type: string): string {
  const audio = type.replace(/^video\//i, 'audio/');
  return [audio, audio.split(';')[0].trim()].find((candidate) => isMediaType(candidate, 'audio')) ?? 'audio/mp4';
}
