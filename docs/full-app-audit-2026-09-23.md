# ZAYMAX – erneute Gesamtprüfung nach den QoL-Ergänzungen

Stand: 23. September 2026. Lokale Fehlerkorrekturen; kein EAS-Build,
TestFlight-Upload, Git-Push oder öffentlicher Release in dieser Prüfrunde.
Die bereits vorhandenen Änderungen im Arbeitsverzeichnis bleiben erhalten.

## Korrigierte Fehler

### Training und Datenintegrität

- Sperren, Löschen und Editor-Speichern arbeiten gezielt auf dem aktuellen,
  serialisierten Speicherstand. Ein alter Bildschirm-Snapshot kann nicht mehr
  zwischenzeitlich angelegte Workout-Kopien oder andere Pläne überschreiben.
- Trainingsabschlüsse prüfen die aktuelle Session-Identität und ergänzen nur den
  betroffenen Plan und Verlaufseintrag. Neuere Vorlagen, Historie, Sperrzustände
  und unbekannte Felder anderer Altbestände bleiben erhalten. Rollback bleibt aktiv.
- Sehr schnelle Eingabe → Speichern bzw. Blur im Editor verliert keine letzten
  Namen oder Satzänderungen mehr. Mehrere schnell bearbeitete Satzzeilen werden
  unabhängig aktualisiert.
- Ein angehakter Satz mit 0 Wiederholungen kann keinen falschen Gewichtsrekord
  und keine 0-Wiederholungs-Vorlage mehr erzeugen. Vor Abschluss erscheint eine
  Korrekturmeldung. Felder dürfen während der Eingabe weiterhin leer sein;
  übersprungene Übungen werden nicht nachträglich eingeschränkt.
- Home verwirft alte Lade-/Mutationsergebnisse nach Navigation oder Datenersatz.
  Fehlgeschlagene Lesezugriffe erhalten einen Wiederholen-Button statt einer
  irreführenden Meldung über eine leere Bibliothek. Bereits geladene Pläne bleiben
  bei einem gewöhnlichen Refresh-Fehler sichtbar.

### Health, Profil und Tagebuch

- Reset/Import leert den alten Health-Snapshot auch im Hintergrundtab und beendet
  einen noch laufenden Pull-to-refresh-Indikator. Verspätete Antworten werden ignoriert.
- Nach Datenersatz werden alte Profilwerte, Notizen und Trainingstage nicht während
  eines langsamen erneuten Ladevorgangs eingeblendet.
- Schreibende Journal-Aktionen lesen den Bestand streng: beschädigtes JSON,
  ungültige Einträge oder doppelte IDs werden nicht als leere/teilweise Liste
  zurückgeschrieben. Ein fehlgeschlagener Save erhält den eingegebenen Entwurf.
- Das Entfernen alter Sperrbildschirm-Mitteilungen versucht beide OS-Listen auch
  bei einem einzelnen Abfragefehler und meldet Teilfehler an die vorhandene Warnung.
- Bewusst unverändert: Ein vollständiger Backup-Import übernimmt keine fremden
  Health-Verbindungsmarker und setzt die lokale Verbindung zurück. Health wird
  danach erneut ausdrücklich verbunden. Gesundheitsdaten gehören nicht ins Backup.

### Start, Sprache und Feedback

- Ein langsamer/ausbleibender Speicherzugriff oder Animationsabschluss lässt die
  schwarze Startüberlagerung nicht dauerhaft stehen. Das bestehende Intro-Budget
  wird nicht durch den Ladevorgang verlängert.
- Auch ein hängender Sprach-Read blockiert die komplette Navigation nicht unbegrenzt.
  Alte Antworten überschreiben keine zwischenzeitliche Sprachwahl oder Restore-Sprache.
- Schnelle doppelte Tipps auf Feedback-Schalter starten keine konkurrierenden Saves
  aus demselben alten UI-Zustand. Ein später Abschluss aktualisiert/vibriert nicht
  mehr auf einem bereits verlassenen Einstellungsbildschirm.
- Native Sounds bleiben stumm, solange der App-Lifecycle noch nicht eindeutig
  im Vordergrund ist (`AppState === null`).
- Die Begrüßung auf Heute aktualisiert sich beim Stundenwechsel und nach der
  Rückkehr aus dem Hintergrund; sie bleibt nicht auf der Start-Tageszeit stehen.
- Ein verzögerter Geburtstags-Check zeigt den Gruß nicht mehr nach Mitternacht am
  falschen Tag. Beginnt während der Abfrage ein Workout, wird ein nicht gezeigter
  Gruß nicht dauerhaft als bereits angezeigt verbraucht.

## Prüfungen und Grenzen

- Abschließende Gesamtsuite: **934 Tests bestanden**, 87 Testdateien erfolgreich;
  ein bereits vorhandener Auth-Gerüsttest übersprungen (88 Dateien insgesamt).
  Gegenüber dem vorherigen QoL-Prüfstand sind 70 Testfälle hinzugekommen.
- TypeScript (`tsc --noEmit`), ESLint über App/Komponenten/Hooks/Libs/Tests und
  `git diff --check` ohne Fehler. `expo install --check`: Abhängigkeiten aktuell.
- Erfolgreicher abschließender iOS/Hermes-Export:
  `.expo/audit-final-ios-2026-09-23` (lokal, ignorierter Ausgabeordner).
- Automatisierte Regressionen für erfolgreiche Abläufe, Speicherfehler,
  verzögerte Antworten, schnelle Eingaben, Reset/Import und Navigation.
- Layout-Tests einschließlich schmaler Displays, größerer Schrift und DE/EN/PL.
- Browser-Sichtprüfung bei 320 × 740 px: Heute, Health/Schritte, Tagebuch,
  Einstellungen, Icon-Auswahl und aktives Training. Kein überstehender Tab-Bereich
  oder neuer Konsolenfehler; Timer bei Eingabefokus verborgen und danach sichtbar.
  Bestehende Trainingswerte wurden nicht geändert, abgeschlossen oder abgebrochen.
- Bestehende Web-Framework-Warnungen zu veralteten Style-Props und nicht verfügbaren
  Web-Push-Token-Listenern sind keine neuen Laufzeitfehler.
- Ein lokaler iOS/Hermes-Export prüft die Bundle-Erstellung, nicht Signierung,
  native Xcode-Kompilierung oder Apple-Freigabe.

## Vor dem Release auf einem echten iPhone

1. Ein Testtraining erstellen/duplizieren, Werte rasch ändern und direkt speichern.
   Original und Kopie müssen unabhängig bleiben.
2. Ein Training abschließen; Verlauf, Bestleistungen und Serie kontrollieren.
   Einen angehakten Satz mit 0 Wiederholungen korrigieren oder abwählen.
3. Timer, +30 s und Tastatur testen; sperren/entsperren und aus dem Hintergrund
   zurückkehren. Kein erneutes Intro, Trainingszeit läuft weiter.
4. Sounds/Haptik einzeln deaktivieren, App neu starten; Klangvorschau, Musik,
   Stummmodus und Pausenende bei gesperrtem Bildschirm testen.
5. Health-Berechtigungen und fehlende Daten prüfen. Reset/Import nur mit gesichertem
   Backup und bewusstem Datenersatz testen; anschließend Health neu verbinden.
6. Notiz-Widget, alternatives App-Icon und Share-Sheet auf dem Gerät kontrollieren.

Keine lokale Prüfung kann vollständige Fehlerfreiheit oder korrektes natives
Verhalten auf jedem iPhone garantieren. Die Audio-Ergänzungen benötigen weiterhin
einen neuen nativen Build, nicht nur ein OTA-Update.
