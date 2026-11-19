# ZAYMAX: vertiefte Fehlerprüfung

Stand: 29. September 2026. Lokale Korrekturen, kein Git-Push, signierter Build,
TestFlight-Upload oder öffentlicher Release. Bestehende Datenformate bleiben
erhalten; gespeicherte Altdaten werden nicht nachträglich umgeschrieben.

## Nachgewiesene Fehler

- **Letzte Eingabe beim Verlassen:** Eine unmittelbar vor dem Zurückgehen
  geänderte Wiederholungszahl konnte vor dem nächsten React-Speichereffekt
  verloren gehen. Noch nicht eingereihte aktuelle Session-Snapshots werden beim
  Unmount gesichert. Abgeschlossene, abgebrochene, ersetzte oder fremde Sessions
  werden dabei nicht wiederhergestellt.
- **Abschlusswarnung:** Sehr schnelles Abhaken/Zurücknehmen und Beenden konnte
  veraltete Satzstände verwenden. Die Warnung zählt jetzt den aktuellen Snapshot.
- **Editor während Speichern:** Eingaben blieben während eines ausstehenden
  Schreibvorgangs veränderbar, obwohl ein älterer Snapshot gespeichert wurde.
  Während dieses Vorgangs sind Formularänderungen gesperrt; nach einem Fehler
  bleiben die Eingaben erhalten und wieder bearbeitbar.
- **Veraltete Antworten:** Ein verspätetes Editor-Speichern oder Abbrechen des
  Trainings konnte nach Verlassen der Seite navigieren oder eine Meldung auf der
  nächsten Seite öffnen. Die Rückmeldung ist an den ursprünglichen Seitenfokus
  gebunden; der angeforderte Datenvorgang selbst kann weiterhin sicher enden.
- **Historie und Rekorde:** Übersprungene bzw. nicht ausgeführte alte Sätze
  konnten Bestleistungsvergleiche, „Letztes Mal“ und abgeleitete alte Summen
  verfälschen. Nur tatsächlich ausgeführte Sätze zählen als Vergleich. Bereits
  gespeicherte explizite Zusammenfassungen bleiben erhalten.
- **Zeitzonen in Datumsstrings:** Textsortierung konnte gültige Zeitpunkte mit
  verschiedenen UTC-Offsets falsch ordnen. Sortiert wird nach dem tatsächlichen
  Zeitpunkt; ungültige ältere Datumswerte werden nicht gelöscht.
- **Doppelte Streak-Tage:** Alte doppelte Abschlüsse einer Session mit
  verschiedenen Historien-IDs konnten über Mitternacht zwei Tage gutschreiben.
  Die Session wird einmalig ihrem frühesten gültigen Abschluss zugeordnet,
  unabhängig von der gelieferten Reihenfolge. Die vereinbarte Regel bleibt:
  abgeschlossenes Training plus mindestens ein ausgeführter Satz.
- **Sofort stumm:** Das Ausschalten aller Klänge wartete auf langsame
  Mitteilungsvorgänge. Laufende und noch ladende Klänge werden jetzt sofort
  gestoppt.
- **Uhrkorrektur und Klänge:** Eine zurückgestellte Systemuhr konnte die
  Klangbegrenzung ungewöhnlich lange sperren. Rückwärtssprünge blockieren
  nachfolgende Hinweise nicht mehr.
- **iOS-Tastaturgröße:** Änderungen an einer bereits sichtbaren Tastatur wurden
  nicht berücksichtigt. Schwebende Steuerelemente folgen nun auch Änderungen
  des Tastaturrahmens, ohne verspätete Ereignisse als erneutes Öffnen zu deuten.
- **Einstellungen nach Wiederherstellung:** Eine schon eingereihte alte Auswahl
  konnte zurückgespielte Einstellungen überschreiben oder nach dem Löschen neu
  anlegen. Generationsprüfungen sichern die Schreibqueue ab. Eine neue
  Einstellungsseite lässt Änderungen erst nach einem aktuellen Lesevorgang zu;
  Lesefehler bieten einen erneuten Versuch. Veraltete Erfolge, Warnungen und
  Haptik nach Verlassen/Wiederbetreten werden unterdrückt.
