# TestFlight – 23. September 2026

Vom Nutzer freigegeben: aktueller lokaler App-Stand einschließlich Design- und
Stabilitätskorrekturen zu TestFlight übertragen. Keine öffentliche Veröffentlichung
und kein Git-Push. Keine weiteren App-Funktionsänderungen in diesem Upload-Schritt.

## Vorprüfung

- Vollständiger letzter App-Testlauf: 631 bestanden, 1 bestehender Gerüsttest
  übersprungen; TypeScript und ESLint sauber, iOS-/Hermes-Export erfolgreich.
- Apple bestätigt vor Upload: öffentlich 1.0.2 (25), TestFlight 1.0.3 (30) gültig.
- Das mit EAS erzeugte Archiv enthält alle 287 erwarteten Dateien ohne fehlende
  Dateien oder Größenabweichungen; neue Icons, lokale Module, Plugin und Widget
  einschließlich Sprach-/Privacy-Ressourcen vorhanden. Keine lokalen Schlüssel
  oder `.env`-Dateien im Archiv. Zusätzlich 30 native/releasebezogene Tests grün.
- SDK-54-Image `macos-sequoia-15.6-xcode-26.0` weiterhin verfügbar. Bestehende
  Zertifikate/Profile werden verwendet, keine neu erzeugt. Der bekannte lokale
  Apple-Token-Zeitversatz wird ausschließlich im CLI-Prozess durch eine kürzere
  gültige Token-Laufzeit berücksichtigt; keine Credentials in Projektdateien.

## Build und Übermittlung

- Version **1.0.3**, von EAS erhöhte Buildnummer **31**.
- Build-ID: `7dc11a28-f75f-44b8-a796-3b6ab78d99f9`.
- [EAS-Build](https://expo.dev/accounts/lolczak/projects/zaymax/builds/7dc11a28-f75f-44b8-a796-3b6ab78d99f9).
- Submission-ID: `3d53e18e-9dfd-46b7-8f06-270f77d62ea5`.
- [Übermittlung](https://expo.dev/accounts/lolczak/projects/zaymax/submissions/3d53e18e-9dfd-46b7-8f06-270f77d62ea5).
- Upload-Paket ca. 70,2 MB. Buildstart: 07:07 Uhr MESZ.
- Automatische Übermittlung mit optionalem „What to Test“-Text wurde wegen der
  EAS-Tarifbeschränkung abgelehnt. Anschließend wurde ausschließlich die
  Übermittlung desselben Builds ohne diesen Text erfolgreich eingeplant.
  Kein zweiter Build, kein Tarifwechsel und kein Zusatzkauf.

Cloud-Build **FINISHED**, abgeschlossen um **07:13:37 Uhr MESZ**.
Übermittlung **FINISHED**, abgeschlossen um **07:15:27 Uhr MESZ**.
Apple bestätigt um **07:17:46 Uhr MESZ** für genau diese Build- und Submission-ID:
`processingState: VALID`, `internalState: IN_BETA_TESTING`, nicht abgelaufen.
**1.0.3 (31) ist für interne TestFlight-Tests verfügbar.** Externe Betaprüfung
wurde nicht gestartet (`READY_FOR_BETA_SUBMISSION`); die öffentliche Version
bleibt 1.0.2 (25).

## Prüfung des tatsächlich gebauten Pakets

Die heruntergeladene IPA enthält Haupt-App und Notes-Extension jeweils mit
**1.0.3 (31)**. Beide Health-Zwecktexte und die vier alternativen Icon-Einträge
sind in der Haupt-App vorhanden. Das tatsächliche Hermes-Bundle enthält die
neuen Fehlerklassen `ProfileHealthTaskSupersededError`, `JournalTaskSupersededError`
und `WorkoutDataChangedError`; damit sind die aktuellen Speicherkorrekturen auch
im gebauten Paket nachgewiesen. Dies ersetzt keine Tests auf dem iPhone.

IPA-SHA256:
`EFE66C7E07CADBCC634D7E365C95F47758E8A01EB8B0E53951B46DFEF9F17991`.

## iPhone-Abnahme

Nach Apples Verarbeitung in TestFlight **1.0.3 (31)** installieren. Insbesondere
Tastatur/Timer, Workout-Fortsetzung nach Sperren, Tagebuch/Widget, Health-Freigaben
und die native Glass-Darstellung prüfen. Die lokale Prüfung ist in
[bug-audit-2026-09-23.md](bug-audit-2026-09-23.md) dokumentiert.
