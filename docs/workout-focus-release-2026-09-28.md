# ZAYMAX – Workout-Fokus und neue Klangwelten

Stand: 28. September 2026. Änderungen nur lokal; kein Cloud-Build, Upload,
Git-Push oder öffentlicher Release. Letzter bestätigter TestFlight-Stand bleibt
1.0.3 (32), der diese Änderungen noch nicht enthält.

## Umgesetzt

- Apple-Health-Tab inklusive Schritte, Schlaf, Erholung, Energie, Puls und
  Bio-Alter entfernt. Zugehörige Services, Dashboard-Komponenten, Hooks,
  Übersetzungen, native Bibliotheken und HealthKit-Konfiguration entfernt.
- Zwei symmetrische Tabs: Heute und Tagebuch. Die schwebende Glasleiste ist
  höchstens 300 pt breit, mit gleich großen Touch-Flächen, Safe-Area-Abständen,
  bestehender Animation, RTL- und Schriftgrößenbehandlung. Workout, Historie,
  Serien und Tagebuch bleiben schnell erreichbar; kein zusätzlicher Menüschritt.
- Drei eigene, neu synthetisierte Klangwelten: Seide (weich/warm), Blüte
  (hell/freundlich), Glas (klar/sanft). Keine Apple-Aufnahmen oder Samples.
  Sanfte Einschwing-/Ausklingphasen, harmonische Obertöne, zwei kurze Pulse am
  Pausenende und abgestufte Signale für Satz, Steigerung und Trainingsabschluss.
  Genau drei Varianten, zwölf kleine WAV-Dateien; IDs und Dauern unverändert.
- Klang-Einstellungen erklären den Charakter jeder Variante. Die Play-Tasten
  spielen den jeweiligen Pausenhinweis, ohne die Auswahl zu verändern. Master-
  und Einzelereignis-Schalter, Haptik und iPhone-Stummmodus bleiben erhalten.
- Datenschutztexte der App in DE/EN/PL auf lokale Trainings-, Tagebuch- und
  manuelle Profildaten angepasst. Kein Health-Zugriff mehr angekündigt.

## Daten erhalten

Workouts, Historie, aktive Einheit, Serien, Notizen, Einstellungen sowie manuell
eingegebene Körperwerte/BMI bleiben erhalten. Der manuelle BMI ist unabhängig
von Apple Health und wurde nicht gelöscht. Widget und alternative App-Icons
bleiben ebenfalls erhalten.

Nur zwei ausgediente lokale Health-Opt-in-Merker werden beim Start entfernt.
Alte Backups dürfen diese Merker noch enthalten, sie werden beim Import jedoch
nicht erneut gespeichert und in neuen Backups nicht exportiert. Die bestehenden
Validierungs-, Snapshot-, Datenersatz- und Rollback-Regeln bleiben bestehen.
Es werden keine Daten in Apples Health-App verändert oder gelöscht.

## Zusätzlich gefundene und behobene Fehler

- **Doppelte Trainingsansichten:** Zwei gleichzeitig vorhandene Workout-Screens
  konnten dieselbe Einheit zweimal abschließen und zwei Historieneinträge
  erzeugen. Ein Timer im älteren Screen konnte die beendete Session sogar wieder
  speichern. Reproduziert mit zwei tatsächlich gemounteten Screen-Instanzen.
  Speichern und Abbrechen prüfen jetzt unter dem Schreib-Lock Workout-ID und
  Startzeit; neue Sessions werden gesondert mit einem Vergleich des bisherigen
  Standes initialisiert. Abschluss prüft zusätzlich die Session-Identität in der
  Historie. Schnelle Start-/Fortsetzen-Doppeltipps und doppelte aktive Routen sind
  abgesichert. Eine alte Ansicht darf eine neuere Einheit nicht überschreiben
  oder abbrechen. Bestehende Backup-Generation-Guards bleiben bestehen.
- **Große Schrift:** Der Zurück-Button in den Einstellungen begrenzt nun seinen
  Text neben dem Icon, erlaubt Umbruch und wächst mit vertikalem Innenabstand.
  Das ist eine defensive Layout-Absicherung, kein behaupteter iPhone-Repro.
- **Upgrade-/Backup-Kompatibilität:** Alte Health-Merker blockieren keine
  unterstützten Backups; unbekannte oder beschädigte Inhalte werden weiterhin
  abgewiesen. Wiederholte Bereinigung betrifft ausschließlich diese zwei Merker.

## Prüfung

- **868 Tests bestanden**, 84 Testdateien grün; ein bestehender Auth-Gerüsttest
  übersprungen. Der kleinere Gesamtumfang gegenüber der letzten Runde entsteht
  durch die entfernten Health-Funktionen und deren Tests; neue Migration-,
  Klang-, Navigations- und Session-Identitätstests wurden ergänzt.
