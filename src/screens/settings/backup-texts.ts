/** More would push the buttons of the dialog out of sight. */
const NAMES_SHOWN = 4;

const list = new Intl.ListFormat('de', { type: 'conjunction' });
const day = new Intl.DateTimeFormat('de', { dateStyle: 'long' });
const time = new Intl.DateTimeFormat('de', { hour: '2-digit', minute: '2-digit' });

export function childrenText(names: string[]): string {
  if (names.length === 0) return 'Kein Kind';
  const shown = names.length <= NAMES_SHOWN
    ? names
    : [...names.slice(0, NAMES_SHOWN - 1), `${names.length - NAMES_SHOWN + 1} weitere`];
  return `${names.length === 1 ? '1 Kind' : `${names.length} Kinder`}: ${list.format(shown)}`;
}

const counted = (count: number, none: string, one: string, many: string): string =>
  (count === 0 ? none : count === 1 ? `1 ${one}` : `${count} ${many}`);

export const picturesText = (count: number): string => counted(count, 'Keine eigenen Bilder', 'eigenes Bild', 'eigene Bilder');
export const recordingsText = (count: number): string => counted(count, 'Keine Aufnahmen', 'Aufnahme', 'Aufnahmen');

export const missingText = (count: number): string => (count === 0 ? ''
  : count === 1 ? '1 Foto oder Aufnahme fehlt auf diesem Gerät und ist deshalb nicht in der Datei.'
    : `${count} Fotos oder Aufnahmen fehlen auf diesem Gerät und sind deshalb nicht in der Datei.`);

/** For a device without children where at least one of the two is left. */
export const leftoversText = (pictures: number, recordings: number): string =>
  `${list.format([...(pictures > 0 ? ['Eigene Fotos'] : []), ...(recordings > 0 ? ['Aufnahmen'] : [])])} auf diesem Gerät werden ersetzt.`;

export const sizeText = (bytes: number): string => (bytes < 1_000_000 ? 'unter 1 MB' : `${Math.round(bytes / 1_000_000)} MB`);

export const dayText = (date: Date): string => day.format(date);
export const momentText = (date: Date): string => `${day.format(date)} um ${time.format(date)} Uhr`;
