# ZAYMAX 1.0.3 – Store-Bilder

Stand: 29. September 2026. Vier deutsche Motive, jeweils **1242 × 2688 px**,
8-Bit-RGB-PNG ohne Alphakanal. Die Übersicht `screenshots-review.jpg` dient nur
zur Kontrolle; hochgeladen werden ausschließlich die vier einzelnen PNGs.

## Gestaltung und Herkunft

- Schwarzer ZAYMAX-Look, ruhige weiße Typografie, kleine gedeckte Goldakzente.
- Finale Gestaltung aus der vorhandenen editierbaren Store-Layoutvorlage;
  Hintergrund und Wortmarke aus `../1.0.2/source` wiederverwendet.
- Die vier vom Nutzer gelieferten WhatsApp-Bilder sind 736 × 1600 px groß.
  Die UI wird ausschließlich ausgeschnitten und proportional skaliert. Keine
  App-Texte, Zahlen, Bedienelemente oder Zustände wurden neu gezeichnet.
- Die Ausgangsdateien bleiben im vom Nutzer genannten Downloads-Verzeichnis.
  Private Rohscreenshots werden nicht in das Repository kopiert.
- Systemstatuszeile und schwacher Akkustand sind nicht Teil der Store-Motive.
- Das Tagebuchmotiv zeigt ausschließlich Trainingstage und das leere Notizfeld.
  Körperwerte, BMI und Geburtstag sind vollständig außerhalb der Ausschnitte.
- Die WhatsApp-Kompression begrenzt die Schärfe der ursprünglichen UI.
  Die großen Marketingtexte sind unabhängig davon in Zielauflösung gesetzt.
- Die Bilder sind deutsch. EN/PL-Metadaten sind separat übersetzt; für diese
  Sprachen wurden keine übersetzten UI-Screenshots erfunden.

## Motive

| Datei in `de-DE/APP_IPHONE_65` | Inhalt | Originalausschnitt (x, y, Breite, Höhe) |
| --- | --- | --- |
| `01-dein-training.png` | Heute, Pläne und Trainingsstart | 0, 108, 736, 1290 |
| `02-jeder-satz.png` | Aktives Training, Satzwerte und Pausentimer | 0, 108, 736, 1444 |
| `03-dein-fortschritt.png` | Historie und Bestleistungen | 0, 108, 736, 1415 |
| `04-dein-tagebuch.png` | Trainingstage und Notizfeld | 26, 899, 684, 369; 27, 1285, 682, 161 |

Die Reihenfolge ist Training → aktive Sätze → Fortschritt → Tagebuch.
`build-store-screenshots.ps1` dokumentiert die reproduzierbare finale Montage.

## Qualitätsprüfung

- Alle vier Dateien vollständig dekodiert; PNG-Prüfsummen und RGB-Farbmodus geprüft.
- Alle Titel, Untertitel und UI-Ausschnitte visuell kontrolliert.
- Unabhängige Prüfung aller fünf UI-Ausschnitte: 3.902 Pixel-Stichproben stimmen
  mit separat proportional skalierten Originalausschnitten überein.
- Kein neuer Text überlagert die App-Ansicht. Der Pausendock in Bild 2 liegt
  bereits im Original über dem folgenden Satz; dieser Zustand wurde nicht verändert.
- Keine Health-/Schritte-Werbung und keine erfundenen Funktionen.
- Die Bildprüfung ersetzt keine Funktionsabnahme von Build 33 auf dem iPhone.

## Bildgenerierungs-Entwurf (nicht hochgeladen)

Für eine erste Gestaltungsprobe wurde das integrierte ImageGen mit dem
Heute-Screenshot als Referenz verwendet. Dieser Entwurf zeichnete UI-Details
leicht neu und wurde deshalb **nicht** als Store-Datei verwendet. Die finale
Serie nutzt stattdessen die echten Screenshot-Pixel in der bestehenden Vorlage.

Verwendeter Prompt für den einzelnen Entwurf:

> Use case: compositing. Create ONE polished German Apple App Store promotional screenshot image for the ZAYMAX workout app. Input image 1 is the ACTUAL app screenshot, an immutable screenshot insert, NOT a concept UI reference. Retain its real interface exactly: all app labels, numbers, exercise names, icons, spacing, card colours must remain unchanged. Do not redraw, translate, rewrite, enhance or redesign the app UI. Use a flat front-facing cropped screenshot insert: crop only the iPhone system status row from the top, keep the actual rest of the screenshot unchanged. No perspective tilt. Canvas exact requested 1242 by 2688 px portrait, opaque RGB. Elegant minimal black smoked-glass editorial composition. Near-black #070707 background with only a very restrained anthracite gradient, no silver chrome flare, no neon. Small spaced ZAYMAX brand text near top left. Large clean white Swiss/iOS-like sans-serif headline outside the app screenshot: 'Dein Training.' on line one and 'Dein Rhythmus.' on line two. Subtitle verbatim: 'Eigene Pläne. Schnell startklar.' in muted gray. A very small muted champagne-gold hairline accent, not a gold surface. Place actual screenshot large below the headline in a slim gently rounded graphite frame, taking most of the canvas. Thin soft rim, understated shadow; no made-up hardware, no Dynamic Island, no Apple logo. Leave pleasing consistent margins. Small unobtrusive '01 / 04' bottom right. Do not add any invented app functions, user data, headings, buttons or badges inside screenshot. The actual screenshot is the main hero, all real labels legible.
