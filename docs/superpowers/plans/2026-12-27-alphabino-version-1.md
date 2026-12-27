# Alphabino Version 1 – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine offline nutzbare Web-App für iPad und iPhone, mit der Kinder in eigenen Profilen Buchstaben über Bilder lernen.

**Architecture:** Reine Logik (Lernstand, Aufgabenbau, Inhalte) ohne Browserzugriff, darüber Speicher- und Tonschicht, darüber Bildschirme als `mount`-Funktionen. Modi melden sich an einer Registry an. Inhalte liegen je Sprache in eigenen Dateien.

**Tech Stack:** TypeScript strict, Vite, vite-plugin-pwa, idb, Vitest + fake-indexeddb + jsdom, Playwright, Schrift Andika (`@fontsource/andika`, für Leseanfänger entworfen).

**Spec:** `docs/superpowers/specs/2026-12-27-alphabino-design.md`

## Global Constraints

- Eigenständiges Projekt, nichts aus der Mal-App übernehmen.
- Buchstaben A bis Z, Deutsch. Keine Umlaute als Aufgabe.
- Bilder: Google Noto Emoji (Apache 2.0), lokal, Lizenztext in der App. Keine Netzaufrufe außer dem Laden der App.
- Fotos und Aufnahmen bleiben auf dem Gerät und gelangen nie ins Repository.
- Kinderbereich ohne Lesetext zur Bedienung, Tippflächen mindestens 64 × 64 px. Querformat, im Hochformat ein Dreh-Bild.
- Vite `base: './'`, damit der Repository-Name egal ist.
- Code englisch, sichtbare Texte deutsch.

## Review Focus

1. **Ton gesperrt oder deutsche Stimme fehlt** (iOS erlaubt Ton erst nach Tippen): Die Aufgabe bleibt bedienbar, nichts hängt. → Task 4
2. **Schnelles Doppeltippen** auf Bilder oder „Nächster“: Es zählt eine Antwort, keine Aufgabe wird übersprungen. → Task 6
3. **Kaputte oder fremde Sicherungsdatei:** Fehlermeldung, vorhandene Daten bleiben unverändert. → Task 9
4. **Wenige aktive Buchstaben** (1 bis 3): Es erscheinen trotzdem vier Bilder. → Task 3
5. **Mikrofon abgelehnt oder Foto sehr groß:** Verständlicher Hinweis bzw. Verkleinerung, kein Absturz. → Task 8

## Dateien

| Pfad | Aufgabe |
|---|---|
| `src/content/types.ts`, `de.ts`, `index.ts` | Wörter, Bilder, Klanggruppen je Sprache |
| `public/pictures/*.svg`, `scripts/copy-pictures.mjs` | mitgelieferte Bilder |
| `src/learning/progress.ts`, `picker.ts`, `task.ts` | Lernstand, Buchstabenwahl, Aufgabenbau |
| `src/storage/db.ts`, `profiles.ts`, `progress.ts`, `media.ts`, `backup.ts` | Daten auf dem Gerät |
| `src/audio/speaker.ts`, `recorder.ts` | Stimme, Aufnahmen |
| `src/modes/registry.ts`, `src/modes/letters/` | Modi |
| `src/screens/` | Profile, Menü, Einstellungen, Rechenaufgabe |
| `e2e/` | Abläufe im Browser |

---

