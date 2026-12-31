# Alphabino – Entwurf

Stand: 27.12.2026, Version 1.1 · Status: freigegeben am 27.12.2026, für 1.1 nach dem ersten Ausprobieren geändert

Kennzeichnung: **[Du]** = von dir festgelegt oder bestätigt. **[Vorschlag]** = meine Entscheidung, bitte beim Lesen prüfen.

## 1. Worum es geht

Alphabino hilft Kindern, Buchstaben zu lernen, als erster Schritt zum Lesen. Kinder verbinden Buchstaben mit vertrauten Bildern und Menschen: Wer Opa Willi kennt, kennt das W. Die App merkt sich, was ein Kind schon kann, übt Schwieriges öfter und sorgt regelmäßig für Erfolge.

**Gelungen ist es, wenn** ein Kind, das noch nicht lesen kann, allein üben kann und gern wiederkommt.

## 2. Umfang

**Version 1**
- Profile für mehrere Kinder
- Menü mit dem Modus „Buchstaben lernen“
- Geschützte Einstellungen mit eigenen Bildern und Aufnahmen
- Smarte Auswahl der Buchstaben je Kind
- Deutsch, Buchstaben A bis Z

**Später**
- Modus 2 „Buchstaben malen“: Bild rechts, das Kind malt links den Buchstaben. Erst ohne Hilfe, dann mit gestrichelter Linie. Bekommt einen eigenen Entwurf.
- Ä, Ö, Ü
- Englisch als eigener Satz aus Wörtern, Bildern und Lauten
- App Store

**Das soll nicht passieren**
- Werbung, Kosten, Tracking oder Internetpflicht beim Üben
- Das Kind muss lesen können, um die App zu bedienen
- Fehler fühlen sich wie eine Strafe an
- Fotos oder Aufnahmen verlassen ungefragt das Gerät

## 3. Umsetzungsweg

| Weg | Abwägung |
|---|---|
| **A: Web-App auf dem Home-Bildschirm – gewählt [Du]** | Kostenlos, kein Mac, offline nutzbar. Löscht man das App-Symbol, sind die Daten weg, deshalb gibt es eine Sicherung. |
| B: sofort als Apple-App verpackt | Braucht Mac und praktisch das 99-€-Konto. Bleibt für den App Store offen. |
| C: reine Apple-App | Gleiche Hürden, mehr Aufwand. |

Alphabino ist ein eigenständiges Projekt und übernimmt nichts aus der Mal-App **[Du]**.

## 4. Bildschirme

### 4.1 Profile
Beim Start wählt das Kind sein Profil an Bild und Name. Neue Profile legen Eltern in den Einstellungen an. Profilbild: Foto oder Tierbild **[Vorschlag]**.

### 4.2 Menü
Große Kacheln für die Modi, dazu Einstellungen und Profilwechsel. In Version 1 erscheint nur „Buchstaben lernen“. Beim Antippen eines Modus sagt die App den Namen **[Vorschlag]**.

### 4.3 Buchstaben lernen

```
 ┌───────────────────────┐   ┌────────┐ ┌────────┐
 │                       │   │ Giraffe│ │  Hund  │
 │        G  g           │   └────────┘ └────────┘
 │                       │   ┌────────┐ ┌────────┐
 │                       │   │  Dino  │ │ Pferd  │
 └───────────────────────┘   └────────┘ └────────┘
     [A] [Ton] [a]                [Ton]
```

Nach der richtigen Antwort:

```
 ┌───────────────────────┐   ┌───────────────────┐
 │        G  g           │   │      Giraffe      │
 │                       │   │      (groß)       │
 └───────────────────────┘   └───────────────────┘
     [A] [Ton] [a]           [Ton] [Pfeil] [Nächster]
```

**Aufgabe**
- Links steht der Buchstabe groß, klein oder beides, immer derselbe Buchstabe **[Du]**. Was zu sehen ist, wählt man seit 1.2 vor dem Spiel und im Spiel mit den Knöpfen A und a; es gilt je Kind. Standard: beides **[Du]**.
- Die Buchstaben stehen auf vier Schreiblinien wie in der Grundschule, alle im gleichen Maßstab: Ein c ist niedriger als ein C, ein g reicht unter die Grundlinie. Das kleine l hat unten einen Bogen nach rechts, damit es nicht wie ein großes I aussieht **[Du]**. Andika enthält in den ausgelieferten Dateien kein solches l, deshalb ist es ein eigener Pfad aus dem Stamm des l und dem Fuß des t.
- Rechts stehen vier Bilder, genau eines passt. Die Reihenfolge wechselt.
- Das passende Bild ist immer das Standardbild des Buchstabens **[Du]**. Die drei anderen sind Standardbilder anderer Buchstaben **[Vorschlag]**.
- Buchstaben, die gleich klingen können, stehen nie als falsche Antwort daneben: F/V/W, C/K/Q, J/Y **[Vorschlag]**.
- Ein Bild ist auch dann keine falsche Antwort, wenn sein Wort mit dem gefragten Buchstaben beginnt („Opa Willi“ unter W bei O) oder Kinder es oft so nennen (Karotte/Möhre bei M). Dann springt ein anderes Bild desselben Buchstabens ein.
- Ein neuer Buchstabe erscheint ohne Ton, weil er sonst die Lösung verrät **[Du]**.

