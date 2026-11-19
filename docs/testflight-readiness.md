# ZAYMAX: TestFlight-Vorbereitung

**App-Store-Prüfung eingereicht, 29. September 2026, 01:51 Uhr MESZ:**
Version 1.0.3 / Build 33 jetzt **WAITING_FOR_REVIEW**. Auf ausdrücklichen
Nutzerwunsch **automatische Veröffentlichung nach Apples Freigabe** aktiviert
und zurückgelesen (`AFTER_APPROVAL`). Submission
`576b0e65-a56e-4a05-8846-fc05c7192ffb`. Die folgenden Angaben zur Vorbereitung
mit manueller Veröffentlichung und ausstehender Einreichung sind historische
Stände. App und Build wurden für die Einreichung nicht verändert.

**App-Store-Entwurf vorbereitet, 29. September 2026:** Version 1.0.3 mit Build 33,
manueller Veröffentlichung, DE/EN/PL-Metadaten und aktualisierten Review-Hinweisen
in App Store Connect gespeichert. Nicht eingereicht oder veröffentlicht. Die
veralteten Screenshots wurden nur aus dem neuen Entwurf entfernt. Vier aktuelle
Store-Bilder sind erstellt und von Apple vollständig verarbeitet (1242 × 2688,
RGB, Original-UI, ohne private Körperwerte). Die finale Geräte-/Kontoprüfung
und die Freigabe zur Einreichung stehen noch aus. Übergabe:
[app-store-release-1.0.3-preparation.md](app-store-release-1.0.3-preparation.md).

**Aktueller TestFlight-Stand: 1.0.3 (33)**, am 29. September 2026 um 01:06 Uhr
MESZ direkt bei Apple als **VALID / IN_BETA_TESTING** bestätigt. Der aktuelle
lokale Stand einschließlich aller unten genannten September-Nachprüfungen ist
jetzt enthalten. 1.074 Tests erneut erfolgreich; signierte IPA separat auf
aktuelle Klänge, Icons, Widget, Audit-Marker und vollständige HealthKit-Entfernung
geprüft. Keine weiteren Appänderungen für den Upload, kein Git-Push und keine
öffentliche Veröffentlichung. Build-/Uploadnachweis und iPhone-Checkliste:
[testflight-2026-09-29.md](testflight-2026-09-29.md).
Die folgenden „nur lokal“-Angaben beschreiben den damaligen Prüfzeitpunkt.

**Neueste vertiefte Fehlerprüfung, 29. September 2026 – nur lokal:** Letzte
Workout-Eingaben, schnelle Abschlüsse, Editor-Speichern, verspätete Navigation/
Warnungen, Historien-/Rekordvergleiche, doppelte Streak-Tage, Einstellungen nach
Datenersetzung, Sofort-Stummschaltung und iOS-Tastaturgrößen abgesichert.
Browser-Bestätigungen und Checkbox-Zustände funktionieren nun ebenfalls.
**1.074 Tests bestanden** (81 neue Regressionen), ein bestehender Auth-Test
übersprungen; TypeScript, ESLint und finaler iOS/Hermes-Export erfolgreich.
Isolierte Browser-Abläufe und schmale Ansichten erneut geprüft. Kein neuer
Build/Upload oder Git-Push. Details und Geräteabnahme:
[deep-bug-audit-2026-09-29.md](deep-bug-audit-2026-09-29.md).

**Neueste Trainingsdesign-Runde, 28. September 2026 – nur lokal:** Ruhigere
Satzkarten, zusammenhängender Abschluss, klarere Historie, kompaktere Home-/
Serienanzeige und fokussierte Diagramme. Diagramm-Messgröße, fehlende Ersatzicons,
temporäre Story-Dateien sowie schmale Home-Umbrüche korrigiert.
**993 Tests bestanden**, ein bestehender Auth-Test übersprungen; TypeScript,
ESLint und finaler iOS/Hermes-Export erfolgreich. Browser-End-to-End mit isolierten
Testdaten bei 320/393 px geprüft. Kein Build/Upload oder App-Code-Push.
Details und iPhone-Abnahme: [training-design-audit-2026-09-28.md](training-design-audit-2026-09-28.md).