### Task 1: Projektgerüst und Inhalte

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/styles.css`, `src/content/*`, `scripts/copy-pictures.mjs`, `public/pictures/{xylophon,yak,iglu,uboot}.svg`, `public/licenses/noto-emoji.txt`; Test `src/content/content.test.ts`

**Produces:**
```ts
type Letter = 'A' | … | 'Z';
interface Picture { id: string; letter: Letter; word: string; src: string }
interface Content { lang: 'de'; letters: Letter[]; pictures: Picture[]; soundGroups: Letter[][]; introOrder: Letter[] }
function getContent(lang: 'de'): Content; // erstes Bild je Buchstabe = Standard
```

- [ ] Test: 26 Buchstaben; jeder hat mindestens ein Bild; jedes Wort beginnt mit seinem Buchstaben; kein Wort beginnt mit Sch, St, Sp, Ch, Ei, Eu, Au, Pf; jede `src`-Datei existiert; `soundGroups` ist `[['F','V','W'],['C','K','Q'],['J','Y']]`; `introOrder` ist `M A L O S I E T N R U D H B G K F W P Z J V C Q Y X`.
- [ ] Test läuft fehl: `npx vitest run`
- [ ] Umsetzen mit der Bildtabelle aus Abschnitt 7 der Spec. Vier fehlende Bilder als SVG 128 × 128 im Noto-Stil zeichnen und gerendert ansehen.
- [ ] `npx vitest run && npm run build` ist grün, Commit

### Task 2: Smarte Auswahl

**Files:** Create `src/learning/progress.ts`, `src/learning/picker.ts`; Test je `.test.ts`

**Produces:**
```ts
interface LetterState { stage: 0|1|2|3|4|5; lastSeen: number } // lastSeen = Aufgabennummer
interface Progress { states: Partial<Record<Letter, LetterState>>; introduced: Letter[]; taskCount: number; missesInRow: number; recent: Letter[] }
function emptyProgress(order: Letter[], active: Letter[]): Progress; // führt 6 ein
function introOrder(base: Letter[], withOwnPicture: Letter[]): Letter[]; // eigene zuerst
function recordAnswer(p: Progress, letter: Letter, firstTry: boolean, order: Letter[], active: Letter[]): Progress;
function pickLetter(p: Progress, active: Letter[], random: () => number): Letter;
```

Regeln in dieser Reihenfolge:
1. Der letzte Buchstabe ist ausgeschlossen, außer er ist der einzige.
2. `missesInRow >= 2`: Buchstabe mit höchster Stufe.
3. Keiner der letzten drei hatte Stufe ≥ 4 und es gibt einen solchen: zufällig aus diesen.
4. Sonst gewichtet: `(6 - stage) + min(5, floor((taskCount - lastSeen) / 20))`.

- [ ] Tests `progress`: richtig +1 bis höchstens 5; falsch −1 bis mindestens 0; bei 4 von 6 auf Stufe 3 wird genau einer eingeführt; danach gilt „vier der sechs zuletzt eingeführten“; `missesInRow` wird bei Erfolg 0; W mit eigenem Bild steht vorn; deaktivierte Buchstaben werden nie eingeführt.
- [ ] Tests `picker`: jede Regel einzeln; Simulation über 1000 Aufgaben: nie zweimal derselbe hintereinander, in jedem Fenster von vier mindestens ein Buchstabe ≥ Stufe 4 (außer nach zwei Fehlern), Stufe 0 deutlich häufiger als Stufe 5.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 3: Aufgabenbau

**Files:** Create `src/learning/task.ts`; Test `task.test.ts`

**Produces:**
```ts
type CaseMode = 'upper' | 'lower' | 'both' | 'mixed';
interface LetterTask { letter: Letter; display: string; options: Picture[]; correctId: string }
function buildTask(letter: Letter, standards: Record<Letter, Picture>, soundGroups: Letter[][], mode: CaseMode, random: () => number): LetterTask;
```

- [ ] Tests: vier verschiedene Bilder, genau eines richtig; Position wechselt; bei V nie F oder W; `display` für G ist `G`, `g` oder `G g`; falsche Bilder kommen aus allen 26 Standardbildern, also auch bei einem aktiven Buchstaben vier Bilder.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 4: Speicher und Ton

**Files:** Create `src/storage/{db,profiles,progress,media}.ts`, `src/audio/speaker.ts`; Tests dazu

**Produces:**
```ts
interface Profile { id: string; name: string; avatar: string | MediaRef; caseMode: CaseMode; active: Letter[]; standardOverrides: Partial<Record<Letter, string>> }
interface MediaRef { mediaId: string }
interface OwnPicture { id: string; letter: Letter; word: string; image: MediaRef }
interface Settings { letterAudio: 'sound' | 'name'; standards: Partial<Record<Letter, string>>; hidden: string[] }
listProfiles(), saveProfile(p), deleteProfile(id), loadProgress(profileId, modeId), saveProgress(profileId, modeId, p)
listOwnPictures(), saveOwnPicture(p), deleteOwnPicture(id), getSettings(), saveSettings(s)
putMedia(bytes: ArrayBuffer, mime: string): Promise<string>; getMediaUrl(id): Promise<string>
setRecording(key: `letter:${Letter}` | `picture:${string}`, mediaId: string | null)
interface Speaker { letter(l: Letter): Promise<void>; picture(p: Picture): Promise<void>; stop(): void; hasGermanVoice(): boolean }
```
Medien als `ArrayBuffer` plus MIME-Typ speichern. Standardbild-Reihenfolge: Kind, dann Einstellungen, dann Inhalt.

- [ ] Speichertests mit fake-indexeddb: speichern und laden; Lernstand je Profil und Modus getrennt; Profil löschen entfernt dessen Lernstand; gelöschtes eigenes Standardbild fällt auf das mitgelieferte zurück.
- [ ] Tontests: Aufnahme hat Vorrang; ohne Aufnahme spricht die Gerätestimme mit `lang='de-DE'`; ein neuer Aufruf stoppt den vorigen; fehlende Stimme, Fehler oder 5 s ohne Ende lösen das Promise auf statt zu hängen.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 5: Profile, Menü und Rahmen

**Files:** Create `src/screens/{profiles,menu,rotate}.ts`, `src/modes/registry.ts`; Modify `src/main.ts`, `src/styles.css`; Test `e2e/start.spec.ts`

**Produces:**
```ts
type Screen = (root: HTMLElement, nav: Nav) => () => void; // Rückgabe räumt auf
interface Mode { id: string; name: string; icon: string; screen(profile: Profile): Screen }
function registerMode(m: Mode): void; function listModes(): Mode[];
```

- [ ] E2E in iPad- und iPhone-Querformat: ohne Profil führt der Start zum Anlegen; danach Profil antippen, Menü zeigt „Buchstaben lernen“ und Einstellungen; Hochformat zeigt das Dreh-Bild.
- [ ] Fehlschlag prüfen, umsetzen, grün, Screenshots ansehen, Commit

### Task 6: Modus „Buchstaben lernen“

**Files:** Create `src/modes/letters/{index,screen}.ts`; Test `e2e/letters.spec.ts`

**Consumes:** Task 2 bis 5.

- [ ] E2E: vier Bilder; falscher Tipp lässt wackeln und die Aufgabe offen; richtiger Tipp zeigt das Bild groß mit Pfeil und „Nächster“; Pfeil läuft durch alle Bilder des Buchstabens und wieder von vorn, bei Q fehlt er; Ton rechts hebt vor der Lösung alle vier nacheinander hervor; Doppeltippen zählt einmal; Lernstand übersteht Neuladen.
- [ ] Fehlschlag prüfen, umsetzen. Während der Übergänge Eingaben sperren. Animationen bei „Bewegung reduzieren“ abschalten.
- [ ] Grün, Screenshots auf beiden Größen ansehen, Commit

### Task 7: Einstellungen – Schutz und Kinder

**Files:** Create `src/screens/settings/{gate,index,children}.ts`; Test `e2e/settings-children.spec.ts`

- [ ] E2E: falsches Ergebnis lässt nicht hinein und stellt eine neue Aufgabe (Faktoren 6 bis 9); Kind anlegen, umbenennen, nach Rückfrage löschen; Schreibweise und aktive Buchstaben wirken in der Übung; mindestens ein Buchstabe bleibt aktiv; Lernstand sehen und zurücksetzen.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 8: Einstellungen – Buchstaben, Fotos, Aufnahmen

**Files:** Create `src/screens/settings/{letters,sound,about}.ts`, `src/audio/recorder.ts`, `src/storage/resize.ts`; Tests `resize.test.ts`, `e2e/settings-letters.spec.ts`

**Produces:** `resizeImage(file: Blob, maxEdge = 1024): Promise<{ bytes: ArrayBuffer; mime: string }>`, `startRecording(): Promise<{ stop(): Promise<{ bytes: ArrayBuffer; mime: string }> }>` (höchstens 10 s)

- [ ] E2E: Foto bei W mit „Willi“ hochladen und als Standard setzen, danach erscheint es in der Übung; „Opa Willi“ zeigt die Warnung, lässt sich aber speichern; Bild ausblenden, das letzte sichtbare eines Buchstabens nicht; Standard je Kind abweichend; Aufnahme anhören und löschen; abgelehntes Mikrofon zeigt einen Hinweis; Umschalten Laut/Name; Lizenztext sichtbar.
- [ ] Test: 6000 × 4000 wird auf 1024 px Kantenlänge verkleinert.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 9: Sicherung

**Files:** Create `src/storage/backup.ts`, `src/screens/settings/backup.ts`; Test `backup.test.ts`

**Produces:** `exportBackup(): Promise<Blob>`, `importBackup(file: Blob): Promise<void>`. Format: JSON `{ app: 'alphabino', version: 1, … }`, Medien Base64.

- [ ] Tests: Export und Import ergeben identische Daten samt Medien; kein JSON, falsche `app` oder höhere `version` wirft und lässt den Bestand unverändert; Import ersetzt alles in einer Transaktion, die Oberfläche fragt vorher nach.
- [ ] Fehlschlag prüfen, umsetzen, grün, Commit

### Task 10: Installation und Veröffentlichung

**Files:** Modify `vite.config.ts`; Create App-Symbole, `.github/workflows/deploy.yml`, `README.md`; Test `e2e/offline.spec.ts`

- [ ] E2E gegen den gebauten Stand: nach dem ersten Laden offline neu laden und eine Aufgabe lösen.
- [ ] Manifest (Name Alphabino, Querformat, Vollbild), Symbole, alle Bilder und Schriften vorab speichern, `navigator.storage.persist()` anfragen. Neue Versionen erst beim nächsten Start aktivieren.
- [ ] Workflow: Tests, Build, GitHub Pages. README mit Installation für iPad und iPhone und Checkliste für echte Geräte (Stimme, Mikrofon, Foto, offline).
- [ ] Alles grün, Commit
