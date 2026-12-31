# Alphabino

<img src="public/icons/icon-192.png" width="96" height="96" alt="App-Symbol: ein roter Buchstabenwürfel mit dem A" />

Alphabino hilft Kindern, Buchstaben zu lernen, bevor sie lesen können. Das Kind sieht einen Buchstaben und sucht unter
vier Bildern das, das damit anfängt. Tippt es auf den Lautsprecher, hört es den Laut, also „sss“ statt „Es“. Im zweiten
Spiel sieht es ein Bild und schreibt den Anfangsbuchstaben mit dem Finger. Was noch schwerfällt, kommt öfter dran, und
regelmäßig ist etwas dabei, das schon sicher klappt.

- Für iPad und iPhone im Querformat, nach dem ersten Öffnen auch ohne Internet
- Mehrere Kinder, jedes mit eigenem Lernstand
- Große, kleine, beide oder gemischte Buchstaben auf Schreiblinien: vor dem Spiel auf vier großen Karten gewählt, im Spiel
  umschaltbar mit „A“ und „a“
- Buchstaben schreiben, frei oder auf gestrichelten Linien: Die App erkennt den richtigen Buchstaben von selbst. Zittrige
  und schiefe zählen auch, Richtung und Reihenfolge der Striche sind egal. Es geht auch mit dem Apple Pencil
- Statistik für Eltern: je Buchstabe richtig und falsch, getrennt nach Lernen, frei Schreiben und Nachfahren und nach Groß,
  Klein und Beides, mit einem Stern für jeden Buchstaben, den das Kind kann
- Eigene Fotos und Aufnahmen: Wer Opa Willi kennt, kennt das W. Jedes Foto gilt für ausgewählte Kinder oder für alle
- Keine Werbung, keine Kosten, keine Anmeldung

**App öffnen:** <https://christian-4-ha.github.io/Alphabino/>

## Datenschutz

Namen, Fotos, Aufnahmen und Lernstände bleiben auf dem Gerät. Alphabino hat keinen Server für Daten und zählt nicht mit,
wer die App benutzt. Aus dem Internet lädt sie nur sich selbst und neue Versionen, und zwar von GitHub Pages. Wie bei
jeder Internetseite sieht der Anbieter dabei die Internetadresse des Geräts.

## Auf iPad und iPhone installieren

1. Die Adresse oben in **Safari** öffnen.
2. Auf **Teilen** tippen (Quadrat mit Pfeil nach oben). In manchen Versionen steckt es hinter „…“.
3. **Zum Home-Bildschirm** wählen. Eventuell die Liste nach oben schieben. Gibt es einen Schalter „Als Web-App öffnen“,
   bleibt er eingeschaltet.
4. Auf **Hinzufügen** tippen und Alphabino über das neue Symbol öffnen, beim ersten Mal mit Internet.

**Erst installieren, dann Kinder und Fotos anlegen:** Der Browser und die installierte App haben getrennte Daten. Was
schon im Browser angelegt ist, lässt sich mit einer Sicherung mitnehmen.

Die Laute der Buchstaben sind dabei. Unter „Einstellungen“ → „Buchstaben“ können Eltern sie anhören und durch eigene
Aufnahmen ersetzen. Wörter spricht Alphabino mit der Stimme des Geräts. Fehlt eine deutsche, steht unter
„Einstellungen“ → „Ton“, wie man sie lädt.

## Neue Versionen

Alphabino sucht nach einer neuen Version, sobald man es öffnet oder zu ihm zurückkehrt, und lädt sie im Hintergrund.
Aktiv wird sie erst beim nächsten Start, nie mitten im Spiel:

1. Alphabino mit Internet öffnen und etwa eine Minute warten.
2. Die App ganz schließen: vom unteren Rand nach oben wischen, kurz halten und Alphabino nach oben wegschieben. Auch
   offene Browser-Tabs mit Alphabino schließen.
3. Neu öffnen. Kinder, Fotos und Lernstände bleiben erhalten.

Welche Version läuft, steht unter „Einstellungen“ → „Über die App“. Ist es noch die alte, die Schritte einmal wiederholen.

## Sicherung

