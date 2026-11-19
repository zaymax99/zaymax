# ZAYMAX – Nachprüfung nach dem Settings-Overlap

Stand: 23. September 2026, nach TestFlight 1.0.3 (32).
Alle folgenden Korrekturen sind **lokal, noch nicht in TestFlight 32**.
Kein Cloud-Build, Upload, Git-Push oder öffentlicher Release in dieser Runde.

## Vorgehen

Erneute Prüfung der Screens, gemeinsamen Controls und Dialoge, ergänzt durch
eine tatsächliche Browser-Sichtprüfung einschließlich der unteren Seitenbereiche.
Die vorher übersehene fehlende Trennung vor „Problem melden“ zeigt, warum reine
Style-/Unit-Tests keine vollständige visuelle Abnahme ersetzen.

## Korrekturen

- **Settings-Abstand (unmittelbar vorher korrigiert):** „Problem melden“ hat einen
  eigenen nicht schrumpfenden Container; oberhalb und unterhalb jeweils 14 pt.
  Browser-Messung bestätigt 14 px bei 320 und 393 px Displaybreite.
- **Tastaturmodus im Web:** Input → Button löschte den verzögerten Blur-Timer,
  ohne den Sichtbarkeitsstatus zurückzusetzen. Die Tab-Leiste konnte dauerhaft
  verschwinden, „Tastatur schließen“ blieb stehen. Reproduziert im Profil-Dialog;
  neuer Fokus setzt jetzt sowohl true als auch false. iOS-Hide-Timing unverändert.
- **Tastatur-Schließen-Button:** Beide Displayränder begrenzen das schwebende
  Control; lange/große Beschriftungen dürfen umbrechen und die Höhe mitwachsen.
- **Health:** Wachzeit, Tagesziel/Prozent und Wochenüberschrift/Datumsbereich
  erhalten begrenzte, umbrechbare Textpaare. Bei großer Systemschrift stehen
  Schrittzahl und Beschriftung unter dem Ring statt innerhalb seiner festen Höhe.
- **BMI:** Vier gleich breite, umbrechbare Legendenfelder verhindern, dass
  Kategorien bei großer Schrift ineinanderlaufen.
- **Profil-Entwurf:** Ein verspäteter Fokus-Read konnte `initialProfile` ändern
  und dadurch gerade eingegebene Werte im Formular ersetzen. Öffnen invalidiert
  solche Reads; während des Editierens werden sie nicht übernommen. Abbrechen
  lädt den aktuellen Speicherstand neu. Zwei Verhaltenstests waren vor dem Fix rot.
- **Aktives Training / Verlauf:** Belastungsoptionen, Verbesserungs-Badges und
  „Heute auslassen“ passen sich schmalem Platz/großer Schrift an. Abschluss- und
  Belastungsdialog berücksichtigen obere und untere Safe Area.
- **Story teilen:** Ein synchroner Guard verhindert zwei Capture-/Share-Aufrufe
  durch sehr schnelle Doppeltipps vor dem nächsten Render. Wiederholen nach einem
  Fehler bleibt möglich.
- **Home und Serie:** Auf Rückkehr nach Reset/Import werden alte Workout- und
  Session-Anzeigen vor dem neuen Read verworfen. Die Serienkarte verwirft zudem
  einen Stand vom Vortag. Bei gewöhnlichen Refresh-Fehlern ohne Datenersatz bleibt
  die bestehende Home-Liste weiterhin erhalten. Neue Tests reproduzierten den
  veralteten Stand zunächst und sind nach dem Fix grün.
- **Icon-Auswahl:** Auch der bislang feste Kopf ist jetzt Teil des Scrollbereichs;
  große Schrift kann Auswahl und Abschlussaktion nicht darunter wegdrücken.
- **Geburtstagsdialog:** Inhalt ist bei kleinen/kurzen Displays scrollbar;
  Ballons/Konfetti starten bei „Bewegung reduzieren“ keine Endlosschleifen mehr.
- **Onboarding:** „Überspringen“ ist während des Profil-Speicherns sichtbar und
  semantisch deaktiviert. Bestehender synchroner Schreibschutz bleibt erhalten.
- **Datenschutzansicht:** Versions-Fallback entspricht 1.0.3; Aufzählungspunkte
  sind nicht mehr auf eine feste, für große Schrift zu enge Breite beschränkt.

## Sichtprüfung im Browser

Hauptsächlich 320 × 740 px, ergänzend 393 × 852 px; Dialoge auch 320 × 480 px.
Keine echte iPhone-Tastatur oder Dynamic-Type-Simulation durch diese Viewports.