**Neueste UI-/Backup-Runde, 28. September 2026 – App nur lokal:** Klarere
Workout-Hierarchie, ruhigere Inhaltskarten und bündige Einstellungszeilen.
Zusätzlich interne Export-/Importreste, gleichzeitige Dateivorgänge und
missverständliche Backup-Erfolgsmeldungen abgesichert. Prüfstand und iPhone-
Abnahme: [final-polish-2026-09-28.md](final-polish-2026-09-28.md).
930 Tests bestanden, ein bestehender Auth-Test übersprungen; TypeScript, ESLint
und finaler iOS/Hermes-Export erfolgreich. Kein neuer TestFlight-Build oder
App-Code-Push für diese Runde. Nur öffentliche Datenschutz-/Supporttexte wurden
im separaten Pages-Checkout aktualisiert.

**Neuester Nachtrag, 28. September 2026 – nur lokal:** „Problem melden“ vollständig
entfernt, Datenschutz/Hilfe auf Website-Kontakt angepasst. Zusätzlich drei
reproduzierte Fehler bei Pausenalarm, Profilformular und Historie behoben.
858 Tests bestanden, 1 bestehender Auth-Test übersprungen; TypeScript, ESLint und
iOS/Hermes-Export grün. Browser-Abstände bei 320/393 px geprüft. Kein neuer
Build/Upload. Details und noch offene Website-/iPhone-Prüfung:
[support-removal-audit-2026-09-28.md](support-removal-audit-2026-09-28.md).

**Aktuell, 28. September 2026 – nur lokal:** Workout-Fokus ohne Apple Health,
drei überarbeitete Klangwelten, kompakte Zwei-Tab-Navigation und Schutz vor
doppelten/reanimierten Trainingssessions. 868 Tests bestanden; TypeScript,
ESLint, native Konfigurations-/Autolinking-Prüfung und finaler iOS/Hermes-Export
grün. Kein neuer signierter Build oder Upload. Änderungen und iPhone-Abnahme:
[workout-focus-release-2026-09-28.md](workout-focus-release-2026-09-28.md).
Die folgenden Health-Angaben dokumentieren ältere Builds und sind historisch.

**Weitere gründliche Nachprüfung, ebenfalls nur lokal:** Nach dem gemeldeten
Settings-Overlap wurden zusätzliche Layout-, Dialog-, Tastatur- und asynchrone
UI-Fehler korrigiert. 969 Tests bestanden; TypeScript, ESLint und abschließender
iOS/Hermes-Export grün. Tatsächliche Browser-Sichtprüfung der Hauptseiten und
Seitenenden bei schmalen Viewports. Befunde, Grenzen und iPhone-Checkliste:
[ui-regression-audit-2026-09-23.md](ui-regression-audit-2026-09-23.md).
Diese Fixes sind **noch nicht in TestFlight 32**; kein neuer Build/Upload gestartet.

**Nachtrag nach dem iPhone-Test von Build 32, nur lokal:** „Problem melden“ hat
jetzt einen eigenen nicht schrumpfenden Layout-Container mit 14 pt Abstand zur
Datenschutz-Karte; zum Löschen-Bereich bleiben ebenfalls 14 pt. Browser bei 320
und 393 px geprüft, 74 relevante Tests sowie TypeScript/ESLint grün. Noch kein
neuer Build/Upload für diesen gezielten Abstandsfix.

**Aktueller TestFlight-Stand: 1.0.3 (32)** wurde am 23. September um 15:31 Uhr MESZ
von Apple als **VALID / IN_BETA_TESTING** bestätigt. Enthält Feedback, Serien, QoL
und die erneute Gesamtprüfung. Build-/Submission-IDs und IPA-Prüfung:
[testflight-feedback-2026-09-23.md](testflight-feedback-2026-09-23.md).
Keine öffentliche App-Store-Veröffentlichung und kein Git-Push.

**Erneute Gesamtprüfung nach QoL, in Build 32 enthalten:** Speicher-Races, schnelle
Editor-Eingaben, Start-/Sprach-Lifecycle, Reset-/Health-Anzeigen und Feedback
zusätzlich abgesichert. Bericht: [full-app-audit-2026-09-23.md](full-app-audit-2026-09-23.md).