- **Bestätigungen in der PC-Vorschau:** React Native Web führt native
  `Alert.alert`-Aufrufe nicht aus. Bestätigungen und Fehlermeldungen erscheinen
  jetzt über einen gemeinsamen Web-Dialog. iOS/Android erhalten unverändert ihre
  bisherigen nativen Dialoge. Escape, Enter, Fokus, doppelte Klicks, Folge-Dialoge
  und das Aufräumen des Dialog-Hosts sind abgesichert.
- **Web-Bedienhilfen:** Abgehakte Sätze waren optisch erledigt, meldeten im
  Browser aber keinen gesetzten Checkbox-Zustand. Explizite ARIA-Zustände und
  fehlende Buttonrollen für Satz- und Abschlussaktionen sind ergänzt.

## Prüfung mit getrennten Browser-Testdaten

Die Prüfung verwendet ausschließlich synthetische Daten auf einer neuen lokalen
Origin `zaymax-audit-20260929.localhost:8081`. Vorhandene Nutzertrainings auf
localhost und 127.0.0.1 bleiben unverändert.

Geprüft: manuelle Profileingabe, Tagebucheintrag speichern, Trainingstage wählen,
Workout erstellen, Satzanzahl vollständig leeren und erneut eingeben, Gewichte
20,25/30,15 kg, Workout duplizieren, Übung auslassen/wieder aufnehmen, Satz
abhaken, Training verlassen und fortsetzen. Nach einem Neuladen wird die aktive
Session samt Zeit und Satzstand wieder geöffnet. Ein vorzeitiger Abschluss mit
einem erledigten Satz wurde über Warnung und Trainingsgefühl bis in die Historie
durchgespielt: genau ein Satz, korrektes Volumen und Serie 1. Escape bricht nur
den Bestätigungsdialog ab. Pausenzeit und Stummschaltung bleiben nach erneuter
Navigation erhalten.

Startseite, Einstellungen, Datenschutz und Abschlussdialog bei 320 px Breite,
Verlauf zusätzlich bei 393 px gesichtet. Keine verbleibenden Überlappungen in
den geprüften Ansichten. Bilder liegen in
`.expo/deep-audit-review-2026-09-29/` (`finish-confirmation-320.png`,
`settings-bottom-320.png`, `history-393.png`). Test-Tab geschlossen und temporäre
Viewport-Größe zurückgesetzt. Kein tatsächliches externes Teilen und keine
Löschung vorhandener Nutzerdaten.

## Abschließende technische Prüfung

- **1.074 Tests bestanden**, ein bestehender Auth-Gerüsttest übersprungen;
  90 erfolgreiche Testdateien, eine übersprungene. Gegenüber dem Ausgangsstand
  dieser Runde sind 81 neue Regressionen hinzugekommen.
- TypeScript und vollständiger ESLint-Lauf ohne Fehler oder Warnungen;
  Whitespace-Prüfung sauber.
- Finaler iOS/Hermes-Export erfolgreich: 42 Assets, etwa 5,51 MB Bundle,
  `.expo/deep-audit-ios-final-2026-09-29/`. Das ist kein signierter iPhone-Build.
- Unabhängiger Gegencheck des Session-Unmount-Flushs sowie der Editor-/Abbruch-
  Rückmeldungen; die dort zusätzlich gefundenen Fälle wurden ebenfalls behoben.
- Während der Integration gab es vorübergehende Hot-Reload-Importfehler, solange
  das neue Alert-Modul noch nicht geschrieben war. Nach Integration und Neuladen
  keine neuen Laufzeitfehler im durchgespielten Browserablauf. Bestehende
  Expo/RN-Web-Hinweise zu Style-APIs und Web-Mitteilungen bleiben unverändert.

## Prüfgrenzen

Automatisierte Tests und eine Browseransicht ersetzen keinen realen iPhone-Test.
Vor einem Release verbleiben insbesondere native Tastatur/Glasdarstellung,
VoiceOver, Haptik und alle drei Klänge, Sperrbildschirm-Pausenalarm, Widget,
alternative App-Icons und das native Teilen-/Dateimenü zur Geräteabnahme.
Es wird keine vollständige Fehlerfreiheit für alle Gerätebedingungen behauptet.
