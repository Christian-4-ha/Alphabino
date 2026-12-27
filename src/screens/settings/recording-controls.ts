import { saveRecording, setRecording } from '../../storage/media';
import type { RecordingKey } from '../../storage/media';
import { askToConfirm } from '../dialog';
import { el } from '../dom';
import type { Page } from './page';
import { textButton } from './parts';
import { recordInDialog } from './record-dialog';

export interface RecordingControls {
  element: HTMLElement;
  /** `mediaId` of what is recorded, or null. */
  show(mediaId: string | null): void;
}

export interface Recordable {
  key: RecordingKey;
  /** What is recorded, for the headings: "Laut von M". */
  title: string;
  instruction: string;
  texts: { record: string; remove: string };
  listen(mediaId: string | null): Promise<void>;
  /** There is nothing to listen to without a recording. */
  needsRecording: boolean;
  /** Something was recorded or deleted. */
  onChanged(): void;
}

/** Buttons to listen, record and delete. */
export function recordingControls(
  page: Page, { key, title, instruction, texts, listen, needsRecording, onChanged }: Recordable,
): RecordingControls {
  let current: string | null = null;

  async function record(): Promise<void> {
    const isSaved = await recordInDialog(page, { title: `${title} aufnehmen`, instruction, save: (recording) => saveRecording(key, recording) });
    if (isSaved) onChanged();
  }

  async function remove(): Promise<void> {
    page.nav.speaker.stop();
    const isDeleted = await askToConfirm(page.root, {
      title: `${title} löschen?`,
      text: 'Die Aufnahme geht verloren. Du kannst jederzeit eine neue machen.',
      confirm: 'Löschen',
      act: () => setRecording(key, null),
    });
    if (!isDeleted) return;
    // The button that was tapped disappears.
    recordButton.focus();
    onChanged();
  }

  const listenButton = textButton('speaker', 'Anhören', () => void listen(current));
  const recordButton = textButton('microphone', texts.record, () => void record());
  const removeButton = textButton('trash', texts.remove, () => void remove(), 'button button--danger');

  return {
    element: el('div', { className: 'button-row' }, listenButton, recordButton, removeButton),
    show(mediaId) {
      current = mediaId;
      listenButton.hidden = needsRecording && mediaId === null;
      recordButton.lastChild!.textContent = mediaId === null ? texts.record : 'Neu aufnehmen';
      removeButton.hidden = mediaId === null;
    },
  };
}
