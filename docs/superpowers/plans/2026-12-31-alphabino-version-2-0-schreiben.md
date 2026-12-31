# Alphabino 2.0 – Buchstaben schreiben, Umsetzungsplan

Entwurf: `docs/superpowers/specs/2026-12-31-alphabino-version-2-design.md`, Abschnitte 0 und 5. Voraussetzung: 1.2 ist fertig.

## Global Constraints
Es gelten die Global Constraints der Pläne zu 1.0 und 1.2. Zusätzlich:
- **Großzügig zu Kindern, ehrlich beim Buchstaben:** Zittrige, schiefe, zu große, zu kleine oder verrutschte Buchstaben zählen. Ein anderer Buchstabe oder Gekritzel zählt nicht.
- Richtung, Reihenfolge und Zahl der Striche zählen nie.
- Von selbst wertet die App nur „richtig“, nie „falsch“.
- Alles rechnet auf dem Gerät, ohne Netz und ohne neue Laufzeit-Bibliothek. Eine Prüfung dauert auf einem älteren iPad unter 50 ms.
- Schreiben darf weder scrollen, zoomen, Text markieren noch „Zurück“ auslösen. Ein aufgelegter Handballen oder zweiter Finger stört nicht. Der Apple Pencil funktioniert auch.

### Task W1: Buchstabenformen und Erkennung
Ohne Oberfläche.
- 52 Formen (A–Z, a–z) als Striche auf den vier Schreiblinien, passend zur gezeigten Schrift samt l mit Bogen; mit sinnvoller Strichfolge, Startpunkt und Richtung nach deutscher Druckschrift.
- Zulässige andere Formen je Buchstabe, wo Kinder sie üblicherweise lernen (z. B. a und g, I mit und ohne Querstriche, t, M, W, Z mit Querstrich, u mit und ohne Strich).
- Erkennung: Striche hinein, heraus: passt zum erwarteten Buchstaben, noch unfertig, oder passt nicht; dazu „richtiger Buchstabe, aber groß statt klein“.
- Gleiche Formen (C/c, O/o, S/s, V/v, W/w, X/x, Z/z, dazu K/k, P/p, U/u) unterscheidet nur die Größe zu den Linien, und zwar nachsichtig.
- Messung mit künstlich verformter Kinderschrift (verschoben, skaliert, gedreht, gezittert, Lücken, Überstände, andere Strichfolge) für alle Buchstaben gegen alle: Zielwerte mindestens 95 % richtig erkannt bei mittlerer Verformung, höchstens 3 % falsche Annahme eines anderen Buchstabens. Verwechslungen einzeln auflisten.

### Task W2: Schreibfeld und Spiel
- Modus „Buchstaben schreiben“: links Bild (Tippen oder Lautsprecher sagt das Wort), rechts das Schreibfeld in der Größe der heutigen Buchstabenkarte.
- Das Kind sieht, ob groß oder klein verlangt ist, ohne dass der Buchstabe verraten wird.
- Frei: automatische Erkennung nach kurzem Absetzen, „Fertig“, Hilfe durch den gestrichelten Buchstaben, dann zählt die Aufgabe als falsch. Nachfahren: gestrichelt mit Startpunkt und Pfeilen.
- „Radieren“, Freude-Animation, „Nächster“. Kein Ton beim Erscheinen.
- Ton nach der Lösung: Laut und Wort auf Tippen, das Wort einmal wie in Modus 1.

### Task W3: Auswahl, Statistik, Sicherung
- Auswahl vor dem Start: Frei oder Nachfahren, dazu Groß, Klein, Beides, Gemischt.
- Statistik und Lernstand getrennt nach Variante und Schreibweise; Umschalten auf der Seite des Kindes.
- Sicherung, eingefrorener Speicherstand, Geräte-Checkliste, README.

Nach jeder Aufgabe eine unabhängige Prüfung, am Ende eine Gesamtprüfung.
