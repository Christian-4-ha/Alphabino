import { de } from './de';
import type { Content } from './types';

export type { Content, Letter, Picture } from './types';

const contents: Record<Content['lang'], Content> = { de };

export function getContent(lang: Content['lang']): Content {
  return contents[lang];
}