**Zusätzlich in Build 32:** Workout duplizieren, +30 Sekunden Pause,
globaler Haptik-Schalter, nächster Trainingstag und freiwilliger Supportbericht.
Details: [quality-of-life-2026-09-23.md](quality-of-life-2026-09-23.md).

**Neu in Build 32:** Pausentimer-Schalter, drei personalisierbare
Klangwelten und Trainingsserien. Details und iPhone-Prüfliste:
[feedback-streaks-2026-09-23.md](feedback-streaks-2026-09-23.md).
Diese Features fehlen in Build 31; ExpoAudio ist im neuen nativen Build 32 enthalten.

**Vorheriger TestFlight-Stand vom 23. September: 1.0.3 (31)** ist erfolgreich gebaut,
hochgeladen und von Apple als **VALID / IN_BETA_TESTING** bestätigt.
Build-/Submission-IDs und Paketprüfung stehen in
[testflight-2026-09-23.md](testflight-2026-09-23.md). Kein öffentlicher Release,
kein Git-Push. Die folgenden Angaben zu Build 30 sind historisch.

Die aktuelle Design-/Bugfix-Runde ist
in [design-refinement-2026-09-23.md](design-refinement-2026-09-23.md) dokumentiert.
Diese Änderungen sind noch **nicht** im unten beschriebenen Build 30 enthalten.
Die anschließende gründliche Fehlerprüfung ist separat in
[bug-audit-2026-09-23.md](bug-audit-2026-09-23.md) dokumentiert. Beide Runden sind
jetzt in Build 31 enthalten.

Prüfstand: 11. September 2026. Dies dokumentiert lokale Prüfungen und offene
Release-Schritte, keine Garantie für eine Apple-Freigabe. Der vom Nutzer
freigegebene Produktionsbuild **1.0.3 (30)** ist bei EAS erfolgreich fertig.
Der Upload ist abgeschlossen und Apple bestätigt **VALID / IN_BETA_TESTING**
für interne TestFlight-Tests. Kein öffentlicher App-Store-Release und kein Git-Push.

## Korrekturen nach dem iPhone-Test von Build 29 — Build 30 in TestFlight verfügbar

Der aktuelle Arbeitsstand enthält zwei nachträgliche Korrekturen, die **nicht**
in Build 29 enthalten sind:

- Der native SVG-Gradient ersetzt die Alpha-Komponente aus `stopColor` durch
  `stopOpacity`. Der bisherige RGBA-Stop wurde dadurch auf iOS weiß und deckend.
  Alle Reflexionsstops verwenden jetzt explizite Opazität (maximal 4,5 Prozent)
  und eine deckende Basisfarbe. Karten-/Fallback-Flächen sind etwas transparenter;
  dunkles natives Liquid Glass und barrierefreie deckende Fallbacks bleiben erhalten.
- Health-Fokus und Rückkehr aus dem Hintergrund laden still nach, ohne oben eine
  Ladekarte einzufügen oder den nativen Pull-Indikator zu starten. RefreshControl
  und ScrollView bleiben stabil; der Header hat keine Positionsanimation mehr.

Prüfung des neuen Standes: **506 Tests bestanden**, ein bestehender Gerüsttest
übersprungen; TypeScript und ESLint sauber. Die neuen Tests führen die echte
native SVG-Alphaextraktion aus und prüfen Health-Fokus, Resume, echte Pull-Gesten,
unterbrochenes Laden und barrierefreie Materialien. Browser bei normaler und
320-Pixel-Breite geprüft; keine neuen Konsolenfehler. iOS-JavaScript/Hermes-Export
erfolgreich nach `.expo/glass-health-ios-check` (kein neuer nativer Xcode-Build).