Wer das Symbol vom Home-Bildschirm löscht, löscht auch alle Daten. Unter „Einstellungen“ → „Sicherung“ entsteht eine
Datei mit allem, die man in „Dateien“ oder iCloud Drive ablegt oder per AirDrop auf ein anderes Gerät schickt. Beim
Wiederherstellen ersetzt sie alles, was auf dem Gerät ist. Auf einem neuen Gerät geht
das gleich im ersten Formular mit „Sicherung wiederherstellen“. Die Datei enthält Fotos und Stimmen und gehört nicht in fremde
Hände.

Jede Version lädt die Sicherungen aller früheren. **Vor dem Übertragen auf ein anderes Gerät erst alle Geräte auf dieselbe
Version bringen:** Eine ältere App übernimmt zwar Kinder, Fotos und Aufnahmen aus einer neueren Sicherung, aber nicht
alles andere. Version 1.1 vergisst zum Beispiel die Statistik und für welches Kind ein Bild ist, und wer danach dort sichert,
hat beides auch in der neuen Datei nicht mehr.

## Entwicklung

Nötig ist Node.js 22 (ab 22.22.2), 24 (ab 24.15) oder 26 und neuer.

| Befehl | Zweck |
|---|---|
| `npm ci` | Abhängigkeiten installieren |
| `npm run dev` | Entwicklungsserver, ohne Offline-Speicher |
| `npm test` | Tests der Logik und des Speichers |
| `npm run build` | Typen prüfen und nach `dist/` bauen |
| `npm run preview` | den gebauten Stand ansehen |
| `npm run e2e` | Abläufe im Browser; vorher einmal `npx playwright install chromium` |
| `E2E_WEBKIT=1 npm run e2e` | dasselbe zusätzlich mit WebKit, der Browserengine von Safari; vorher einmal `npx playwright install webkit` |
| `npm run freeze` | vor einer Veröffentlichung den Speicherstand der Version aus `package.json` einfrieren |
| `npm run pictures` | Bilder aus Noto Emoji neu schreiben |
| `npm run icons` | App-Symbole neu zeichnen |

Die mitgelieferten Laute liegen in `public/sounds/de` und entstanden von Hand mit
[`scripts/make-letter-sounds.py`](scripts/make-letter-sounds.py). Wer einen besseren hat, ersetzt die Datei unter gleichem
Namen.

GitHub Actions testet jeden Push und jeden Pull Request in Chromium und WebKit. Was auf `main` landet, wird nach den Tests
auf GitHub Pages veröffentlicht. Dafür muss im Repository unter „Settings“ → „Pages“ als Quelle „GitHub Actions“
eingestellt sein.

Was kein Test ersetzen kann, steht in der [Checkliste für echte Geräte](docs/geraete-checkliste.md). Entwurf und Plan
liegen in [`docs/superpowers`](docs/superpowers).

Was eine Version gespeichert oder gesichert hat, muss jede spätere vollständig laden. Dafür liegt von jeder veröffentlichten
Version ein Speicherstand in [`saved-states`](saved-states/README.md), der nie geändert wird und den die Tests laden.

Echte Fotos und Aufnahmen gehören nie ins Repository, auch nicht für Tests.

## Lizenzen von Bildern, Schrift und Lauten

- Die meisten Bilder sind [Noto Emoji](https://github.com/googlefonts/noto-emoji) von Google, Apache License 2.0. Einige
  sind für Alphabino gezeichnet. Näheres in [`public/licenses/noto-emoji.txt`](public/licenses/noto-emoji.txt).
- Die Schrift [Andika](https://software.sil.org/andika/) ist von SIL International, SIL Open Font License 1.1, siehe
  [`public/licenses/andika.txt`](public/licenses/andika.txt).
- Die Laute sind künstlich erzeugt: mit der Stimme „Thorsten“ aus dem Datensatz
  [Thorsten-Voice](https://github.com/thorstenMueller/Thorsten-Voice) von Thorsten Müller (CC0) und der Sprachsynthese
  Piper. Näheres in [`public/licenses/letter-sounds.txt`](public/licenses/letter-sounds.txt).

Alle Texte sind auch in der App unter „Über die App“ zu lesen.
