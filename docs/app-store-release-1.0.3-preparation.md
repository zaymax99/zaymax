# ZAYMAX 1.0.3 (33): App-Store-Releasevorbereitung

## Aktueller Stand: eingereicht

**29. September 2026, 01:51 Uhr MESZ:** Auf ausdrücklichen Wunsch des Nutzers
zur Prüfung eingereicht, mit **automatischer Veröffentlichung nach Apples Freigabe**
(`AFTER_APPROVAL`, keine manuelle Freigabe mehr erforderlich).
Version 1.0.3 / Build 33 und Review-Submission melden jeweils **WAITING_FOR_REVIEW**.
Submission-ID: `576b0e65-a56e-4a05-8846-fc05c7192ffb`.
Die Einstellung für automatische Veröffentlichung war bei der erneuten Kontrolle
bereits gespeichert und wurde beibehalten. Das angehängte Review-Video wurde
unverändert erhalten; Apples anfängliche Upload-Verarbeitungssperre war vor der
erfolgreichen Einreichung aufgehoben. Nur diese App-Version ist Bestandteil der
Submission. Metadaten, vier fertige Store-Bilder, Review-Kontakt und Build vor dem
Absenden nachgeprüft; anschließend Status und Release-Einstellung zurückgelesen.
Keine neue Appänderung, kein Build und kein Git-Push. Noch nicht veröffentlicht.
Nachweis: `release-assets/app-store/1.0.3/review-submission.json`.

Die nachfolgenden Angaben dokumentieren den **Vorbereitungsstand vor der
Einreichung**. Frühere Aussagen zu manueller Freigabe/Nicht-Einreichung sind durch
den obigen Stand überholt. Inhaber-/Gerätetests werden damit nicht als unabhängig
durchgeführt bestätigt; rechtliche Kontoangaben wurden nicht geändert.

## Vorbereitungsstand vor der Einreichung

Stand: 29. September 2026, 01:37 Uhr MESZ. Vorbereitung im echten App Store Connect
einschließlich neuer Screenshots abgeschlossen, soweit ohne Inhaber-/Geräteabnahme möglich. **Nicht zur
Prüfung eingereicht, nicht veröffentlicht.** App-Code und Build bleiben unverändert;
kein weiterer EAS-Build und kein Git-Push.

## In App Store Connect erledigt und zurückgelesen

- Neuer iOS-Versionsentwurf **1.0.3**, Status `PREPARE_FOR_SUBMISSION`.
- Version-ID: `c4e05696-3448-40fd-a460-adddffcd50cc`.
- Exakt der geprüfte **Build 33** verknüpft, Apple-ID
  `1dde1f31-a8b4-4eef-9fc6-72fdbf38b77e`, `VALID`, `APP_STORE_ELIGIBLE`.
- Veröffentlichung **MANUAL**. Keine neue Review-Einreichung und keine
  Veröffentlichung angestoßen.
- Werbetext, Beschreibung, Neuigkeiten und Keywords **DE/EN/PL** aktualisiert.
  Zeichenlimits geprüft, gespeicherte Werte bytegenau mit dem Entwurf verglichen.
  Veraltete Health-/Schritte-Werbung entfernt; Entfernung in den Neuigkeiten erklärt.
- Richtige Support-URL pro Sprache, insbesondere Polnisch statt vorher Englisch.
- Englische Review-Hinweise auf Workout-Fokus, lokale Daten, Widget, alternative
  Icons und optionale Mitteilungen angepasst. Bestehende Kontaktdaten unverändert
  übernommen; kein Demo-Account erforderlich.
- TestFlight-Testhinweise für Build 33 in DE/EN/PL ergänzt und geprüft.
- Veraltete drei Screenshots **nur aus dem neuen Entwurf** entfernt. Sie zeigten
  die alte Drei-Tab-Navigation und Schrittwerbung. Die öffentliche 1.0.2 behält
  ihre drei Bilder; Originaldateien unter `release-assets/app-store/1.0.2` bleiben
  ebenfalls erhalten.
