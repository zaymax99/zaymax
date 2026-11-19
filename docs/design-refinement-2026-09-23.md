# ZAYMAX · Design- und Qualitätsprüfung, 23. September 2026

Dieser Stand ist lokal umgesetzt, noch nicht als neuer TestFlight-Build hochgeladen.
Version, Build-Konfiguration, Navigation, Health-Berechtigungen und Datenformate
wurden für diese Überarbeitung nicht geändert.

## Design

- Schwarze Basis bleibt erhalten; normale Karten sind dunkler und transparenter.
  Lichtreflexe: 2,2 % auf Inhalt, 3,5 % auf hervorgehobenen Karten, maximal 4,5 %
  auf schwebenden Fallback-Controls. Native SVG-Stops behalten explizite Alpha-Werte.
- Native Liquid-Glass-Controls bleiben auf der Bedienelement-Ebene. Die drei
  Header-Aktionen nutzen einen gemeinsamen nativen Effekt-Container, sofern
  verfügbar, ohne eine weitere Glasfläche übereinanderzulegen.
- Home: ruhigere Beschriftungen, klarere Begrüßung und Aktionshierarchie;
  Shortcut-Karten können bei großer Schrift untereinander wachsen. Ein laufendes
  Workout ist auch in der Bibliothek ausdrücklich als Fortsetzen beschriftet.
- Die schwebende Tab-Bar bleibt kompakt, gleichmäßig zentriert und monochrom.
  Bestehende Routen und Tap-Abläufe bleiben erhalten.
- Press-Feedback: 1,2 % Kompression, 80 ms hinein / 135 ms zurück, ohne Bounce.
  Native interaktive Glaselemente erhalten keine zusätzliche Scale-Animation.
- Haptik: weicher Tap, leichte Hauptaktion, semantische Auswahl-/Erfolgssignale.
  Schnelle Duplikate werden unterdrückt; keine Warteschlange oder Hintergrundvibration.
- Reduced Motion, reduzierte Transparenz und höherer Kontrast bleiben berücksichtigt.
  Cold Start bleibt maximal 900 ms; kein neues Intro bei Resume/aktivem Training.

## Fehlerkorrekturen

- Lange Health-Vergleichswerte und größere Schrift in Einstellungen brechen passend um.
- Journal-Einträge erhalten unterscheidbare Screenreader-Beschriftungen.
- Tabs melden ihre Auswahl auch im Browser explizit; native Accessibility bleibt erhalten.
- Der gemeinsame Touch-Control überträgt auch Checkbox-/Radio-/Busy-Zustände korrekt
  an Browser-Screenreader, ohne native Eigenschaften oder explizite ARIA-Werte zu ändern.
- Verspätete Profil-Ladevorgänge überschreiben keinen neueren Fokus-/Speicherstand.
- Journal-Aktionen einschließlich alter Notizmigration und Widget-Synchronisierung
  laufen geordnet: kein Überschreiben neuer Änderungen durch alte Reads oder
  parallele Pin-/Speicheraktionen. Bereits neu eingegebener Entwurfstext wird nicht
  vom Abschluss eines älteren Speichervorgangs geleert.

## Lokale Prüfung

- Gesamte Vitest-Suite: **570 Tests bestanden**, ein vorhandener Auth-Gerüsttest
  übersprungen; einschließlich neuer Verhaltens-/Layout-Regressionen.
- TypeScript ohne Fehler, ESLint ohne Fehler.
- iOS-JavaScript-/Hermes-Export nach `.expo/september-design-ios-check` erfolgreich.
- Browser-Sichtkontrolle: Home, Journal, Health und Einstellungen; Layout bei 320 px
  und 430 px geprüft, kein seitlicher Seitenüberlauf. Health-Fokus ohne Scrollsprung.
- Browser-Auswahlzustände direkt im DOM und Accessibility-Baum überprüft.
  Keine Konsolenfehler; vorhandene RN-Web-Deprecation-/Web-Push-Warnungen bleiben.
- Keine persönlichen Daten zum Testen verändert, kein Cloud-Build/Upload ausgelöst.

## Plattformgrenze

Der installierte Stack bleibt Expo SDK 54 / React Native 0.81 mit expo-glass-effect.
Genutzt werden tatsächlich vorhandene native APIs mit Laufzeitprüfung und dunklem
Fallback, keine erfundenen iOS-27-APIs. Ein JavaScript-/Hermes-Export ist kein
nativer Xcode-Build und keine Bestätigung der optischen Wirkung auf einem iPhone.

Vor einem Release auf einem echten iPhone mit iOS 27 prüfen:

1. Home, Tagebuch und Health wiederholt wechseln; kein Springen oder silbrige Hotspots.
2. System-Einstellungen für Liquid Glass, Transparenz, Kontrast und Bewegung variieren.
3. Große Schrift, Tastatur im aktiven Workout und pausierten/weiterlaufenden Timer prüfen.
4. Cold Start, Hintergrund-Rückkehr und laufendes Workout testen.
5. Notiz speichern, bearbeiten, Widget-Auswahl und Profiländerung testen.

Grundlage: [Apples Liquid-Glass-Leitfaden](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)
und [Apples iOS-27-Versionshinweise](https://support.apple.com/es-es/149076).