- TypeScript ohne Fehler; ESLint ohne Fehler/Warnungen; Diff-Whitespace-Prüfung
  sauber. Expo-Kompatibilitätsprüfung: Dependencies are up to date.
- Lockfile mit der im Projekt festgelegten pnpm-Version 9.12.0 aktualisiert,
  anschließend Installation mit eingefrorenem Lockfile geprüft. Keine pauschale
  SDK-/Paketaktualisierung.
- Tatsächliche Expo-iOS-Konfigurationsauflösung und native Autolinking-Ausgabe:
  kein HealthKit, keine Health-Zwecktexte oder Entitlements, kein ungenutztes
  Nitro-Modul. Widget-App-Gruppe, Icon-Plugins und Sound-Ressourcen bleiben
  erhalten. Auch das native Verifikationsskript prüft künftig auf Health-Reste.
- Finaler iOS-/Hermes-JavaScript-Export erfolgreich:
  `.expo/workout-focus-ios-final-2026-09-28`, 42 Assets einschließlich zwölf
  neuer Sounds. **Kein signierter Xcode-/IPA-Build.**
- WAV-Signalprüfung: kein Clipping, sanfte Enden, differenzierte Pegel,
  zwei getrennte Reminder-Pulse, kaum hochfrequente Energie, Varianten unterscheidbar.
  Diese Messung ersetzt keinen Hörtest auf iPhone-Lautsprecher/Kopfhörern.

## Tatsächliche Browser-Sichtprüfung

320 × 740 und 393 × 852 px, keine iOS-Simulation:

- Heute, zwei gleich breite Tabs (bei 320 px je 136 × 48 px), Serienkarte,
  Historie und Tagebuch bis zum Seitenende.
- Einstellungen einschließlich drei Klangvorschauen, Backup, Hilfe, Support
  und Löschbereich; keine Überschneidung beim Support-Button.
- Neuer, ungespeicherter Workout-Entwurf: Satzanzahl vollständig leeren, vier
  Sätze eingeben, `20,25` kg eingeben, Tastatur-Schließen-Control, ohne Speichern
  verlassen. Browser-Locator-Fokus war unzuverlässig; direkte UI-/Tastatureingabe
  wurde danach erfolgreich geprüft, nicht als App-Defekt gewertet.
- Bestehendes Training nur geöffnet: letzte Eingabe fokussieren, Timer-Dock
  verschwindet; nach Schließen der Eingabe erscheint er wieder. Keine Sätze
  abgehakt, kein vorhandenes Training beendet/abgebrochen oder Plan verändert.
- Keine Browser-Konsolenfehler. Bestehende RN-Web-Deprecation-Hinweise und die
  erwartete fehlende Web-Push-Unterstützung sind keine native iPhone-Prüfung.

Screenshots: `.expo/workout-focus-review-2026-09-28/`.
Hörvorschauen: `.expo/sound-previews-2026-09-28/` – je Variante Satz →
Steigerung → Pausenende → Trainingsabschluss bei App-Wiedergabepegel.

## Vor dem öffentlichen Release noch am iPhone prüfen

1. Neuen nativen TestFlight-Build erstellen – ein reines OTA-Update entfernt
   HealthKit nicht aus dem bereits installierten Build und ersetzt nicht dessen
   gebündelte Mitteilungstöne.
2. Update über Build 32 installieren: bestehende Pläne/Historie/Notizen/Serie und
   manuelle Profildaten prüfen. Kein Health-Tab und keine Health-Abfrage.
3. Seide, Blüte, Glas mit normaler Lautstärke und Stummmodus anhören; sanft soll
   trotzdem im Trainingsalltag wahrnehmbar sein. Ggf. Kopfhörer separat testen.
4. Jede Sound-Kategorie sowie Master-/Haptik-/Timer-Schalter testen. Pausenende
   im Vordergrund, Hintergrund und bei gesperrtem Bildschirm prüfen; für Letzteres
   Benachrichtigungen aktivieren. Nicht mit Critical Alerts verwechseln.
5. Training starten, Werte bearbeiten, Gerät sperren, fortsetzen, beenden. Genau
   ein Historieneintrag; Rückkehr darf die alte Einheit nicht wieder starten.
6. Große Systemschrift, „Bewegung reduzieren“ und „Transparenz reduzieren“ sowie
   native Glaswirkung prüfen. Browser-Vorschau bildet diese nicht vollständig ab.
7. App-Store-Texte, Screenshots und öffentliche Datenschutzseite auf entfernte
   Health-Versprechen prüfen/aktualisieren. Historische Release-Unterlagen im
   Repository wurden bewusst nicht umgeschrieben; Apple-Konto, öffentliche
   Website und Store-Metadaten wurden in dieser Runde nicht verändert.

Erst nach diesen Gerätetests ist eine belastbare Release-Abnahme möglich.