- Vier aktuelle deutsche Store-Bilder aus den gelieferten iPhone-Aufnahmen
  erstellt und ausschließlich in den 1.0.3-Entwurf hochgeladen: Training, aktive
  Sätze, Fortschritt und Tagebuch. Je **1242 × 2688 px, RGB ohne Alpha**,
  `APP_IPHONE_65`, `de-DE`. Original-UI nur ausgeschnitten/proportional skaliert;
  Körperwerte und Geburtstag nicht enthalten. Keine künstlich übersetzten
  EN/PL-UI-Bilder erstellt.
- Apple bestätigt für alle vier Bilder **COMPLETE**, keine Verarbeitungsfehler.
  Reihenfolge, Dateigrößen, Maße und MD5 bytegenau gegen lokale PNGs geprüft.
  Screenshot-Set: `d2adf7a0-97ca-42e0-b632-af1ba156ec17`. Separater abschließender
  Nur-Lese-Check um 01:37 Uhr bestätigt Build 33, manuellen Entwurfsstatus und
  die drei unveränderten Screenshot-IDs der öffentlichen Version.
- Abschließender unabhängiger Nur-Lese-Gegencheck: alle zwölf Textfelder der drei
  Localizations, drei Support-URLs, Review-Text und drei TestFlight-Hinweise stimmen
  mit den lokalen Unterlagen überein. Build und manueller Entwurfsstatus bestätigt;
  Beim ursprünglichen Metadaten-Gegencheck waren null Entwurfsbilder, drei
  unveränderte Livebilder und ausschließlich die drei historischen abgeschlossenen
  Review-Einreichungen vorhanden. Anschließend wurden die vier oben beschriebenen
  Bilder ergänzt; keine neue Review-Einreichung ausgelöst.

## Geprüfte unveränderte Angaben

- Öffentliche Store-Version weiterhin **1.0.2 (25)**.
- App-/Widget-Signatur und echte HealthKit-Entfernung bereits für die fertige IPA
  geprüft: [TestFlight-Nachweis](testflight-2026-09-29.md).
- Build meldet `usesNonExemptEncryption: false`; kein offener Verschlüsselungs-
  Nachweis aus dem gelesenen Build ersichtlich.
- Basispreis Deutschland **0,00**; Preis- und Länderfreigaben nicht verändert.
- Kategorien Gesundheit und Fitness / Sport, passende DE/EN/PL-Untertitel,
  vorhandene Rechteerklärung und Copyright unverändert.
- Öffentliches Datenschutzlabel: **Keine Daten erfasst**. Es wurde keine neue
  Datenschutz-Erklärung veröffentlicht. Unveröffentlichte Antworten im angemeldeten
  Konto müssen bei der finalen Kontrolle gesichtet werden.
- Öffentliche Store-Seite zeigt **9+** mit Gesundheits-/Wellness-Themen; die ältere
  API-Altersstufe meldet weiterhin `FOUR_PLUS`. Fragebogen unverändert, insbesondere
  Wellness-Themen ja und medizinische Behandlungsinformationen nein. Keine künstliche
  Altersüberschreibung gesetzt.
- Alle sechs App-Datenschutz-/Support-URLs sind öffentlich erreichbar und auf
  Workout-Fokus, manuelles Profil/BMI sowie ältere installierte Versionen abgestimmt.

| Sprache | App-Datenschutz | Support |
| --- | --- | --- |
| DE | https://zaymax99.github.io/zaymax/privacy.html | https://zaymax99.github.io/zaymax/support.html |
| EN | https://zaymax99.github.io/zaymax/privacy-en.html | https://zaymax99.github.io/zaymax/support-en.html |
| PL | https://zaymax99.github.io/zaymax/privacy-pl.html | https://zaymax99.github.io/zaymax/support-pl.html |

## Noch erforderlich – Schritt für Schritt

1. **Build 33 am iPhone abnehmen.** TestFlight öffnen und 1.0.3 (33) aktualisieren,
   nicht löschen. Bestehende Daten, ein vollständiges Testtraining, Hintergrundzeit,
   Pausentöne, Tastatur, Teilen/Backup, Widget und alternative Icons prüfen.