Noch am iPhone mit einem neuen Build prüfen: Materialwirkung, wiederholter Wechsel
Heute ↔ Health, Sperren/Entsperren, Button-Refresh sowie Wechsel während Pull-to-refresh.
Der Nutzer hat anschließend den neuen TestFlight-Build freigegeben. EAS hat
**1.0.3 (30)** mit Build-ID `7514cb1d-697b-4496-8871-b3db3bf6ebcb`
am 11. September um 23:50 Uhr MESZ erfolgreich abgeschlossen (`FINISHED`).
Die Apple-Vorprüfung und beide Provisioning-Profile wurden diesmal ohne den
lokalen Token-Zeitfehler geprüft. Keine neuen Schlüssel oder Profile erzeugt.
Genau dieser neue Build wurde für Submission
`4acb322c-c596-4a4f-b595-8cde52dcc662` ausgewählt, nicht Build 29.
Die Submission wurde am 11. September um 23:54 Uhr MESZ mit **FINISHED**
abgeschlossen. Danach bestätigt Apple für **1.0.3 (30)**:
`processingState: VALID`, `internalState: IN_BETA_TESTING`, nicht abgelaufen,
mit genau der oben genannten Build- und Submission-ID. Externe Betaprüfung
wurde nicht gestartet (`READY_FOR_BETA_SUBMISSION`); kein öffentlicher Release.

Prüfung der tatsächlichen IPA von Build 30: Haupt-App und Notes-Extension tragen
beide **1.0.3 (30)**. HealthKit-Zwecktexte, signierte HealthKit-Berechtigung,
gemeinsame App Group und vier alternative Icon-Assets sind enthalten. Im echten
Hermes-Bundle sind `health-header`, `health-loading-indicator` und `pullRefreshing`
vorhanden; alle drei fehlen in der zuvor archivierten IPA von Build 29.
Die Disassemblierung bestätigt außerdem `reflectionOpacity: 0.045` im Designsystem.
Damit sind die neuen Korrekturen auch im gebauten Paket nachgewiesen.

## Upload-Versuch nach Freigabe

Am 11. September wurde der TestFlight-Upload vom Nutzer freigegeben. Nach der
erneuerten Apple-Anmeldung wurde auf ausdrücklichen Nutzerwunsch ein neuer
App-Store-Connect-Schlüssel mit Rolle **APP_MANAGER** erzeugt und der Haupt-App
für EAS Submit zugeordnet. Der alte Schlüssel wurde weder gelöscht noch widerrufen.
Die Upload-Konfiguration enthält die verifizierte `ascAppId` **6802030763**.
Keine Änderung an App-Version oder App-Funktionen.

Die zunächst als ungültiger Schlüssel eingeordnete **Apple-401-Meldung** wurde
weiter eingegrenzt: Die lokale Uhr liegt etwa 2–3 Sekunden vor Apple. EAS 23
und der probeweise verwendete EAS 24.3 signieren mit exakt 1.200 Sekunden
Gültigkeit. Ein direkter, lesender Apple-Aufruf mit demselben neuen Schlüssel
liefert damit **401**, mit 600 Sekunden Gültigkeit und ansonsten unveränderten
Angaben dagegen **200** für die richtige Zaymax-App. Auch der gesamte
nicht-interaktive EAS-Statusaufruf funktioniert mit dieser ausschließlich
prozesslokalen Verkürzung. Kein Schlüsselmaterial wurde ausgegeben oder in
Projektdateien geschrieben; Systemuhr und installierter CLI-Code bleiben
unverändert. Ein Schlüsseldefekt ist durch die ursprüngliche 401-Meldung allein
nicht belegt.

Der verifizierte Apple-Status vor dem neuen Upload: live **1.0.2 (25)**,
keine Version in Prüfung oder zur Veröffentlichung vorgemerkt, **1.0.3 (27)**
im internen TestFlight-Test. Die nicht-interaktive Build-Vorbereitung reservierte
Nummer **28**, brach aber vor einem Cloud-Build an derselben lokalen
Authentifizierung ab. Der anschließende interaktive Build nutzte die gültige
Apple-Sitzung, prüfte beide Signierungsprofile und Zertifikate erfolgreich
und meldete keine Änderungen an Capabilities oder App Groups.