**Richtig:** Das Bild wird groß, die App sagt das Wort, dazu eine kurze Freude-Animation. Pfeil und „Nächster“ erscheinen.

**Falsch [Du]:** Das Bild wackelt, die App sagt dessen Namen, das Kind probiert weiter. Nur der erste Versuch zählt als gekonnt.

**Knöpfe**
- *Ton links:* spielt den Buchstaben ab, ebenso ein Tippen auf die Buchstabenkarte.
- *A und a:* schalten große und kleine Buchstaben an und aus, sofort und ohne Ton, auch nach der Lösung. Mindestens einer bleibt an; der letzte wackelt nur **[Du]**.
- *Großes Bild:* sagt nach der Lösung sein Wort noch einmal **[Du]**.
- *Ton rechts:* sagt nach der Lösung das große Bild. Vor der Lösung nennt er alle vier Bilder nacheinander und hebt sie dabei hervor **[Vorschlag]**.
- *Pfeil:* zeigt weitere Bilder zum selben Buchstaben, am Ende wieder von vorn. Gibt es nur ein Bild, fehlt er. Er erscheint erst nach der Lösung **[Vorschlag]**, weil er sie sonst verraten würde.
- *Nächster:* neuer Buchstabe.

**Format:** Querformat auf iPad und iPhone, im Hochformat erscheint ein Dreh-Hinweis als Bild. Schrift: klare Druckbuchstaben, bei denen großes I und kleines l unterscheidbar sind **[Vorschlag]**.

### 4.4 Einstellungen
Schutz: eine Rechenaufgabe wie 7 × 8, damit niemand eine PIN vergessen kann **[Vorschlag]**.

- **Kinder:** anlegen, ändern, löschen; Statistik ansehen und Lernstand zurücksetzen; aktive Buchstaben. Die Schreibweise wählt man seit 1.2 vor dem Spiel.
- **Buchstaben:** je Buchstabe das Standardbild festlegen, eigene Fotos mit Wort hinzufügen, Bilder ausblenden, Wörter und Laut selbst aufnehmen.
- **Ton:** Laut oder Buchstabenname.
- **Sicherung:** alles in eine Datei speichern und wiederherstellen, auch zum Übertragen zwischen iPad und iPhone. Ohne Kinder geht das Wiederherstellen direkt aus dem ersten Formular. Die Geräte gleichen sich nicht automatisch ab.
- **Über die App:** Lizenzhinweise.

Eigene Bilder gelten seit 1.2 für ausgewählte Kinder oder für alle **[Du]**, vorher immer für alle; Einzelheiten im Entwurf zu Version 2, Abschnitt 1. Das Standardbild lässt sich je Kind abweichend festlegen **[Vorschlag]**. Beginnt das Wort eines eigenen Bildes nicht mit dem Buchstaben, warnt die App, lässt es aber zu.

## 5. Ton

- Die Gerätestimme spricht alle Wörter. Eine eigene Aufnahme ersetzt sie je Bild **[Du]**.
- Standard für Buchstaben ist der Laut. 26 Laute liegen der App bei; wer mag, ersetzt sie durch eigene Aufnahmen **[Du]**. Reihenfolge: eigene Aufnahme, mitgelieferter Laut, und nur wenn beides nicht geht, der Name mit der Gerätestimme. Die Einstellung „Buchstabenname“ nutzt immer die Gerätestimme.
- Die mitgelieferten Laute sind mit der freien Stimme „Thorsten“ (CC0) und Piper erzeugt, siehe `scripts/make-letter-sounds.py`. Sie werden vollständig geladen und aus dem Speicher abgespielt, weil Safari Töne in Teilen anfordert, die der Offline-Speicher nicht liefern kann.
- Fehlt eine deutsche Stimme auf dem Gerät, zeigt die App in den Einstellungen, wie man sie lädt.