2. **Fertige Store-Bilder ansehen.** Vier aktuelle Motive sind bereits hochgeladen.
   Übersicht: `release-assets/app-store/1.0.3/screenshots-review.jpg`;
   Einzeldateien: `release-assets/app-store/1.0.3/de-DE/APP_IPHONE_65`.
   Die gelieferten WhatsApp-Dateien waren verkleinert. Unkomprimierte Originale
   könnten die UI-Schärfe später noch verbessern; die fertigen Dateien erfüllen
   die technischen Uploadvorgaben und Apple hat sie vollständig verarbeitet.
3. **Im Apple-Konto anmelden:** [App Store Connect](https://appstoreconnect.apple.com/apps/6802030763/distribution).
   Unter Zaymax → App-Datenschutz die gespeicherten Antworten und Links kontrollieren.
4. **Geschäftlich → Vereinbarungen prüfen.** Nur der Inhaber kann sachlich
   bestätigen, ob offene Vertragsaktionen und die aktuelle DSA-Händlerangabe
   stimmen. Öffentlich ist der Anbieter aktuell als Nicht-Händler ausgewiesen;
   „kostenlos“ allein begründet diesen Status nicht. Keine Vertrags-/Steuer-/
   Händlererklärung wurde automatisch geändert oder angenommen.
5. **Entwurf 1.0.3 kontrollieren:** drei Sprachen, aktuelle Screenshots, Build 33,
   Review-Kontakt, Altersfreigabe und manuelle Veröffentlichung. Optionale
   Barrierefreiheitszusagen nur nach tatsächlicher Prüfung machen.
6. **Erst nach deiner Freigabe:** Zur Prüfung hinzufügen / an App Review senden.
   Diese Aktion wurde ausdrücklich noch nicht ausgeführt. Nach Apples Freigabe
   separat manuell veröffentlichen; dabei zugleich Website-Texte aktualisieren.

## Website zum Veröffentlichungstermin

`zaymax.net` bewirbt derzeit noch Schritte und passt damit zur öffentlichen 1.0.2,
nicht zur geplanten 1.0.3. Vorbereitete Ersatztexte liegen unter
`release-assets/app-store/1.0.3/website-release-copy-de.md`. Keine neue Marketing-URL
auf die noch veraltete Darstellung im Versionsentwurf hinzugefügt. Auf den
Datenschutz-/Supportseiten die Formulierung „noch nicht veröffentlichtes Update“
erst zum tatsächlichen Release auf „ab Version 1.0.3“ umstellen; Hinweise auf alte
installierte Versionen erhalten. Die Website wurde jetzt nicht veröffentlicht.

## Lokale Übergabe

- `release-assets/app-store/1.0.3/metadata-draft.json`: gespeicherte DE/EN/PL-Texte.
- `release-assets/app-store/1.0.3/review-notes-en.txt`: gespeicherte Review-Hinweise.
- `release-assets/app-store/1.0.3/testflight-notes.json`: gespeicherte Testhinweise.
- `release-assets/app-store/1.0.3/website-release-copy-de.md`: vorbereitete Webtexte.
- `release-assets/app-store/1.0.3/screenshots-review.jpg`: Gesamtvorschau.
- `release-assets/app-store/1.0.3/zaymax-app-store-1.0.3-de.zip`: vier fertige PNGs.
- `release-assets/app-store/1.0.3/screenshots-upload.json`: Apple-IDs und Prüfsummen.
- `release-assets/app-store/1.0.3/screenshots-design-notes.md`: Bildherkunft und QA.

## Aktuelle Apple-Referenzen

- [Neue Version anlegen](https://developer.apple.com/help/app-store-connect/update-your-app/create-a-new-version)
- [Screenshotspezifikationen](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
- [App-Datenschutz verwalten](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
- [App-Privacy-Definitionen](https://developer.apple.com/app-store/app-privacy-details/)
- [DSA-Händleranforderungen](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
- [Vereinbarungen](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements/)
- [App zur Prüfung einreichen](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app)