Erster Cloud-Build dieses Release-Ablaufs: **1.0.3 (29)**,
`6316deb0-9428-4da9-b367-cfcf70262927`, gestartet am 11. September 2026,
abgeschlossen um 23:24 Uhr MESZ mit Status **FINISHED** und ohne Buildfehler.
Genau diese Build-ID wurde für Submission
`598069dd-31d6-49df-9be0-308a6a3e4326` ausgewählt. Cloud Submit erhält nur die
zugewiesene EAS-Schlüssel-ID und erzeugt seine Anmeldetokens serverseitig;
`--no-auto-testflight-setup` vermeidet neue automatische Testgruppen.

Submission **FINISHED** am 11. September um 23:28 Uhr MESZ. Anschließender
direkter Apple-Status über den zeittoleranten, lesenden EAS-Aufruf:
**1.0.3 (29)**, `processingState: VALID`, `internalState: IN_BETA_TESTING`,
`externalState: READY_FOR_BETA_SUBMISSION`, nicht abgelaufen, passende Build-
und Submission-ID. Externe Betaprüfung wurde nicht eingereicht; die öffentliche
Version bleibt **1.0.2 (25)**.

Auch die tatsächlich erzeugte IPA wurde lesend überprüft: Haupt-App und
ausführbare Notes-Widget-Extension enthalten **1.0.3 (29)**, beide haben die
passende signierte App Group. Die Haupt-App enthält beide HealthKit-Zwecktexte
und die signierte HealthKit-Berechtigung. Alle vier alternativen Icons stehen
im Info.plist und im kompilierten Asset-Katalog. Diese Paketprüfung ersetzt
nicht die unten aufgeführten Funktionstests auf einem echten iPhone.

Für spätere lokale CLI-Aufrufe empfiehlt sich die Synchronisierung der
Windows-Uhr in den Datum-/Uhrzeit-Einstellungen. Ein erneuter Schlüsselwechsel
ist wegen des nachgewiesenen Zeitproblems nicht erforderlich.

## Version und bestehender Build

- `app.config.ts` und `package.json`: **1.0.3**, Bundle-ID `com.app.zaymax`.
- Vorheriger bei EAS lesend geprüfter Produktionsbuild: **1.0.3 (27)**, Status
  `FINISHED`, erstellt am 9. September 2026. Build-ID:
  `7cc53099-ceb1-4c40-b8cc-7eef4ef30a38`.
- Apples öffentliche deutsche Store-Abfrage lieferte am Prüfdatum **1.0.2**,
  veröffentlicht am 29. August 2026. Der anschließend authentifiziert gelesene
  Connect-Status bestätigt **1.0.2 (25)** als Live-Version; kein weiterer Stand
  wartet auf Prüfung oder Veröffentlichung.
- Vor einem weiteren Upload in App Store Connect prüfen, ob **1.0.3** noch
  weitere Builds annehmen kann. Falls diese Version inzwischen genehmigt und
  geschlossen wurde, müssen App-Version und Store-Version zusammen erhöht
  werden. Hier wurde kein vorsorglicher Versionssprung vorgenommen.
- Die Buildnummer verwaltet EAS entfernt; `production.autoIncrement` ist aktiv.
  Die endgültige neue Nummer kommt aus EAS. Eine lokale Config-Introspection mit
  Buildnummer `1` ist bei dieser Konfiguration nicht die finale Store-Buildnummer.
- Build 27 belegt nicht, dass die aktuellen lokalen Änderungen darin enthalten
  sind. Den später neu erzeugten Build anhand seiner **eigenen ID** auswählen;
  nicht versehentlich einen älteren Build erneut einreichen.

## Lokal überprüft

Abschließender Lauf nach allen Korrekturen:

- **480 Tests bestanden**, ein bereits vorher deaktivierter Authentifizierungs-
  Gerüsttest bleibt übersprungen. Vollständiger Lauf während Build 29;
  enthält auch die neun zusätzlichen Prüfungen für die Schlafphasen-Ausrichtung.
- TypeScript (`tsc --noEmit`) und ESLint für `app`, `components`, `hooks`, `lib`
  sowie `tests`: ohne Fehler oder Warnungen.
- Produktions-JavaScript für iOS erfolgreich exportiert nach
  `.expo/testflight-ios-check`: 1 Hermes-Bundle, 30 Assets. Das ist ausdrücklich
  kein signiertes iPhone-Binary und keine Xcode-Kompilierung.