## 6. Smarte Auswahl [Vorschlag]

Je Kind und Buchstabe gibt es einen Lernstand von 0 (neu) bis 5 (sicher).
- Richtig im ersten Versuch: +1. Sonst: −1. Er fällt nie unter 0.
- Seit 1.2 gelten zehn statt sechs Buchstaben, mindestens drei andere zwischen zwei gleichen und ein Lernstand je Schreibweise: siehe Entwurf für Version 2, Abschnitte 2 bis 4.
- **Start (bis 1.1):** sechs Buchstaben. Sind mindestens vier davon auf Stufe 3 oder höher, kommt der nächste dazu.
- **Reihenfolge der Einführung:** M, A, L, O, S, I, danach häufige vor seltenen. Buchstaben mit eigenem Bild kommen zuerst, weil sie dem Kind am nächsten sind.
- **Auswahl:** Unsichere Buchstaben kommen öfter. Mindestens jede vierte Aufgabe ist ein Buchstabe ab Stufe 4, sobald es einen gibt.
- **Bei Frust:** Nach zwei Fehlversuchen in Folge kommt als Nächstes der sicherste Buchstabe.
- Derselbe Buchstabe kommt nie zweimal direkt hintereinander.
- Lange nicht gezeigte sichere Buchstaben werden wieder aufgefrischt.
- Jeder künftige Modus nutzt dieselbe Logik **[Du]**, führt aber einen eigenen Lernstand: Erkennen und Schreiben sind verschiedene Fähigkeiten.

## 7. Bilder

Stil: Google Noto Emoji **[Du]**, frei nutzbar unter der Apache-2.0-Lizenz mit beigelegtem Lizenztext. Alle Bilder liegen in der App.

Das erste Wort ist das Standardbild. Mit * markierte Bilder fehlen im Set und werden passend gezeichnet.

| | Bilder | | Bilder |
|---|---|---|---|
| A | Affe, Ananas, Apfel, Ameise | N | Nashorn, Nase, Nest, Nuss |
| B | Bär, Banane, Ball, Baum, Biene | O | Otter, Ohr, Orange, Oktopus, Olive |
| C | Clown, Computer, Cowboy | P | Pinguin, Papagei, Pizza, Pilz |
| D | Dino, Delfin, Drache, Dose | Q | Qualle |
| E | Elefant, Ente, Esel, Erdbeere | R | Rakete, Roboter, Regenbogen, Ring, Rose |
| F | Fisch, Frosch, Fuchs, Feuer, Flugzeug | S | Sonne, Seehund, Salat, Sofa |
| G | Giraffe, Gorilla, Gitarre, Gans, Gurke | T | Tiger, Tomate, Traktor, Tasse, Trommel |
| H | Hund, Hase, Haus, Hahn, Hammer, Herz | U | Uhr, Uhu, U-Boot*, Unterhose |
| I | Igel, Insel, Iglu* | V | Vogel |
| J | Jojo, Jacke* | W | Wal, Wolf, Wolke, Wurm |
| K | Katze, Kuh, Krokodil, Käse, Karotte | X | Xylophon* |
| L | Löwe, Lama, Lampe, Lolli | Y | Yak*, Yoga |
| M | Maus, Mond, Melone, Motorrad | Z | Zebra, Zitrone, Zug, Zahn, Zwiebel, Zelt |

Wörter mit Sch, St, Sp, Ch, Ei, Eu, Au oder Pf am Anfang fehlen absichtlich, weil der Buchstabe dort anders klingt. „Pferd“ erscheint daher nicht unter P.

## 8. Technik [Vorschlag]

- TypeScript-Web-App ohne großes Framework, installierbar und offline nutzbar.
- Speicherung nur auf dem Gerät (IndexedDB). Fotos werden beim Import verkleinert.
- Modi sind eigenständige Bausteine. Wörter, Bilder und Laute liegen je Sprache getrennt vom Programm.
- Code und mitgelieferte Bilder dürfen öffentlich liegen, eigene Fotos und Aufnahmen gelangen nie ins Projekt.
- Profile und Sicherungen aus Version 1.0 mit der Schreibweise „gemischt“ werden als „beides“ gelesen.
- Tests: Lernlogik und Speicherung automatisch, Abläufe im Browser in iPad- und iPhone-Größe. Stimme, Mikrofon und Installation prüfst du kurz auf echten Geräten.

## 9. Dem Umsetzenden überlassen

Farben, Animationen, Klänge, genaue Gewichtung der Auswahl, Dateiformat der Sicherung und Projektstruktur.
