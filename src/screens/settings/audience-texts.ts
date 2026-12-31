import type { Audience } from '../../storage/audience';
import type { LetterPicture } from '../../storage/pictures';
import type { Profile } from '../../storage/profiles';

type Child = Pick<Profile, 'id' | 'name'>;
type Role = Pick<LetterPicture, 'audience' | 'standardFor' | 'isStandard'>;

const list = new Intl.ListFormat('de', { type: 'conjunction' });
export const listText = (words: string[]): string => list.format(words);

/** The names of those among `children` with one of the `ids`, in the order of the children. */
const namesOf = (ids: string[], children: Child[]): string[] => children.filter((c) => ids.includes(c.id)).map((c) => c.name);

export function audienceText(audience: Audience, children: Child[]): string {
  if (audience === 'all') return 'Alle Kinder';
  const names = namesOf(audience, children);
  return names.length === 0 ? 'Für kein Kind' : names.length === 1 ? `Nur ${names[0]}` : listText(names);
}

/** Ids of those among `children` a picture is for. */
export const audienceIds = (audience: Audience, children: Child[]): string[] =>
  children.map((c) => c.id).filter((id) => audience === 'all' || audience.includes(id));

/** All children a picture is for have it as their standard. */
export function isStandardForAll({ audience, standardFor, isStandard }: Role, children: Child[]): boolean {
  const ids = audienceIds(audience, children);
  return children.length === 0 ? isStandard : ids.length > 0 && ids.every((id) => standardFor.includes(id));
}

/** Empty if it is nobody's standard. Names only the exceptions, unless it `isComplete`. */
export function standardText(picture: Role, children: Child[], isComplete = false): string {
  const isForAll = isStandardForAll(picture, children);
  if (isForAll && (!isComplete || children.length < 2)) return 'Standardbild';
  if (isForAll && picture.audience === 'all') return 'Standardbild für alle Kinder';
  const names = namesOf(picture.standardFor, children);
  return names.length === 0 ? '' : `Standardbild für ${listText(names)}`;
}

/** Of the children with these `ids`, who have a standard of their own that one for all children takes the place of. */
export function replacedText(ids: string[], children: Child[]): string {
  const names = namesOf(ids, children);
  if (names.length === 0) return '';
  return `Ersetzt auch ${names.length === 1 ? 'das eigene Standardbild' : 'die eigenen Standardbilder'} von ${listText(names)}.`;
}

export const oldPicturesText = (count: number): string => (count === 1
  ? 'Dein eigenes Bild gilt bisher für alle Kinder.' : `Deine ${count} eigenen Bilder gelten bisher für alle Kinder.`);

/** What will happen when the `count` pictures from before are assigned to the children with these `ids`. */
export function outcomeText(ids: string[], children: Child[], count: number): string {
  const names = namesOf(ids, children);
  const others = children.filter((c) => !ids.includes(c.id)).map((c) => c.name);
  const [these, them] = count === 1 ? ['dieses Bild', 'es'] : ['diese Bilder', 'sie'];
  if (names.length === 0) return `Tippe auf ein Kind, wenn ${them} nicht für alle ${count === 1 ? 'ist' : 'sind'}.`;
  const see = (who: string[]) => (who.length === 1 ? 'sieht' : 'sehen');
  if (others.length === 0) return `Dann ${see(names)} ${listText(names)} ${these} weiter, aber kein Kind, das später dazukommt.`;
  return `Dann ${see(names)} nur noch ${listText(names)} ${these}. `
    + `${listText(others)} ${see(others)} ${them} nicht mehr, auch nicht als Standardbild.`;
}

export function answeredText(audience: Audience, children: Child[], count: number): string {
  const [these, are, stay] = count === 1 ? ['Das Bild', 'ist', 'bleibt'] : ['Die Bilder', 'sind', 'bleiben'];
  if (audience === 'all') return `${these} ${stay} für alle Kinder.`;
  const names = namesOf(audience, children);
  return `${these} ${are} jetzt ${names.length === 1 ? 'nur ' : ''}für ${listText(names)}.`;
}
