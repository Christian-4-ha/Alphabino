# Eingefrorene Speicherstände

Für jede veröffentlichte Version liegt hier, was sie auf einem Gerät hinterlässt: Kinder, Bilder, Aufnahmen,
Einstellungen und Lernstände. Die Tests laden jeden dieser Stände mit dem aktuellen Code. So muss niemand Töne oder Bilder
noch einmal hochladen, egal von welcher Version er kommt.

**Diese Dateien werden nie geändert.** Schlägt ein Test fehl, ist der Code falsch, nicht der Speicherstand.

| Datei je Version | Inhalt |
|---|---|
| `database.json` | die ganze Datenbank mit Version, Schlüsseln und Medien, vom Browser gelesen |
| `backup.json` | die Sicherungsdatei, wie Eltern sie speichern |
| `SHA256SUMS` | Prüfsummen der beiden; ein Test vergleicht sie |
| `expected.json` | was jede spätere Version darin finden muss, in Kurzform |

`expected.json` ist nur zum Teil von Hand geschrieben: Kinder, Bilder und Antworten folgen aus dem, was `freeze.ts` tut. Stufen
der Buchstaben und Größen der Medien sind aus `database.json` abgelesen, denn der Zufall und der Browser bestimmen sie.
Die Kurzform zeigt nicht alles. Deshalb vergleichen die Tests jeden Lernstand außerdem vollständig mit `database.json` und
`backup.json`: eingeführte und zuletzt gefragte Buchstaben, Fehler in Folge, Zahlen je Tag und Serien. Das gilt auch, wenn
eine neue Version die Datenbank umbaut.

Alle Fotos sind gezeichnet und alle Töne erzeugt (`sounds/` mit `ffmpeg`, die übrigen mit dem Testmikrofon von Chromium).
Echte Fotos und Aufnahmen gehören nicht hierher. Nichts davon kommt in die gebaute App.

## Vor jeder Veröffentlichung: einen neuen Stand einfrieren

1. In `package.json` die neue Version eintragen, zum Beispiel `2.1.0`. Die App zeigt sie unter „Über die App“, und
   `npm test` schlägt fehl, bis es ihren Stand gibt. Reparaturen wie `2.1.1` brauchen keinen eigenen.
2. Neues, das die Version speichern kann, vorher in `freeze.ts` ergänzen. Willi, Mia und die Bilder „Willi“ und „Mama“
   bleiben, denn `e2e/saved-states.spec.ts` spielt mit ihnen.
3. `npm run freeze` startet die App, füllt sie, spielt darin und schreibt `2.1/`. Einen vorhandenen Ordner überschreibt der
   Befehl nicht.
4. `2.1/expected.json` schreiben: die der Version davor kopieren und nach dem ändern, was `freeze.ts` tut. Stufen und Größen
   aus `database.json` ablesen. Nicht das Ergebnis des Tests übernehmen, sonst fällt ein Verlust nicht auf.
5. `npm test` und `npm run e2e` finden den neuen Ordner von selbst. Hat ein neuer Modus einen eigenen Lernstand, meldet der
   Test den unbekannten Schlüssel; dann gehört der Modus in die Liste `exercises` in `src/storage/saved-states.test.ts`.

Ändert sich vor der Veröffentlichung noch etwas am Gespeicherten, den Ordner der noch nicht veröffentlichten Version löschen
und neu erzeugen. Danach nie mehr.

## Woher die ersten Stände kommen

Alle entstanden mit dem echten Code ihrer Version: 1.0 aus Commit `866a238`, 1.1 aus `95a9d29`, beide aus einem eigenen
`git worktree` mit denselben Abhängigkeiten:

```
git worktree add --detach ../alphabino-1.0 866a238
ln -s "$PWD/node_modules" ../alphabino-1.0/node_modules
STATE=1.0 FROM=../alphabino-1.0 npm run freeze
```

Ab 1.2 hat Mia zusätzlich den Lernstand, den 1.1 hinterlässt, denn er bleibt nach dem Update liegen. Ab 2.0 kommen die
Lernstände im Schreiben dazu, frei und nachgefahren, und welche der beiden Arten zuletzt gewählt war.
