# ZAYMAX TestFlight 1.0.3 (33)

Stand: 29. September 2026, MESZ. Vom Nutzer angeforderter neuer TestFlight-Build
des lokal geprüften App-Stands. Keine weiteren Funktions- oder Designänderungen
für diesen Upload, kein Git-Push und keine öffentliche App-Store-Veröffentlichung.

## Vorprüfung

- Apple vor dem Upload: öffentlich 1.0.2 (25), TestFlight 1.0.3 (32),
  `VALID / IN_BETA_TESTING`. Der offene Versionszweig bleibt 1.0.3.
- EAS: Produktionsprofil, Store-Verteilung, entfernte Buildnummer automatisch
  von 32 auf 33 erhöht. Bestehende Signierungsdaten für Haupt-App und Widget
  wiederverwendet; keine neuen Schlüssel oder Zertifikate erzeugt.
- Lokales EAS-Archiv geprüft: alle 340 erwarteten vorhandenen Quelldateien
  einschließlich noch nicht versionierter Ressourcen per SHA-256 identisch.
  Keine privaten Schlüssel, alten IPAs oder Umgebungsdateien im Archiv;
  `node_modules` ausgeschlossen, `.expo` ohne Dateien.
- Erneut 1.074 Tests erfolgreich, ein bestehender Auth-Gerüsttest übersprungen.
  TypeScript, ESLint und Whitespace-Prüfung erfolgreich. Zusätzlich unabhängige
  Vorprüfung von 42 nativen Konfigurations-/Ressourcentests erfolgreich.
- Der unmittelbar vorangehende iOS/Hermes-Export und die isolierten Browser-
  Ablauftests sind in [deep-bug-audit-2026-09-29.md](deep-bug-audit-2026-09-29.md)
  dokumentiert.

## Cloud-Build

- Version / Build: **1.0.3 (33)**
- EAS-Build-ID: `8fb1c573-81ba-4a2c-aeda-f5303b8530e6`
- [Build und Protokolle](https://expo.dev/accounts/lolczak/projects/zaymax/builds/8fb1c573-81ba-4a2c-aeda-f5303b8530e6)
- Erstellung gestartet: 29.09.2026, 00:54:57 MESZ.
- Erstellung erfolgreich: 29.09.2026, 01:00:30 MESZ, EAS-Status `FINISHED`.
- IPA-SHA-256:
  `976c040a482cdb2a5c1e099b54563777be3efef9f7a8ffe220c424d760e1d238`.

## Prüfung der signierten iPhone-Datei

Alle Prüfungen des lokalen IPA-Auditors erfolgreich:

- Haupt-App und einziges Notiz-Widget tragen 1.0.3 (33); beide sind tatsächlich
  mit der gemeinsamen App Group signiert.
- Alle vier alternativen App-Icons stehen in der Konfiguration und im
  kompilierten Asset-Katalog.
- Zwölf App-Klänge und drei native Pausen-Mitteilungsklänge stimmen bytegenau
  mit den aktuellen Quelldateien überein.
- Keine Health-Verwendungsbeschreibungen, keine HealthKit-Verlinkung oder
  nativen Module und keine HealthKit-Berechtigungen in den tatsächlichen
  Codesignaturen. Ein wiederverwendetes Provisioning-Profil erlaubt die alte
  Capability weiterhin; die signierte App verwendet sie ausdrücklich nicht.
- Keine Mikrofonberechtigung und kein Hintergrund-Audiomodus.
- Alle 14 ausgewählten aktuellen Audit-/Design-/Alert-Marker im Hermes-Bundle;
  keine ausgewählten entfernten Health-/Problembericht-Marker.

## TestFlight-Upload

- Genau dieser Build wurde zur Übermittlung eingereiht, nicht ein beliebiger
  zuletzt vorhandener Build.
- Submission-ID: `fd221ddf-6737-4c80-b5c4-4c0ea617699e`.
- [Uploadstatus](https://expo.dev/accounts/lolczak/projects/zaymax/submissions/fd221ddf-6737-4c80-b5c4-4c0ea617699e)
- EAS-Übermittlung erfolgreich: `FINISHED`, 29.09.2026, 01:04:29 MESZ.
- Apple bestätigt am 29.09.2026 um **01:06:19 MESZ**:
  `processingState: VALID`, `internalState: IN_BETA_TESTING`, nicht abgelaufen.
  Build **1.0.3 (33) ist für bestehende interne TestFlight-Tester verfügbar**.
- Externe Beta: `READY_FOR_BETA_SUBMISSION`; keine externe Beta-Prüfung oder
  öffentliche Veröffentlichung ausgelöst, keine neuen Testgruppen angelegt.
- Öffentliche App-Store-Version unverändert: **1.0.2 (25)**.
- Fingerprint des Builds: `eaf0d1f38287cc05832318f08aa8d17e17a2d932`.

## Kurze Geräteabnahme

1. In TestFlight ausdrücklich 1.0.3 (33) installieren, nicht die App löschen.
   Vor größeren Datentests bei Bedarf das lokale Backup sichern.
2. Bestehende Pläne/Historie prüfen; einen Testplan duplizieren. Dezimalgewicht
   eingeben, Training verlassen und fortsetzen, Satz abhaken, Training beenden.
3. Pausentimer, Tastatur-Ausblendung, Bildschirm sperren/entsperren sowie
   Pausenalarm testen. Mitteilungserlaubnis und iPhone-Lautstärke berücksichtigen.
4. Alle drei Klangvarianten, Sofort-Stummschaltung und Haptik prüfen.
5. Tagebuch, Trainingstage/Serie, Widget, alternative App-Icons und native
   Teilen-/Backup-Menüs prüfen. Kein Health-Tab und keine Health-Abfrage erwartet.

Automatisierte Tests und die Archivprüfung ersetzen die reale iPhone-Abnahme
nicht. Ein TestFlight-Upload ist keine öffentliche Veröffentlichung.
