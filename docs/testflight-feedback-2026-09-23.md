# TestFlight – Feedback, QoL und abschließende Fehlerprüfung

23. September 2026. Vom Nutzer ausdrücklich freigegebener iOS-Build und
TestFlight-Upload des geprüften lokalen Stands. Kein öffentlicher App-Store-Release
und kein Git-Push; keine App-Funktionsänderungen in diesem Upload-Schritt.

## Vorprüfung

- Letzter Gesamtlauf: 934 Tests bestanden, ein vorhandener Auth-Gerüsttest
  übersprungen. TypeScript, ESLint, Abhängigkeitsprüfung und lokaler iOS-Export erfolgreich.
- App Store vor Upload: 1.0.2 (25) öffentlich; TestFlight 1.0.3 (31) gültig.
  Daher bleibt die App-Version 1.0.3; EAS erhöht die Buildnummer von 31 auf 32.
- EAS-Archiv: alle 341 erwarteten Dateien mit identischem SHA256 enthalten,
  keine fehlenden Dateien oder Abweichungen. 12 Klangdateien, lokale native Module,
  App-Icons, Plugins und Widget vorhanden. Keine `.env`-Dateien oder privaten
  Schlüssel im Archiv. Zusätzliche Dateien sind von EAS angelegte Git-Metadaten.
- Zusätzliche 27 native Konfigurations-/Ressourcentests bestanden.
- Bestehende Zertifikate und getrennte Provisioning-Profile für Haupt-App und
  Notes-Extension werden wiederverwendet. Kein neuer Schlüssel, Zertifikatswechsel
  oder erweitertes Capability-Set.
- Bestehende lokale CLI-Zeitversatzkorrektur: gültige kürzere Apple-Token-Laufzeit
  nur im CLI-Prozess, ohne Änderung der Systemzeit oder Credentials im Projekt.

## Build

- Version **1.0.3 (32)**, `production`, iOS, Store-Verteilung.
- Build-ID: `df0ee41a-6261-4da2-8a3e-cedb0a8f2ab1`.
- [EAS-Build](https://expo.dev/accounts/lolczak/projects/zaymax/builds/df0ee41a-6261-4da2-8a3e-cedb0a8f2ab1).
- Upload-Paket ca. 70,7 MB. Genau ein neuer Cloud-Build gestartet.
- Cloud-Build **FINISHED**, abgeschlossen um **15:24:58 Uhr MESZ**.
- Übermittlung **FINISHED**, abgeschlossen um **15:27:20 Uhr MESZ**.
- Apple bestätigt am **23.09.2026 um 15:31:01 Uhr MESZ** für genau diese Build-
  und Submission-ID: `processingState: VALID`, `internalState: IN_BETA_TESTING`,
  `expired: false`. **1.0.3 (32) ist für interne TestFlight-Tests verfügbar.**
- Externer Status: `READY_FOR_BETA_SUBMISSION`; keine externe Betaprüfung gestartet.
  Die öffentliche Version bleibt **1.0.2 (25)**.
- Fingerprint: `53c9a65d36a49b7ae9998615225ed170f6c52fd5`.

## Übermittlung

- Genau diesem Build zugeordnet; während der Kompilierung eingeplant.
- Submission-ID: `752da20c-4b7d-43ea-a299-c81f528d4381`.
- [EAS-Übermittlung](https://expo.dev/accounts/lolczak/projects/zaymax/submissions/752da20c-4b7d-43ea-a299-c81f528d4381).
- Bestehender App-Store-Connect-API-Key aus EAS. Kein neuer API-Key, keine neue
  Testgruppe und kein kostenpflichtiges „What to Test“-Zusatzfeature angefordert.

## Tatsächlich gebautes Paket

Die heruntergeladene IPA wurde unabhängig vom lokalen Quellcode geprüft:

- Haupt-App und Notes-Extension haben beide **1.0.3 (32)**.
- Vier alternative App-Icons und beide Health-Zwecktexte vorhanden.
- Drei native Pausenende-WAVs vorhanden und gültige RIFF-Dateien; insgesamt
  15 WAV-Ressourcen (12 App-Sounds plus 3 native Mitteilungsklänge).
- Keine Mikrofon-Zweckbeschreibung und kein Background-Audio-Modus hinzugefügt.
- Das gebaute Hermes-Bundle enthält `restTimerEnabled`, `soundTheme`,
  `hapticsEnabled`, `workout-already-completed` und `active-workout-changed`.
  Damit sind die neuen Features und Abschluss-Speicherkorrekturen im Paket belegt.

IPA-SHA256:
`2cb6ab09d1c3f482e72dcd9490a38ee796d9781eb54dfbc5843e4ac5eacfe7fc`.

Diese Paketprüfung ersetzt keine Hör-, HealthKit- oder Interaktionstests auf dem iPhone.

## Enthaltene Änderungen

- Ein-/ausschaltbarer Pausentimer, drei personalisierbare Klangwelten und Haptik-Schalter.
- Trainingsserien entsprechend den gewählten Trainingstagen; Abschluss plus
  mindestens ein tatsächlich erledigter Satz zählt.
- Workout duplizieren, Pause um 30 Sekunden verlängern, nächster Trainingstag
  und freiwilliger Supportbericht.
- Speicher-/Editor-/Start-/Health-/Tagebuch- und Feedback-Korrekturen aus der Gesamtprüfung.

Details und iPhone-Abnahme:
[Feedback und Streaks](feedback-streaks-2026-09-23.md),
[QoL](quality-of-life-2026-09-23.md),
[abschließende Fehlerprüfung](full-app-audit-2026-09-23.md).
