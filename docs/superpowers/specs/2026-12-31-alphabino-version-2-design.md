# Alphabino Version 2 – Entwurf

Ergänzt `2026-12-27-alphabino-design.md`. **[Du]** = vom Auftraggeber gewünscht, **[Vorschlag]** = Festlegung beim Entwurf, vorgestellt und angenommen; **[Bau]** = beim Bauen festgelegt.
Es wird in zwei Schritten ausgeliefert: 1.2 (Abschnitte 1–4), danach 2.0 (Abschnitt 5). Vorhandene Daten und alte Sicherungen bleiben immer nutzbar.

## 0. Der Speicherstand bleibt immer ladbar [Du]
Niemand soll Töne oder Bilder noch einmal hochladen müssen.
- Ein Update übernimmt Kinder, Fotos, Aufnahmen, Einstellungen und Lernstände, ohne dass jemand etwas tun muss.
- Eine Sicherungsdatei aus jeder früheren Version lässt sich in jeder späteren wiederherstellen.
- Dafür liegt je veröffentlichter Version (1.0, 1.1, 1.2, ...) eine eingefrorene Beispiel-Sicherung und ein Beispiel-Speicherstand bei den Tests. Diese Dateien werden nie angepasst; jede neue Version muss sie vollständig laden, Bilder und Töne Byte für Byte gleich.
- Scheitert eine Umstellung, bleibt der alte Stand unverändert.
- Verglichen wird jeder Lernstand vollständig, auch Zahlen je Tag, Serien und die zuletzt gefragten Buchstaben, und auch nach einem Umbau der Datenbank [Bau].
- Die App zeigt unter „Über die App“ ihre Version. Sie kommt aus `package.json`; ein Test verlangt zu dieser Version einen eingefrorenen Stand, damit beides nicht vergessen wird [Bau].
- Sicherungen in eine ältere App (geprüft mit 1.1 und 1.2 und einer Datei aus 2.0): Kinder, Fotos und Aufnahmen kommen vollständig an, ohne Fehlermeldung. 1.2 verliert nur die letzte Wahl zwischen „Frei“ und „Nachfahren“; Schreiblernstände hebt sie auf. 1.1 verliert Statistik und Sterne, die letzte Wahl „Gemischt“ und für wen ein Bild ist; dort gelten dann alle Bilder für alle Kinder, und nach dem Update fragt die App neu. Deshalb: vor dem Übertragen alle Geräte aktualisieren [Bau].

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
- Bei wenigen Buchstaben liegen weniger dazwischen: bei vier zwei andere, bei drei einer. So stehen immer mindestens zwei zur Wahl, und das Kind lernt nicht die Reihenfolge statt der Buchstaben. Nur bei zwei Buchstaben wechseln sie sich zwangsläufig ab [Bau].
- Kinder mit weniger als zehn eingeführten Buchstaben werden beim nächsten Start aufgefüllt [Bau].
- Nach zwei Fehlern in Folge kommt der sicherste Buchstabe: zuerst einer mit Stern, dann nach Stufe; bei gleicher Stufe entscheidet der Zufall. Die Fehler zählen über alle Schreibweisen [Bau]. Überfordern zehn Buchstaben ein Kind trotzdem, schalten Eltern Buchstaben aus.

