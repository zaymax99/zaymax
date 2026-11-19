# Pausentimer, Trainingsklänge und Serien

Lokaler Arbeitsstand vom 23. September 2026. Diese Ergänzungen sind **nicht in
TestFlight 1.0.3 (31)** enthalten. In dieser Arbeitsrunde wurde kein Cloud-Build,
Upload, öffentlicher Release oder Git-Push gestartet.

## Bedienung

- Einstellungen → Training → Pausentimer: vollständig an/aus. Aus blendet die
  Timer-Bedienung aus, verhindert automatischen Start und verwirft laufende Pausen.
  Die eigentliche Trainingsdauer läuft unabhängig davon weiter.
- Einstellungen → Sounds: Hauptschalter, drei vorhörbare Klangwelten
  **Seide / Blüte / Glas**, getrennte Schalter für erledigte Sätze, Steigerungen,
  Pausenende und Trainingsabschluss.
- Werkseinstellung: Timer und Sounds an; Klangwelt Seide; Ton für jeden einzelnen
  Satz aus; Steigerung, Pausenende und Abschluss an. Hintergrundhinweis aus.
- „Auch bei gesperrtem Bildschirm“ wird ausdrücklich aktiviert und fragt erst dann
  nach Mitteilungsrechten. Ohne Freigabe bleibt der Schalter aus. Im Browser ist
  diese native Funktion deaktiviert. iOS-Stummmodus, Lautstärke und Fokus können
  hörbare Hinweise verhindern; es sind keine kritischen Alarme.
- Vorschau kann auch bei ausgeschalteten App-Sounds angehört werden, ändert aber
  keine Einstellung. Keine Mikrofonfreigabe, kein Hintergrund-Audio und keine
  Übertragung. Originale lokal synthetisierte WAVs, 220–960 ms, insgesamt ca. 604 KB.

## Belohnungen und Trainingsserie

- Ein Steigerungston entsteht erst beim Abhaken eines gültigen Satzes: mehr
  Wiederholungen/Gewicht als die gespeicherte Vergleichsbasis oder mehr tatsächlich
  erledigte Sätze als bei der letzten ausgeführten Einheit dieser Übung.
- Bloßes Ändern einer Zahl oder Hinzufügen einer leeren Satzzeile löst keinen Ton
  aus. Wiederholtes Ab-/Anhaken derselben Zeile in der geöffneten Session klingelt
  nicht erneut. Bereits gespeicherte Häkchen werden beim Wiederaufnehmen berücksichtigt.
- Abschlussklang erst nach erfolgreichem Speichern und mindestens einem erledigten
  Satz mit positiven Wiederholungen. Kein Abschlussklang beim Abbruch/Speicherfehler.
- Auf Heute und nach Trainingsabschluss: kompakte 🔥-Serie mit Bestwert und Tagesstatus.
  Der Pfeil öffnet die Regeln; auf Heute führt die Karte zur Trainingstage-Auswahl.
- **Vom Nutzer bestätigt:** Abschluss + mindestens **ein** erledigter Satz, keine
  Mindestdauer. Bloßes Starten, Abbrechen, null Wiederholungen oder ausschließlich
  übersprungene Übungen zählen nicht. Höchstens ein Serienpunkt je geplantem Datum.
- Ruhetage sind neutral. Ein geplanter Tag bleibt bis Mitternacht offen. Wird er
  verpasst, beginnt die aktuelle Serie am Folgetag bei null; der Bestwert bleibt.
- Erstmaliges Aktivieren/Migrieren beginnt heute, ohne rückwirkende Strafen.
  Änderungen an Trainingstagen gelten für die Serie ab morgen, auch „Alle abwählen“.
- Lokales Kalenderdatum des Abschlusses entscheidet, auch über Mitternacht. Regeln
  behandeln Sommer-/Winterzeit. Serien werden aus Historie und versioniertem Plan
  berechnet, nicht aus einem frei hochzählbaren Zähler. Eine rein lokale App kann
  nicht beweisen, dass manuelle Trainingseingaben tatsächlich ausgeführt wurden.
- Neue Einstellungen und Planrevisionen sind Bestandteil der Backup-Validierung;
  alte Backups bleiben kompatibel. Reset/Import invalidieren alte Ansichten und
  stoppen ausstehende Hinweise.

## Prüfung und nächster TestFlight-Build

- Abschließende Gesamtsuite: **781 Tests bestanden**, ein bestehender Gerüsttest
  übersprungen. TypeScript und ESLint für App, Komponenten, Hooks, Bibliotheken,
  Tests, App-Konfiguration und Soundgenerator ohne Fehler.
- Verhaltenstests für Schalter, Sounds, Prioritäten, Fehler/Abbruch, Historienvergleich,
  App-Hintergrund, Doppelhinweise, Streak-Regeln, Mitternacht, Migration und Backup.
- Browser-Sichtprüfung bei 320 und 430 px: kompakte Serie, aufklappbare Erklärung
  sowie neue Sound-Einstellungen; keine überstehenden Controls oder neuen Konsolenfehler.
- iOS/Hermes-Export des fertigen Standes erfolgreich:
  `.expo/feedback-streak-ios-final`.
- Echte Expo-SDK-54-Plugin-Mods in temporärer iOS-Testvorlage ausgeführt: keine
  Mikrofon-Berechtigung, kein Background-Audio, alle drei Pausen-Sounds genau einmal
  im Haupt-App-Target. Zweiter Mod-Lauf idempotent.
- Expo-Abhängigkeiten versionskompatibel. `expo-audio` ~1.1.1 ist neu.
- Pausenhinweis überlebt die Navigation zu Heute/Health. Ein gemeinsamer
  Vordergrund-Controller verhindert doppelte Töne durch Anzeige-Tick und Deadline;
  Entsperren nach Ablauf erzeugt keinen verspäteten zweiten Ton. Ein Klangwechsel
  aktualisiert eine noch laufende Pause, ohne ihre Deadline zu verlieren.

**Noch erforderlich:** neuer nativer iPhone-Build für ExpoAudio und die gebündelten
Mitteilungsklänge. JavaScript-Update/Neuladen allein ergänzt keine nativen Module.
Vor Veröffentlichung am echten iPhone hören und prüfen:

1. Alle drei Klangwelten vorhören, mit und ohne Musik sowie mit Stummmodus.
2. Timer aus: kein Dock und kein automatischer Pausenstart; Trainingszeit läuft.
3. Timer an: Pause starten, Zahl editieren, zu Heute wechseln, zurück ins Workout.
4. Hintergrundhinweis aktivieren, Bildschirm sperren und direkt nach Ablauf entsperren:
   maximal ein Hinweis; Pause zurücksetzen/abbrechen darf nicht später nachklingeln.
5. Jede Soundkategorie und den Hauptschalter separat abschalten.
6. Workout mit einem Satz abschließen: ein Punkt am geplanten Tag; zweites Workout
   am selben Tag zählt nicht doppelt. Abgebrochene Einheit zählt nicht.

Keine Garantie für die Klangwirkung auf einem physischen Gerät durch Browser- oder
Quellcodetests; dieser Hör-/Sperrbildschirmtest ist ausdrücklich noch offen.
