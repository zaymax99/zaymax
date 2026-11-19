# ZAYMAX – Quality-of-Life-Ergänzungen

Lokaler Arbeitsstand vom 23. September 2026, zusätzlich zu
[Timer, Sounds und Serien](feedback-streaks-2026-09-23.md).
Kein Cloud-Build, TestFlight-Upload, öffentlicher Release oder Git-Push in dieser Runde.
Die Änderungen sind nicht im bestehenden TestFlight-Build 1.0.3 (31).

## Umgesetzt

1. **Workout duplizieren:** Auf Heute unten in jeder gespeicherten Workout-Karte.
   Eine unabhängige, entsperrte Vorlage mit neuem Namen und neuen Workout-/Übungs-IDs
   wird oben eingefügt. Übungen, Satzwerte, Gewichte und Notizen bleiben erhalten.
   Kein Verlauf, Abschlussstatus oder ungespeicherter Trainingsfortschritt wird kopiert.
   Bereits existierende Kopien werden sprachabhängig durchnummeriert. Kopieren liest
   die aktuelle gespeicherte Vorlage innerhalb des serialisierten Schreibvorgangs;
   Doppeltipps, Daten-Reset, gelöschte Vorlagen und Speicherfehler sind abgefangen.
2. **+30 s am Pausentimer:** Verlängert nur die aktuelle Pause, maximal 10 Minuten.
   Laufend bleibt laufend; pausiert bleibt pausiert; bei 00:00 werden 30 Sekunden
   vorbereitet. Standarddauer bleibt gleich. Vordergrund- und Systemhinweis erhalten
   sofort die neue Deadline, auch bei raschen aufeinanderfolgenden Eingaben.
3. **Haptisches Feedback:** Eigener globaler Schalter unter Einstellungen, unabhängig
   von Sounds. Standardmäßig an; alte Backups bleiben kompatibel. Gespeicherte
   Auswahl gilt bei Neustart, Rückkehr aus dem Hintergrund, Import und Reset.
   Während die initiale Auswahl noch unbekannt ist, bleiben Haptiken still.
4. **Nächster Trainingstag:** In der aufgeklappten Serienkarte mit Wochentag und Datum.
   Noch offenes Heute wird angezeigt; nach Abschluss der nächste geplante Tag.
   Ruhetage, lokale Kalenderdaten, Sommer-/Winterzeit und ab morgen wirksame
   Planänderungen werden berücksichtigt. Kein Trainingsplan ergibt keine erfundene Frist.
5. **Problem melden:** Einstellungen → Problem melden. Beschreibungsfeld und sichtbare
   Metadaten (App-Version, tatsächliche native Buildnummer, Betriebssystem).
   Nutzer wählt selbst eine Ziel-App über Teilen. Kein automatischer Versand,
   keine Logs, Geräte-IDs, Trainings- oder Health-Daten. Web-Fallback: kopieren bzw.
   manuell markierbarer Bericht. Abbruch/Fehler behält den Entwurf; keine behauptete
   Zustellung. Browser/Expo Go melden keinen erfundenen nativen ZAYMAX-Build.

**Support-Adresse offen:** Bis der Betreiber eine Zieladresse bestätigt, gibt es
keinen fest hinterlegten E-Mail-Empfänger. Der Bericht lässt sich manuell teilen.

## Verifikation

- Abschließende Gesamtsuite: **864 Tests bestanden**, ein bestehender Auth-Gerüsttest
  übersprungen. Expo-Abhängigkeiten versionskompatibel.
- Verhaltenstests für unabhängige Kopien, konkurrierende Schreibvorgänge und Reset;
  Reihenfolge/Fristen der Trainingstage; +30 s, Deadline-Ersetzung und Schnellklicks;
  Haptik-Schalter und Initialisierung; freiwilliges Teilen, Datenschutz und Fehlerpfade.
- Zusätzliche Gegenprüfung: alte Werte und unbekannte Felder bestehender Vorlagen
  bleiben beim Duplizieren im Speicher unverändert. Beschädigte Speicherstrukturen
  werden nicht durch eine neue Kopie überschrieben.
- TypeScript und ESLint über den Quellcode.
- Browser-Sichtprüfung bei 320 px: Timer mit drei 44-px-Controls, Duplizieren-Aktion,
  Serien-Details, Settings und Support-Dialog; keine neuen Konsolenfehler.
  Das vorhandene aktive Workout wurde weder geändert noch abgeschlossen/abgebrochen.
- Lokaler iOS/Hermes-Export: `.expo/qol-ios-2026-09-23`.

## Noch am iPhone testen

1. „+30 s“ während der laufenden Pause drücken; Bildschirm sperren: Hinweis erst am
   neuen Ende. Im pausierten Zustand darf der Knopf die Pause nicht starten.
2. Haptik aus, Sounds an und umgekehrt; anschließend App vollständig beenden und neu
   öffnen. Auch der erste Tap muss die gespeicherte Auswahl beachten.
3. Workout duplizieren, Kopie verändern: Original/Verlauf/aktive Einheit unverändert.
4. Problembericht öffnen und mit der iOS-Teilen-Auswahl abbrechen/weitergeben; korrekte
   TestFlight-Buildnummer und keine ungewollten Daten. Keine Testnachricht automatisch senden.
5. Zusätzlich den Hör-, Musik-, Stummmodus- und Sperrbildschirmtest aus der vorherigen
   Prüfliste durchführen. Browser- und Unit-Tests ersetzen kein physisches iPhone.

Die neuen Audio-Module und Mitteilungsklänge benötigen weiterhin einen neuen nativen
Build. Ein lokaler Export ist kein signiertes IPA und kein TestFlight-Upload.
