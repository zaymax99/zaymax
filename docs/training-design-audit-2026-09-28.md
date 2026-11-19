# ZAYMAX: Trainingsdesign und erneute Fehlerprüfung

Stand: 28. September 2026. Nur lokale App-Änderungen. Kein neuer signierter
TestFlight-Build, Upload, App-Code-Push oder öffentlicher Release. Bestehende
Navigation, gespeicherte Datenformate und Trainingsabläufe bleiben erhalten.

## Die fünf Design-Anpassungen

- Aktives Workout: offene Sätze mit weniger konkurrierenden Rahmen, ruhigere
  Steigerungsanzeige und dezentes „Heute auslassen“. Eingaben bleiben 58 pt hoch;
  Auslassen bleibt eine direkt erreichbare Aktion mit mindestens 44 pt Touchfläche.
- Abschluss: eine gemeinsame Ergebnisfläche für Dauer, Sätze und Volumen, mit
  zwei kleineren Erfolgswerten darunter. Alle fünf Werte, Gefühl, Erklärungen,
  Serie, Teilen und Fertig bleiben erhalten. Bestehender kurzer Fade respektiert
  reduzierte Bewegung; keine zusätzliche Wartezeit.
- Historie: Titel und Datum klarer gewichtet; Dauer, Volumen, Verbesserungen und
  Rekorde als getrennte, umbrechende Textgruppen statt einer langen Wertezeile.
- Heute: flachere Historie-/Tagebuchkarten und kompaktere Serienanzeige.
  Karten werden bei 320/360 px oder entsprechend großer Schrift untereinander
  angeordnet. Bei ausreichender Breite bleiben sie nebeneinander. Kein Abschneiden
  und keine zusätzliche Navigation. Die ausführliche Serienansicht bleibt erhalten.
- Diagramme: ältere Punkte und Linien zurückgenommen, der neueste Punkt heller.
  Werte, Reihenfolge und gespeicherte Trainingsdaten bleiben unverändert.

## Bestätigte Fehler und Korrekturen

1. Der Titel des Übungsdiagramms betrachtete die gesamte Historie, die Kurve
   dagegen nur die letzten acht Einheiten. Bei älteren gewichteten Trainings und
   acht jüngeren Körpergewichtstrainings konnten Titel und Kurve verschiedene
   Messgrößen nennen. Beide verwenden jetzt dasselbe sichtbare Zeitfenster.
2. Für `circle.fill` und `exclamationmark.triangle.fill` fehlten Web-/Android-
   Ersatzsymbole. Beide sind zugeordnet; eine engere Typprüfung und ein Test über
   die tatsächlich verwendeten Symbolnamen schützen vor weiteren Lücken.
3. Native Story-Bilder wurden nach dem Teilen nicht explizit freigegeben.
   `releaseCapture` gibt nun genau die aktuelle temporäre Aufnahme frei, nachdem
   das Teilen-Menü beendet wurde, auch bei Abbruch oder Fehler. Extern gespeicherte
   Bilder werden nicht angefasst. Tests prüfen insbesondere, dass die Freigabe
   nicht erfolgt, solange das Teilen noch läuft.
4. Die Browser-Sichtprüfung entdeckte einen ungünstigen „Tagebuc / h“-Umbruch in
   der neuen Home-Karte bei 320 px. Die responsive Paarbreite ist korrigiert und
   mit DE/EN/PL-Tests sowie DE/PL-Browseransichten erneut geprüft.
5. Die Diagrammbeschriftung verwendete bei einer Einheit den Plural. Null,
   Singular und Mehrzahl sind jetzt für DE/EN/PL korrekt, einschließlich der
   polnischen Formen für zwei bis vier und fünf bis acht Einheiten.

## Abschließende Prüfung

- Vollständige Testsuite: **993 bestanden**, ein bereits vorhandener Auth-
  Gerüsttest übersprungen; 88 erfolgreiche Testdateien, eine übersprungene.
- TypeScript und ESLint erfolgreich ohne Befunde; Git-Whitespace-Prüfung sauber.
- Finaler iOS/Hermes-Export erfolgreich: 42 Assets, etwa 5,5 MB Bundle.
  Ausgabe: `.expo/training-polish-ios-final-2026-09-28/`.
- Unabhängige Gegenprüfung der Historie, Übungsansicht und Serienkarte ohne
  weitere bestätigte Regressionen. Große Schrift und DE/EN/PL zusätzlich durch
  Render-/Layouttests abgedeckt; diese ersetzen kein natives Font-Rendering.
- Browser-End-to-End mit ausschließlich neu angelegten synthetischen Daten auf
  einer separaten lokalen Origin `zaymax-polish-20260928.localhost:8081`:
  Onboarding übersprungen, Workout erstellt, Satzfeld während der Bearbeitung
  geleert, zwei Sätze mit 20,25/30,15 kg gespeichert, Training gestartet,
  Wiederholung erhöht, Sätze abgehakt, abgeschlossen, Ergebnis und Story-Vorschau
  geprüft, anschließend Historie und Übungsdiagramm geöffnet.
- Sichtprüfung bei 393 × 852 und 320 × 740: keine in den geprüften Ansichten
  verbliebenen Überlappungen. Auf 320 px bleibt die längere Abschlussübersicht
  scrollbar; Teilen und Fertig sind erreichbar. Home zusätzlich in Polnisch.
- Keine Browser-Laufzeitfehler im Testlauf. Bekannte Expo/RN-Web-Hinweise zu
  veralteten Style-APIs und Web-Mitteilungen bleiben; keine Dependency-Upgrades.
- Vorhandene Nutzertrainings auf localhost und 127.0.0.1 nicht verändert,
  abgeschlossen, gelöscht oder exportiert. Kein tatsächliches externes Teilen.

Prüfbilder: `.expo/training-polish-review-2026-09-28/`. Für Home bei 320 px gilt
`home-320-final.png`; `home-320.png` dokumentiert den inzwischen korrigierten
Zwischenstand. `home-393-final.png` zeigt die finale normale Breite.

## Vor einem Release am iPhone

1. Home, aktives Workout und Abschluss bei normaler sowie großer Schrift prüfen.
2. Glaswirkung, reduzierte Transparenz und reduzierte Bewegung kontrollieren.
3. Zahleneingabe mit Tastatur, ausgeblendeten Pausentimer und Rückkehr testen.
4. Bildschirm sperren, Pausenalarm und Trainingszeit nach Rückkehr kontrollieren.
5. Story über das native Teilen-Menü speichern und einmal abbrechen; gespeicherte
   externe Kopie muss erhalten bleiben. Diese native Dateifreigabe ist lokal mit
   Tests abgesichert, aber hier nicht auf einem echten iPhone ausgeführt worden.

Der erfolgreiche Export ist kein signierter iPhone-Build und keine Garantie,
dass unter allen Gerätebedingungen keine weiteren Fehler auftreten.