- Frische Browser-Sitzung nach Neuladen und Tab-Wechsel: keine neuen
  Konsolenfehler, nur die unten genannten vier SDK-Kompatibilitätshinweise.
- Git-Diff auf Leerzeichenfehler geprüft, Windows-Zeilenenden berücksichtigt.

### App-Audit und behobene Fehler

- **Kleine Displays und große Schrift:** Zahlenfeld-Beschriftungen und +/-
  überlappten im aktiven Training. Die Felder ordnen sich jetzt bei Platzmangel
  untereinander an; Beschriftungen und Bedienelemente haben eigene Bereiche.
  Editor, BMI-Karten, Profilformular, Tagebuch-Widget-Zeile und Verlaufszeilen
  können Texte und Werte umbrechen. Häufige Steuerflächen sind mindestens 44 px.
- **Tastatur und Modals:** Die Tageauswahl ist scrollbar; ihre Aktionen bleiben
  erreichbar. Die doppelte Reservierung der iOS-Tastaturhöhe in Editor und
  Profilformular wurde entfernt. Der Pausentimer bleibt während der Zahleneingabe
  ausgeblendet, ohne den laufenden Countdown anzuhalten.
- **Abschluss und Abbruch:** Verspätete Abschluss-Tipps erzeugen keine zweite
  Historie und keine wiederauferstandene aktive Session. Der Pausentimer läuft
  nicht hinter dem erfolgreichen Abschlussfenster weiter. Ein verspäteter
  Abschluss nach Abbruch wird ignoriert.
- **Zahleneingabe:** +/- aktualisiert auch ein fokussiertes Feld sichtbar,
  ohne begonnene Komma-Eingaben zu verlieren. Lange Gewichte mit zwei
  Nachkommastellen bleiben eingabefähig.
- **Vergleichswerte:** Nach einer übersprungenen Übung wird die letzte wirklich
  ausgeführte Leistung für „Letztes Mal“ herangezogen, nicht eine inzwischen
  veränderte Vorlage.
- **Teilen-Grafik:** Die Story skaliert Schrift, Abstände und Dekoration gemeinsam
  mit ihrer tatsächlichen Vorschau-Breite. Der Inhalt wurde zuvor in einer zu
  kleinen Fläche abgeschnitten. Die Exportauflösung berücksichtigt die
  unterschiedlichen Pixel-/Punkt-Einheiten von iOS und Web/Android; Ziel bleibt
  1080 × 1920 px. Die Grafik selbst hat feste Typografie, die App-Bedienelemente
  berücksichtigen weiterhin die Systemschrift.
- **Veraltete Ladeantworten:** Einstellungen, Startseite und Verlaufsseiten
  überschreiben neuere Ansichten nicht mit verspäteten Antworten. Schutz und
  Löschen sind gegen schnelle Mehrfach-Tipps abgesichert; beim Bestätigen wird
  erneut geprüft, ob der Plan inzwischen geschützt oder aktiv ist. Ein reines
  Startseiten-Refresh löscht keine aktive Session.
- **App-Rückkehr:** Die Wiederherstellung prüft vor der Navigation erneut
  Workout-ID und Startzeit. Antworten nach Abschluss, Routenwechsel, Unmount
  oder einem neueren Vordergrund-Check öffnen kein altes Training. Auch der
  Startup-Check ist jetzt rein lesend. Das kurze Cold-Start-Intro bleibt gleich.
- **PC-Vorschau:** Die Tab-Leiste verwendet den auf der jeweiligen Plattform
  unterstützten Richtungsstil. Die zwei echten Web-Style-Fehlermeldungen wurden
  damit korrigiert. Hinweise der bestehenden SDK-Version zu alten Shadow-,
  Pointer-Events-/Image-Tint-APIs und Web-Push-Unterstützung sind keine bestätigten
  iOS-Laufzeitfehler; sie wurden nicht durch riskante Dependency-Upgrades versteckt.

