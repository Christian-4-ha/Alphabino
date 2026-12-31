# Alphabino 1.2 – Umsetzungsplan

Entwurf: `docs/superpowers/specs/2026-12-31-alphabino-version-2-design.md`, Abschnitte 1–4.

## Global Constraints
Es gelten die Global Constraints aus `2026-12-27-alphabino-version-1.md`. Zusätzlich:
- Die App ist bei einer Familie im Einsatz. Daten aus 1.0 und 1.1 und Sicherungen daraus müssen ohne Verlust weiter funktionieren; ein noch offener alter Tab darf nichts zerstören.
- Sicherungen aus 1.2 bleiben in 1.2 vollständig wiederherstellbar; der Export prüft sich weiterhin mit den Regeln des Imports.
- Bedienflächen mindestens 64 px (Kinder), Layout bei 1080x810, 844x390 mit Aussparung und 667x375.

### Task 1: Eigene Bilder je Kind
Abschnitt 1. Speicher (`pictures`, `library`, `profiles`, `backup-format`), Formular, Seite des Bildes, Liste, einmalige Zuordnung.

### Task 2: Lernstand je Schreibweise, Abwechslung, Statistikdaten
Abschnitte 2 und 4 (Daten und Regeln) ohne Oberfläche: `learning/*`, `storage/progress`, Sicherung, Übernahme des alten Lernstands.

### Task 3: Auswahl beim Start und Statistik
Abschnitte 3 und 4 (Oberfläche): Startseite des Modus, „Gemischt“, Balkendiagramm je Kind.

### Task 4: Eingefrorene Speicherstände
Abschnitt 0. Beispieldaten, erzeugt mit dem echten Code der Versionen 1.0 (866a238) und 1.1 (95a9d29), und Tests, die sie in der aktuellen Version laden. Vor der Veröffentlichung kommt der Stand 1.2 dazu.