## 3. Auswahl beim Start [Du]
- Nach dem Antippen des Modus wählt man: Groß, Klein, Beides, Gemischt. Die letzte Wahl des Kindes ist hervorgehoben.
- Vier große Karten zeigen ohne Lesen, worum es geht: A, a, A a und zwei Würfel, die sich abwechseln. Ein Tipp startet das Spiel, ohne Ton, damit es beim ersten Buchstaben still ist [Bau].
- Zurück führt aus der Auswahl und aus dem Spiel ins Menü; das Haus bedeutet überall dasselbe. Für eine andere Schreibweise tippt man dort den Modus wieder an [Bau].
- Wer im Spiel mit A und a umschaltet, ändert damit auch die letzte Wahl [Bau].
- Die Einstellung „Schreibweise“ auf der Seite des Kindes entfällt: Gewählt wird vor jedem Spiel, sie hätte nur noch die Hervorhebung geändert. Die Liste der Kinder nennt die letzte Wahl [Bau].
- Die Auswahl ist ein eigener Baustein. Der Schreibmodus kann davor eine zweite Frage („Frei“ oder „Nachfahren“) mit denselben Karten stellen [Bau].
- „Gemischt“ zeigt je Aufgabe entweder groß oder klein; dann fehlen die Knöpfe A und a. Sonst bleiben sie.
- Groß, Klein und Beides haben je einen eigenen Lernstand. Der bisherige gemeinsame Lernstand ist der Startwert für alle drei, damit kein Kind von vorn anfängt.
- Der alte Lernstand wird nicht umgeschrieben, sondern bleibt liegen. Jede Schreibweise beginnt mit ihm, sobald sie das erste Mal gespielt wird. Eine noch offene oder wieder geöffnete Version 1.1 findet ihn unverändert vor; was dort danach gespielt wird, zählt nur für Schreibweisen, die in 1.2 noch nicht gespielt wurden [Bau].
- „Gemischt“ hat keinen eigenen Lernstand. Es wählt unter allen Paaren aus Buchstabe und Form (groß, klein) mit denselben Regeln, sodass die schwächere Form öfter kommt [Bau].
- Die letzte Wahl „Gemischt“ steht in einem eigenen Feld (`isMixed`) neben der Schreibweise, weil „mixed“ in Version 1.0 etwas anderes hieß [Bau].

## 4. Statistik [Du]
- Je Kind, Modus und Schreibweise (Groß, Klein, Beides): gestapelte Balken je Buchstabe, richtig und falsch. Richtig heißt im ersten Versuch. „Beides“ zählt getrennt, weil unklar ist, welche Form das Kind erkannt hat. Aufgaben aus „Gemischt“ zählen bei der gezeigten Form.
- Wechselt man während einer Aufgabe mit A/a die Form, zählt die Form, die beim Antworten zu sehen ist [Bau]. Maßgeblich ist der erste Versuch, denn er entscheidet über richtig oder falsch [Bau].
- Nur gelöste Aufgaben zählen, am Tag der Lösung. Tag ist der Kalendertag, den das Gerät anzeigt. Tage werden nur verglichen, nie sortiert: Eine verstellte Uhr verschiebt höchstens Zahlen auf einen anderen Tag [Bau].
- Lernstand und Statistik einer Schreibweise liegen in einem Datensatz und werden zusammen gespeichert. Klappt das Speichern nicht, kommt die Antwort mit der nächsten nach [Bau].
- **Kann das Kind (★):** die letzten fünf Antworten richtig, verteilt auf mindestens zwei Kalendertage. Ein Fehler nimmt den Stern. Buchstaben mit Stern kommen nur noch selten zur Auffrischung.
- Der Stern bleibt, bis ein Fehler passiert, auch wenn die letzten fünf Antworten später alle auf einen Tag fallen. „Selten“ heißt: ein Viertel des sonstigen Gewichts. Die Regel „sicherer Buchstabe“ holt sie nicht zurück, nur nach zwei Fehlern in Folge kommen sie zur Ermutigung. Kann ein Kind fast alles, kommen sie öfter, weil es sonst zu wenige andere gibt [Bau].
- Gezählt wird je Tag, damit später Zeiträume möglich sind. Die Statistik beginnt mit dem Update bei null und ist Teil der Sicherung. „Lernstand zurücksetzen“ löscht auch sie, mit Hinweis, und zwar für alle Schreibweisen [Bau].
- Die Statistik ersetzt die Übersicht „Lernstand“ mit ihren Stufen. „Sicher“ (ab vier Punkten) und der Stern hätten sich widersprochen; jetzt gibt es eine Stelle und eine Aussage. Die Stufen steuern weiter die Auswahl der Buchstaben, zu sehen sind sie nicht mehr [Bau].
- Zu sehen sind alle aktiven und alle schon gefragten Buchstaben, darunter unter „Kommt noch“ die noch nicht eingeführten. Zuerst erscheint die Schreibweise der letzten Wahl; gibt es dort nichts, eine gespielte [Bau].
- Alle Balken haben denselben Maßstab. Ist einer mehr als dreimal so lang wie der mittlere (und steht für mehr als 20 Antworten), wird er gekürzt und bekommt eine Kerbe, damit die anderen lesbar bleiben. Die Zahlen stehen immer daneben [Bau].
- Wer vor 1.2 gespielt hat, liest dort, dass nichts verloren ist, aber noch nichts gezählt wurde [Bau].
- Zu finden bei den geschützten Einstellungen auf der Seite des Kindes. Richtig und falsch sind auch ohne Farbe zu unterscheiden; Zahlen sind ablesbar.

