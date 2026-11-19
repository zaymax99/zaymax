# ZAYMAX: ruhigeres UI und sichere Backup-Dateien

Stand: 28. September 2026. App-Änderungen nur lokal, kein neuer signierter
TestFlight-Build und kein App-Code-Push. Bestehende Funktionen, Datenformate und
Navigation bleiben erhalten.

## Visuelle Änderungen

- Auf Heute steht der nächste beziehungsweise laufende Workout-Name im Fokus.
  Die Begrüßung ist dezenter, darunter stehen Übungen und Sätze. Der bestehende
  Start-/Fortsetzen-Button bleibt die einzige helle Hauptaktion dieses Bereichs.
- Die Bibliotheksaktionen sind ruhiger, bleiben aber direkt erreichbar. Auch auf
  320 px dürfen lange Beschriftungen umbrechen; keine zusätzlichen Bedienwege.
- Inhaltskarten haben kürzere und schwächere Reflexionen. Schwebende Navigation
  und Pausentimer behalten ihr bisheriges natives Liquid-Glass-Material.
  Kontrast-/Transparenz-Einstellungen, reduzierte Bewegung und der iOS-SVG-
  Alpha-Fix bleiben erhalten.
- Einstellungsschalter sind bündig, ohne weitere dunkle Pillen innerhalb der
  Karten. Klangwelten erscheinen als getrennte Listenzeilen mit kompakten
  44-pt-Vorschaubuttons. Alle Optionen und die individuellen Klangschalter bleiben.
- Der Auswahlhaken verwendet ein Symbol, das auch auf Web/Android vorhanden ist;
  ein neuer Regressionstest prüft die Zuordnung.

## Behobene Backup-Probleme

- Exporte verwenden eindeutige temporäre Dateien im App-Cache, ersatzweise im
  internen Dokumentenbereich. Nach Teilen, Abbruch oder Fehler wird genau diese
  Datei entfernt. Parallele Exporte überschreiben oder löschen einander nicht.
- Importkopien werden nach Lesen/Validieren entfernt, ohne die vom Nutzer
  gewählte Originaldatei zu verändern. Fehlgeschlagene Bereinigung wird gemeldet.
- „Alle lokalen Daten löschen“ bereinigt zuerst interne Exportreste sowie eng
  begrenzte, UUID-benannte Importkopien direkt im App-Ordner `DocumentPicker`.
  Es gibt keine rekursive Ordnerlöschung und kein pauschales Leeren des Caches.
- Während eines laufenden Datei-Vorgangs ist die Bereinigung gesperrt. Veraltete
  Export-Snapshots können nach einer Bereinigung keine alten Dateien neu anlegen.
  Scan-/Löschfehler verhindern eine falsche Erfolgsmeldung und lassen die
  gespeicherten App-Datensätze bestehen.
- Das iOS-Teilen-Menü meldet Abbruch und Erfolg nicht getrennt. Der Abschluss-
  Hinweis ist deshalb neutral und fordert zur Prüfung der extern gespeicherten
  Datei auf; beim Abbruch wird kein gespeichertes Backup behauptet.
- App-Datenschutztexte in Deutsch, Englisch und Polnisch unterscheiden interne
  Kopien von absichtlich extern gespeicherten Backups und geteilten Bildern.

## Prüfstand

- Gesamte Testsuite: **930 bestanden**, ein bestehender Auth-Gerüsttest
  übersprungen; 85 erfolgreiche Testdateien und eine übersprungene.
- Backup allein: 96 Tests, davon 53 neue Datei-Lifecycle-Fälle. Die Settings-
  Integration ist zusätzlich mit 12 Datenoperationstests geprüft.
- TypeScript und ESLint ohne Fehler oder Warnungen.
- Abschließender iOS/Hermes-Export erfolgreich: 42 Assets, 5,49 MB Bundle,
  `.expo/final-polish-ios-2026-09-28/`. Kein signierter iPhone-Build.
- Unabhängige Gegenprüfung von Settings und Backup-Pfaden. Die dabei gefundenen
  fehlende Symbolzuordnung, Importreste und irreführende Share-Abbruchmeldung
  wurden korrigiert und durch Tests abgesichert.

Browser-Sichtprüfung bei 320 und 393 px: Heute, Bibliotheksaktionen,
Einstellungsschalter, Klangwelten, Seitenende und Tagebuch. Die acht Schalter
haben bei 320 px dieselbe linke Kante und jeweils 246 px nutzbare Breite; kein
horizontaler Textüberlauf. Große Schrift und DE/EN/PL zusätzlich in Render-Tests.
Keine Browser-Laufzeitfehler; bekannte Expo/RN-Web-Hinweise zu deprecated Styles
und Web-Mitteilungen bleiben. Echte Nutzerdaten wurden dabei nicht geändert,
gelöscht oder exportiert. Die Dateitests verwenden ausschließlich Attrappen.

Prüfbilder: `.expo/final-polish-review-2026-09-28/`.

## Öffentliche Dokumentation

Nur die sechs Datenschutz-/Supportseiten in DE/EN/PL wurden im getrennten
Pages-Checkout auf `main` gepusht: Commit `6f3f575`. Die Hinweise unterscheiden
ausdrücklich ältere installierte Versionen vom noch unveröffentlichten App-
Update. Die App-Arbeitskopie und ihre Änderungen wurden nicht gepusht.
Pages-Deployment `36487277303` erfolgreich. Alle sechs öffentlichen Seiten nach
Deployment mit HTTP 200, Import-Bereinigungshinweis und unveröffentlichtem
Update-Hinweis geprüft:
`https://zaymax99.github.io/zaymax/privacy.html` sowie die EN-/PL-Varianten und
`support.html` mit beiden Sprachvarianten.

## Vor dem Release am iPhone prüfen

- Materialwirkung bei normaler und reduzierter Transparenz sowie großer Schrift.
- Backup in Dateien speichern, anschließend laden und Daten vergleichen;
  Teilen abbrechen und den neutralen Hinweis kontrollieren.
- Datenlöschung ausschließlich mit entbehrlichen Testdaten und zuvor extern
  geprüftem Backup testen. Extern gespeicherte Dateien müssen erhalten bleiben.
- Laufendes Workout, Bildschirm sperren, Pausenalarm, Rückkehr und Abschluss.

Browser und lokale Exportprüfung ersetzen keinen signierten iPhone-Test.
