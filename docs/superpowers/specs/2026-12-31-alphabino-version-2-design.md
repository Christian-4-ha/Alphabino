# Alphabino Version 2 – Entwurf

Ergänzt `2026-12-27-alphabino-design.md`. **[Du]** = vom Auftraggeber gewünscht, **[Vorschlag]** = Festlegung beim Entwurf, vorgestellt und angenommen; **[Bau]** = beim Bauen festgelegt.
Es wird in zwei Schritten ausgeliefert: 1.2 (Abschnitte 1–4), danach 2.0 (Abschnitt 5). Vorhandene Daten und alte Sicherungen bleiben immer nutzbar.

## 0. Der Speicherstand bleibt immer ladbar [Du]
Niemand soll Töne oder Bilder noch einmal hochladen müssen.
- Ein Update übernimmt Kinder, Fotos, Aufnahmen, Einstellungen und Lernstände, ohne dass jemand etwas tun muss.
- Eine Sicherungsdatei aus jeder früheren Version lässt sich in jeder späteren wiederherstellen.
- Dafür liegt je veröffentlichter Version (1.0, 1.1, 1.2, ...) eine eingefrorene Beispiel-Sicherung und ein Beispiel-Speicherstand bei den Tests. Diese Dateien werden nie angepasst; jede neue Version muss sie vollständig laden, Bilder und Töne Byte für Byte gleich.
- Scheitert eine Umstellung, bleibt der alte Stand unverändert.

## 1. Eigene Bilder je Kind [Du]
Bisher galten eigene Bilder für alle Kinder. Künftig gehört jedes eigene Bild zu ausgewählten Kindern oder zu allen.
- Beim Anlegen fragt das Formular „Für wen?“: jedes Kind einzeln oder „Alle Kinder“. Bei nur einem Kind ist es vorgewählt, bei mehreren muss man wählen. Später änderbar auf der Seite des Bildes.
- „Alle Kinder“ schließt später angelegte Kinder ein.
- „Als Standardbild nehmen“ gilt nur für die Kinder, für die das Bild ist. So kann jedes Kind bei L sein eigenes Foto haben.
- Ein neues Standardbild für alle Kinder ersetzt auch das eigene Standardbild einzelner Kinder; die App sagt vorher, bei wem [Bau].
- Ändert man, für wen ein Bild ist, bleibt es Standardbild bei den Kindern, die es behalten. Für neue Kinder wird es das nur, wenn es vorher bei allen seinen Kindern Standardbild war und niemand ein anderes gewählt hat [Bau].
- Sieht ein Kind zu einem Buchstaben sonst kein Bild, erscheint bei ihm das erste mitgelieferte, auch wenn es ausgeblendet ist [Bau].
- Vorhandene eigene Bilder gelten weiter für alle, bis man sie zuordnet. Gibt es mehrere Kinder und nicht zugeordnete alte Bilder, bietet „Buchstaben“ einmalig an, alle auf einmal zuzuordnen.
- Wird ein Kind gelöscht, bleiben seine Bilder erhalten, auch wenn sie dann zu keinem Kind gehören; das steht dabei.
- Aufnahmen von Lauten und Wörtern sowie ausgeblendete mitgelieferte Bilder gelten weiter für alle Kinder.

## 2. Mehr Abwechslung [Du]
- Start mit zehn statt sechs Buchstaben; sind sieben der letzten zehn auf Stufe 3 oder höher, kommt der nächste dazu.
- Zwischen zwei gleichen Buchstaben liegen mindestens drei andere, sofern genug Buchstaben eingeschaltet sind. Das gilt auch für die Regeln „sicherer Buchstabe“ und „nach zwei Fehlern“ und über Groß/Klein hinweg.

## 3. Auswahl beim Start [Du]
- Nach dem Antippen des Modus wählt man: Groß, Klein, Beides, Gemischt. Die letzte Wahl des Kindes ist hervorgehoben.
- „Gemischt“ zeigt je Aufgabe entweder groß oder klein; dann fehlen die Knöpfe A und a. Sonst bleiben sie.
- Groß, Klein und Beides haben je einen eigenen Lernstand. Der bisherige gemeinsame Lernstand ist der Startwert für alle drei, damit kein Kind von vorn anfängt.

## 4. Statistik [Du]
- Je Kind, Modus und Schreibweise (Groß, Klein, Beides): gestapelte Balken je Buchstabe, richtig und falsch. Richtig heißt im ersten Versuch. „Beides“ zählt getrennt, weil unklar ist, welche Form das Kind erkannt hat. Aufgaben aus „Gemischt“ zählen bei der gezeigten Form.
- Wechselt man während einer Aufgabe mit A/a die Form, zählt die Form, die beim Antworten zu sehen ist [Bau].
- **Kann das Kind (★):** die letzten fünf Antworten richtig, verteilt auf mindestens zwei Kalendertage. Ein Fehler nimmt den Stern. Buchstaben mit Stern kommen nur noch selten zur Auffrischung.
- Gezählt wird je Tag, damit später Zeiträume möglich sind. Die Statistik beginnt mit dem Update bei null und ist Teil der Sicherung. „Lernstand zurücksetzen“ löscht auch sie, mit Hinweis.
- Zu finden bei den geschützten Einstellungen auf der Seite des Kindes. Richtig und falsch sind auch ohne Farbe zu unterscheiden; Zahlen sind ablesbar.

## 5. Buchstaben schreiben (2.0) [Du]
- Aufbau wie Modus 1: links das Bild, rechts in derselben Größe das Schreibfeld mit Schreiblinien. Das Kind schreibt mit dem Finger den Anfangsbuchstaben.
- Vor dem Start: „Frei“ oder „Nachfahren“ und die Schreibweise (Groß, Klein, Beides, Gemischt). Bei „Beides“ schreibt das Kind beide Formen nebeneinander.
- **Nachfahren:** Der Buchstabe steht gestrichelt da, mit Startpunkt und Pfeilen.
- **Frei:** leeres Feld. Ist der Buchstabe richtig, erkennt die App das von selbst, ohne „Fertig“ **[Du]**, sobald das Kind kurz absetzt. Eine unfertige Form wertet sie nie von selbst als falsch. Mit „Fertig“ sagt das Kind, dass es fertig ist; stimmt die Form nicht, erscheint der gestrichelte Buchstabe als Hilfe, und die Aufgabe zählt als falsch.
- Gewertet wird nur die Form, großzügig; Richtung und Reihenfolge der Striche zählen nicht **[Du]**.
- „Radieren“ leert das Feld. Lautsprecher und „Nächster“ wie in Modus 1.
- Statistik und Lernstand getrennt nach Frei/Nachfahren und nach Schreibweise.
- Vor dem Bau bekommt dieser Abschnitt einen eigenen Plan.