Die Browserkontrolle erfolgte mit echten vorhandenen Ansichten bei 320 px und
normaler Vorschau-Breite. Vorhandene Trainingswerte, Notizen, Profilangaben und
Sprache wurden dabei nicht geändert und kein Training beendet oder abgebrochen.
Große Systemschrift sowie DE/EN/PL-Randfälle wurden zusätzlich über gerenderte
Komponenten-/Layouttests abgesichert. Browser-/Mocktests ersetzen keine native
Tastatur-, HealthKit-, Widget-, Glass- oder Share-Sheet-Prüfung.

### Native Konfiguration

- Expo SDK 54 meldet bei `expo install --check` passende Abhängigkeiten. Es wurden
  keine Abhängigkeiten installiert oder aktualisiert.
- Das feste EAS-Image `macos-sequoia-15.6-xcode-26.0` ist weiterhin offiziell
  dokumentiert und verwendet Xcode 26 / iOS-26-SDK. Damit ist die seit April 2026
  geltende SDK-Mindestanforderung berücksichtigt; kein Image-Wechsel nötig.
  Quellen: [Apple Upload-Anforderungen](https://developer.apple.com/news/upcoming-requirements/),
  [Expo Build-Infrastruktur](https://docs.expo.dev/build-reference/infrastructure/).
- Die tatsächliche Expo-Config-Introspection enthält HealthKit-Leseberechtigung,
  beide HealthKit-Zwecktexte, App Group `group.com.app.zaymax`, URL-Schema `zaymax`
  und das Widget `ZaymaxNoteWidget` / `com.app.zaymax.notes` in der EAS-Erweiterungsliste.
- Der tatsächliche Expo-Autolinker findet **ZaymaxAppIconsModule** und
  **ZaymaxWidgetBridgeModule** samt lokalen CocoaPods-Paketen. Die lokale
  Modulregistrierung erfolgt über `expo.autolinking.nativeModulesDir`.
- Der vorhandene Icon-Test führt beide echten Expo-Plugin-Mods auf einem
  isolierten SDK-54-iOS-Projekt aus: vier alternative Icon-Assets, nur das
  Haupt-App-Target verändert, primäres Icon unverändert, zweiter Durchlauf stabil.
  Dies ist eine Projektdatei-Prüfung, keine `actool`-/Swift-Kompilierung.
- Die Widget-Quellen enthalten DE/EN/PL-Ressourcen und den Deep Link
  `zaymax://reminders`. Widget und Bridge verwenden dieselbe App Group.
- Die App und beide UserDefaults-verwendenden Widget-Bundles enthalten den
  Required-Reason-Eintrag für den gemeinsamen App-Group-Speicher. Der Bridge-
  Podspec bindet sein Privacy-Manifest ausdrücklich als Ressourcenbundle ein.
  Das Apple-Targets-Plugin nimmt die Widget-Ressourcen über seine synchronisierte
  Xcode-Gruppe auf; keine Ausschlüsse für `.lproj` oder `PrivacyInfo.xcprivacy`.
- Die lokale Apple-Targets-Implementierung übernimmt Marketing-Version und
  EAS-Buildnummer für die Erweiterung; keine alte Version im Widget hartcodiert.

Expo benötigt bei zusätzlichen iOS-Targets passende Plugin-Konfiguration und
separate Signierung. Die EAS-Erweiterungsliste ist für die frühe Erkennung dieser
Targets relevant: [Expo: App Extensions](https://docs.expo.dev/build-reference/app-extensions/).
Required-Reason-Angaben müssen dem tatsächlichen API-Zweck entsprechen:
[Apple: Required-Reason-APIs](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api).

## Gefundener Fehler und Absicherung

`scripts/verify-native-resources.mjs` kopierte den neuen lokalen `plugins/`-Ordner
nicht in das temporäre Projekt. Dadurch wäre dessen App-Config am Icon-Plugin
gescheitert. Der Ordner ist jetzt Teil der Kopierliste. Ein neuer Regressionstest
prüft sämtliche relativen Config-Plugin-Pfade und die benötigten lokalen Eingaben.

Der komplette isolierte iOS-Prebuild wurde unter Windows bewusst nicht als Erfolg
gemeldet: Das Prüfskript beendet sich dort mit Status `2`, bevor es ein Projekt
generiert. Auf macOS oder Linux mit bereits vorhandenen Abhängigkeiten:

```sh
node scripts/verify-native-resources.mjs
```

Das erzeugt nur ein temporäres Projekt, führt keine Abhängigkeitsinstallation aus
und verändert den echten `ios/`-Ordner nicht. Auch ein erfolgreicher Durchlauf
ersetzt weder CocoaPods-/Xcode-Kompilierung noch Signierung oder iPhone-Tests.

## Vor dem neuen TestFlight-Build

1. Version **1.0.3** in App Store Connect auf offenen Status prüfen, wie oben
   beschrieben. Aktuelle lokale Änderungen vollständig sichern und deren
   zugehörigen Commit/Stand dokumentieren.
2. Die von EAS verwendeten Apple-Profile müssen für Haupt-App und Widget gültig
   sein. App Group muss in beiden signierten Targets übereinstimmen; HealthKit
   gehört zur Haupt-App. Keine Profile blind wiederverwenden, wenn Apple/EAS sie
   als ungültig meldet.
3. Für die neuen nativen Icons, Health-Zwecktexte und Widget-Anbindung ist ein
   **neuer nativer iPhone-Build** erforderlich. Eine Browser-Vorschau, Expo Go
   oder ein reines JavaScript-Update kann diese Änderungen nicht nachrüsten.
4. Den fertigen neuen Build anhand Build-ID und Buildnummer kontrollieren und erst
   diesen nach App Store Connect übertragen. Apples Verarbeitung und eventuelle
   Warnungen abwarten, bevor er Testerinnen und Testern zugewiesen wird.

## Auf einem echten iPhone noch offen

- Installation als Update über den bisherigen Stand: lokale Workouts, Notizen,
  Einstellungen und Backup bleiben erhalten. Zusätzlich frische Installation.
- Alle vier alternativen Icons und Rückkehr zum Standard; Abbruch/Fehler zeigt
  keine falsche Erfolgsmeldung. Wechsel bleibt nach erneutem App-Start bestehen.
- Notiz auswählen, Widget hinzufügen, bearbeiten, löschen und über das Widget
  ins Tagebuch springen. Nach Sprachwechsel DE/EN/PL prüfen. Ein iOS-Widget muss
  vom Nutzer hinzugefügt werden; die App darf das nicht als automatisch erledigt
  darstellen.
- Health-Verbindung mit echten Daten, ohne Apple Watch, bei teilweise verweigerten
  Datenarten, nach vollständigem Entzug und nach Sperren/Entsperren prüfen.
  Fehlende Daten sind nicht gleich null oder eine sicher erkannte Ablehnung.
  Zusätzliche Prüffälle: [Health-Release-Checkliste](health-release-checklist.md).
- Natives Liquid Glass auf iOS 26; Fallback auf älterem unterstütztem iOS sowie
  reduzierte Transparenz/Bewegung und höhere Schriftgröße testen. Tastatur,
  Navigation, Teilen und interaktive Glasschaltflächen auch nativ bedienen.
- Workout starten, App verlassen/iPhone sperren, zurückkehren, beenden/abbrechen;
  Zeit und Verlauf mit tatsächlicher Trainingsdauer vergleichen.

## Vor Veröffentlichung im App Store

Die öffentliche Datenschutzseite muss die neuen freiwillig gelesenen
Health-Datenarten genauso erläutern wie die App: lokale Verarbeitung, keine
Health-Schreibzugriffe, kein Health-Snapshot im JSON-Backup, keine Übermittlung
dieser Daten an einen Server. Support-/Datenschutz-URLs, App-Privacy-Angaben und
Review-Hinweise gegen den tatsächlichen neuen Build prüfen. Hier wurden keine
externen Seiten oder Store-Angaben verändert.

Apple unterscheidet den Upload/Verarbeitungsstatus vom Review-Status:
[Apple: Builds hochladen](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds).
Die aktuellen Altersfreigabe-Fragen, Vereinbarungen und den EU-Händlerstatus in
App Store Connect kontrollieren, sofern dort noch eine Aktion offen ist:
[Apple: Aktuelle Anforderungen](https://developer.apple.com/news/upcoming-requirements/).