## 5. Buchstaben schreiben (2.0) [Du]
- Aufbau wie Modus 1: links das Bild, rechts in derselben Größe das Schreibfeld mit Schreiblinien. Das Kind schreibt mit dem Finger den Anfangsbuchstaben.
- Vor dem Start: „Frei“ oder „Nachfahren“ und die Schreibweise (Groß, Klein, Beides, Gemischt). Bei „Beides“ schreibt das Kind beide Formen nebeneinander.
- **Nachfahren:** Der Buchstabe steht gestrichelt da, mit Startpunkt und Pfeilen.
- **Frei:** leeres Feld. Ist der Buchstabe richtig, erkennt die App das von selbst, ohne „Fertig“ **[Du]**, sobald das Kind kurz absetzt. Eine unfertige Form wertet sie nie von selbst als falsch. Mit „Fertig“ sagt das Kind, dass es fertig ist; stimmt die Form nicht, erscheint der gestrichelte Buchstabe als Hilfe, und die Aufgabe zählt als falsch.
- Gewertet wird nur die Form, großzügig; Richtung und Reihenfolge der Striche zählen nicht **[Du]**.
- „Radieren“ leert das Feld. Lautsprecher und „Nächster“ wie in Modus 1.
- Statistik und Lernstand getrennt nach Frei/Nachfahren und nach Schreibweise.
- Zuerst fragt der Modus „Frei“ oder „Nachfahren“, dann nach der Schreibweise. Die letzte Wahl ist je Kind hervorgehoben. Die Variante steht im Feld `writingVariant` beim Kind und in der Sicherung; es fehlt, solange das Kind noch nicht gewählt hat. Die Schreibweise gilt für beide Modi gemeinsam [Bau].
- **Groß oder klein:** Ein gelber Streifen zwischen den Schreiblinien zeigt, wie hoch der Buchstabe wird: hoch für groß, niedrig für klein, bei „Beides“ links hoch und rechts niedrig. Dazu stehen unter dem Feld immer „A“ und „a“, das verlangte kräftig, das andere blass. Beides sieht bei jedem Buchstaben gleich aus und verrät ihn nicht, auch nicht durch Ober- und Unterlängen [Bau].
- Ein einzelner Buchstabe steht größer im Feld als in Modus 1, damit ein Finger Platz hat; das Feld selbst ist gleich groß [Bau].
- **Pause:** Die App sieht 1 Sekunde nach dem Absetzen nach. Kann ein richtiger Buchstabe noch weitergehen (I bekommt Querstriche, C wird G, F wird E, oder es fehlen übliche Striche), wartet sie 1,8 Sekunden. Beim Nachfahren reichen 0,4 Sekunden, weil dort alle Striche bedeckt sein müssen [Bau].
- **„Fertig“:** Leeres Feld: Der Knopf wackelt nur. Unfertig: Ein Stift winkt, einmal je Aufgabe ohne Folgen. Richtiger Buchstabe in der falschen Größe: Der Streifen leuchtet, das Feld wird leer, ebenfalls einmal ohne Folgen. Beim zweiten Mal und bei einem anderen Buchstaben kommt die gestrichelte Hilfe, und die Aufgabe zählt als falsch. Es gibt keinen Ton dazu [Bau].
- Der Stift ist groß und steht mit der Spitze dort, wo das Kind aufgehört hat; die Schrift blinkt dazu. Schreibt es weiter, verschwindet er. Nochmal „Fertig“ ohne neuen Strich wiederholt nur den Hinweis [Bau].
- **Nachfahren:** Startpunkt und Pfeile zeigt nur der nächste offene Strich. Falsch zählt die Aufgabe nur, wenn das Kind bei etwas deutlich anderem „Fertig“ sagt oder dreimal vergeblich. Unfertiges „Fertig“ und „Radieren“ zählen nicht [Bau].
- Niemand bleibt hängen: Nach dem dritten vergeblichen „Fertig“ an den gestrichelten Linien zeigt die App den Buchstaben, und es geht weiter; das zählt als falsch [Bau].
- Nach der Lösung bleibt die Schrift des Kindes blass hinter dem Musterbuchstaben stehen. Tippen auf den Buchstaben sagt den Laut, der Pfeil unter dem Bild zeigt weitere Bilder [Bau].
- „Nächster“ erscheint, wo „Fertig“ war, und nimmt erst nach 1,2 Sekunden Tipps an, damit ein später Tipp auf „Fertig“ das Lob nicht überspringt. In Modus 1 liegt der Pfeil nicht unter den Bildern, dort ist das nicht nötig [Bau].
- Es schreibt immer nur ein Finger. Wer nur aufliegt, schreibt nicht; ein Stift geht der Hand vor, und vier Sekunden nach dem Stift zählen Berührungen nicht. Bricht das System einen Strich ab, verschwindet er ganz [Bau].
- Rutscht eine Hand beim Auflegen ein Stück und liegt dann still, übernimmt der Finger, sobald er deutlich mehr geschrieben hat; die Spur der Hand verschwindet. Eine sehr große Auflage darf dabei weiter rutschen. Ein Tipp oder kurzes Wischen daneben nimmt keinen begonnenen Strich weg. Ist ein Strich fertig, hinterlässt alles, was noch aufliegt, keine Spur mehr, bis es neu aufsetzt; so stört es nicht, wenn die Hand weiterrückt oder weggezogen wird. Im Zweifel bleibt beides stehen. Die Knöpfe gehen auch, während die Hand noch aufliegt [Bau].
- Ein A braucht etwas zwischen den Beinen, egal wie wackelig diese sind; die Höhe des Querstrichs ist frei [Bau].
- **Statistik für beide Modi:** Über demselben Diagramm stehen zwei Reihen: zuerst die Übung („Lernen“, „Frei schreiben“, „Nachfahren“), darunter die Schreibweise. Zuerst erscheint die Übung mit den neuesten Antworten; bei gleichem Tag die, in der an diesem Tag mehr gelöst wurde. Nur dafür werden Tage der Größe nach verglichen; eine verstellte Uhr zeigt höchstens zuerst eine andere Übung [Bau].
- Beim Wechsel der Übung bleibt die Schreibweise, sofern es dort etwas zu sehen gibt, sonst erscheint eine gespielte [Bau].
- Das Diagramm sagt überall „richtig“ und „falsch“; darunter steht, was das bei der Übung heißt: frei, dass das Kind Hilfe gebraucht hat; beim Nachfahren, dass etwas anderes dastand oder es dreimal nicht gepasst hat. Sterne gelten je Übung und Schreibweise: Erkennen ist nicht Schreiben [Bau].
- **„Lernstand zurücksetzen“** gilt für alle Übungen auf einmal, in einem Schritt. Eine Auswahl wäre eine Frage mehr für etwas Seltenes; das Fenster nennt genau, was gelöscht wird und was bleibt [Bau].