| Ansicht | Tatsächlich geprüft |
| --- | --- |
| Heute | Kopf, Hauptaktionen, kompakte/aufgeklappte Serie, Quick-Cards, Bibliothek bis zur letzten Aktion, Tab-Leiste |
| Tagebuch | Profil/BMI, Profil-Dialog öffnen/abbrechen, Trainingstage-Dialog, Notizeingabe und gespeicherte Notiz am Seitenende |
| Health | Leerdaten-/Web-Vorschau, Schlaf und Wochenanzeige, Erholung, Körperwerte, Aktivität, Schritte, Datenschutz-/Gesundheitshinweise am Ende |
| Einstellungen | Sprache, Timer, Einheiten, alle Sound-/Haptik-Optionen, Backup, Hilfe, Support und Löschbereich; keine destruktiven Aktionen ausgelöst |
| Support | Dialog und erreichbare Teilen-Aktion bei 320 × 480 px; kein Bericht versendet |
| Hilfe | Lesbarkeit der Karten und vollständiger Seitenabschluss |
| Historie / Übungsfortschritt | Vorhandene Einträge, Kennzahlen, Diagramm, Satzzeilen und Verbesserungen; älteste Einträge bis ans Ende |
| Neuer Workout-Editor | Leere Satzanzahl, Wechsel auf vier Sätze, 20,25 kg, zweite Übung, Satzkarten und untere Aktionen; Entwurf nicht gespeichert |
| Aktives Workout | Bestehende vier Sätze, letzte Eingabe, untere Aktionen; Timer bei Fokus verborgen, nach „Tastatur ausblenden“ wieder sichtbar |
| App-Icon-Dialog | Auswahlkarten, Header und erreichbare Abschlussaktion auch bei 320 × 480 px; Icon nicht gewechselt |

Editor-Satzkarten hatten in der gemessenen 320-px-Ansicht 113 px natürliche Höhe
und 6 px Abstand innerhalb jeder Übung, ohne Überschneidung. Der Health-Hinweis am
Seitenende lag vollständig oberhalb der Tab-Leiste. Keine Browser-Konsolenfehler
im Prüftab. Während Hot Reload verlorene Fokuszustände wurden nach Abschluss der
Codeänderungen erneut geprüft, nicht als bestätigte Produktfehler gewertet.

Bestehende Trainings-, Profil-, Journal- und Einstellungswerte wurden nicht bewusst
geändert. Kein vorhandenes Workout abgeschlossen, abgebrochen, gelöscht oder dupliziert.
Der einzige bearbeitete Workout-Entwurf war neu und wurde ohne Speichern verlassen.

## Automatisierte Prüfung

- **969 Tests bestanden**, 89 Testdateien grün. Ein vorhandener Auth-Gerüsttest
  übersprungen (90 Dateien, 970 Testfälle insgesamt).
- Vollständiges TypeScript (`tsc --noEmit`) und ESLint über App, Komponenten,
  Hooks, Libs, Tests und relevante Konfiguration ohne Fehler.
- `git diff --check` ohne Fehler; `expo install --check`: Abhängigkeiten aktuell.
- Abschließender lokaler iOS/Hermes-Export erfolgreich:
  `.expo/audit-ui-2026-09-23-final`.
- DE/EN/PL und Schriftfaktoren bis 3 in gerenderten Layoutvertrags-/Verhaltenstests.
  Diese Tests prüfen Props und Umbruchregeln, **nicht das tatsächliche native
  Pixel-Layout**. Ergänzend vorhandene Tests für Speicherfehler, schnelle Eingaben,
  Reset/Import, Timer, Benachrichtigungen, Health, Widget und Icon-Konfiguration.
- Zweite unabhängige Codeprüfung der Root-Fixes ohne weitere belegte Regression.

## Vor dem nächsten Release am echten iPhone

1. Einstellungen ganz nach unten scrollen: klare Trennung von Hilfe, Problem melden
   und Löschen; Supportdialog mit geöffneter Tastatur testen, ohne Bericht senden zu müssen.
2. Größte gewünschte iOS-Schriftgröße einstellen: Health/BMI, Icon-Auswahl,
   Trainingsabschluss, Verbesserungen und Tastatur-Schließen-Button kontrollieren.
3. Testtraining nutzen: Werte eingeben, Tastatur schließen, Timer im Vordergrund
   sowie bei Sperren/Entsperren testen; danach einmal abschließen und Story teilen.
4. „Bewegung reduzieren“ prüfen, ebenso native Materialdarstellung, Haptik und Sounds.
5. HealthKit, Notiz-Widget und tatsächlichen Homescreen-Icon-Wechsel am Gerät prüfen.

Ein lokaler Bundle-Export ist kein signierter Xcode-/TestFlight-Build. Vollständige
Fehlerfreiheit oder identisches natives Verhalten auf jedem Gerät wird nicht behauptet.
