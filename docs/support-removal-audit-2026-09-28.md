# ZAYMAX: Support-Bereinigung und erneute Fehlerprüfung

Stand: 28. September 2026. Änderungen nur lokal; kein Git-Push, EAS-Build,
TestFlight-Upload oder öffentliches Website-Deployment.

## Entfernt und angepasst

- „Problem melden“ vollständig aus den Einstellungen entfernt, einschließlich
  Dialog, Textvorlage, Metadaten-Ermittlung, Teilen-/Kopierlogik und zugehörigen
  alten Tests. Keine gespeicherten Nutzerdaten waren an diese Funktion gebunden.
- Datenschutz und lokale Datenlöschung bleiben erhalten, mit 14 pt Abstand
  zueinander. Kein leerer Platzhalter oder neuer Melde-Dialog.
- Datenschutz & Hilfe verweist in DE/EN/PL auf `https://zaymax.net`. Der schlichte
  Textlink enthält keine App-Daten; er öffnet sich erst nach dem Antippen und
  besitzt eine verständliche Fehlerbehandlung, falls kein Browser geöffnet wird.
- Datenschutzhinweise ergänzen lokale Einstellungen/Trainingsserie, freiwillige
  lokale Pausen-Mitteilungen, unverschlüsselte Backups, Trainingsbilder und
  Gerätebackups. Exportierte Dateien müssen separat gelöscht werden.

## Reproduzierte und behobene Fehler

1. **Laufender Pausenalarm beim Wiederöffnen:** Solange die Trainingsseite noch
   geladen wurde oder das Laden fehlschlug, konnte sie einen bereits geplanten
   Pausenalarm löschen. Die Synchronisierung wartet jetzt auf eine geladene
   Session. Abschluss und Abbruch löschen den Alarm weiterhin ausdrücklich.
2. **Ungespeicherte Profilangaben:** Eine Rückkehr aus dem Hintergrund ersetzte
   die Datenbasis des offenen Onboarding-Formulars und leerte seine Eingaben.
   Die Aktualisierung lässt ein geöffnetes oder gerade speicherndes Formular
   jetzt unangetastet. Außerhalb des Formulars wird weiterhin aktualisiert.
3. **Veraltete Historie nach Datenersetzung:** Trainings- und Übungshistorie
   konnten nach Backup-Wiederherstellung oder Datenlöschung bei einem Ladefehler
   alte Einträge anzeigen. Beide Ansichten verwerfen nun ersetzte Daten und
   verspätete Antworten. Gewöhnliche temporäre Lesefehler ohne Datenersetzung
   lassen den bisherigen Verlauf weiterhin sichtbar.

Alle drei Fehler wurden vor dem Fix durch neue Regressionstests reproduziert.

## Prüfung

- Gesamte lokale Testsuite: **858 bestanden**, 1 bestehender Auth-Test übersprungen.
  Die Anzahl ist niedriger als zuvor, weil die Tests des entfernten Melde-Features
  ebenfalls entfernt wurden; neue Regressionstests kamen hinzu.
- TypeScript und ESLint ohne Fehler oder Warnungen.
- iOS/Hermes-Export erfolgreich, 42 Assets. Dies ist kein signierter iPhone-Build.
- Browser-Sichtprüfung der Einstellungsabstände bei 320 und 393 px, der Hilfe bei
  320 px. Keine überlappenden Karten in diesen geprüften Ansichten.
- Nutzer-Workouts, aktive Session, Journal und Einstellungen wurden für die
  Browser-Prüfung weder gelöscht noch verändert.

Prüfbilder: `.expo/support-removal-review-2026-09-28/`.
Finaler lokaler Export: `.expo/support-removal-ios-final-2026-09-28/`.

## Vor Veröffentlichung noch offen

- Auf einem echten iPhone die Rückkehr in ein laufendes Training samt Pausenalarm
  bei gesperrtem Bildschirm testen. Der Browser ersetzt diesen Test nicht.
- Die öffentliche Website wurde nur gelesen, nicht verändert. `zaymax.net`
  verlinkt noch auf eine [Supportseite](https://zaymax99.github.io/zaymax/support.html)
  mit einer Anleitung zu Apple Health/Schritten. Dieser Abschnitt und der
  Health-Berechtigungshinweis müssen im Website-Repository aktualisiert werden.
  Die Quellen dieser Seite liegen nicht in diesem App-Arbeitsverzeichnis.
- Die [Website-Datenschutzerklärung](https://zaymax.net/datenschutz) unterscheidet
  Website und lokale App. Die App-Store-Metadaten und die separat verlinkte
  App-Datenschutzerklärung sollten für die Workout-only-Version ebenfalls im
  jeweiligen Veröffentlichungsprojekt abgeglichen werden. Hier wurde keine
  rechtliche Vollständigkeitsprüfung behauptet.

Ältere Prüfberichte beschreiben historische Build-Stände. Deren Erwähnungen des
Melde-Features sind keine weiterhin vorhandenen App-Funktionen.
