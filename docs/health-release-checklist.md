# Health-Erweiterung: Freigabe vor Veröffentlichung

Stand: 11. September 2026. Diese Checkliste dokumentiert erforderliche Prüfungen; sie bestätigt keinen erfolgreichen nativen Build und keine Freigabe durch Apple. Öffentliche Webseiten und App Store Connect wurden nicht verändert.

## Umfang dieser Version

Der bisherige Schritte-Tab heißt **Health** auf Deutsch/Englisch und **Zdrowie** auf Polnisch. Die bestehende Route `/steps` bleibt erhalten. Nach selbst gestartetem Verbindungsaufbau sind folgende Apple-Health-Daten optional lesbar: Schritte, Schlafdauer/Schlafphasen, Ruhepuls, HRV, Atemfrequenz, Aktivitätsenergie, Trainingsminuten, Geh-/Laufdistanz und Cardiofitness/VO₂max.

Die Health-Messwerte und daraus berechneten Anzeigen bleiben vorübergehend im Arbeitsspeicher des Geräts. Keine Speicherung dieser Werte im dauerhaften App-Speicher, im JSON-Backup oder auf Servern; keine Schreib- oder Löschzugriffe auf Apple Health. Die lokalen Verbindungsmarker werden weder exportiert noch wiederhergestellt.

## Nativen Build prüfen

- [ ] Einen **neuen iPhone-Build** erstellen, der die geänderten Zwecktexte in seiner `Info.plist` enthält. Eine reine JavaScript-Aktualisierung ersetzt die Zwecktexte des installierten Builds nicht.
- [ ] `NSHealthShareUsageDescription` enthält die neuen Kategorien und den lokalen Anzeigezweck. Der bestehende `NSHealthUpdateUsageDescription` bleibt erhalten; daraus darf keine Schreibfreigabe angefragt werden.
- [ ] HealthKit-Capability im signierten App-Target vorhanden; keine Clinical-Records- oder Background-Delivery-Capability ergänzen. Der bestehende Plugin-Schalter `background: false` bleibt unverändert.
- [ ] Verfügbarkeit des HealthKit-Moduls und des Geräts prüfen; nicht unterstützte Geräte/Web dürfen keinen Berechtigungsdialog simulieren oder abstürzen. Apple beschreibt Capability, Verfügbarkeitsprüfung und Zwecktexte in [Setting up HealthKit](https://developer.apple.com/documentation/healthkit/setting-up-healthkit).

## Auf einem echten iPhone testen

- [ ] Neuinstallation: HealthKit-Anfrage erst nach bewusstem Tippen auf „Mit Apple Health verbinden“. Training und Tagebuch bleiben ohne Verbindung verwendbar.
- [ ] Vollständige Freigabe, einzelne Freigaben und komplette Ablehnung separat testen. Ein erfolgreich geschlossener Berechtigungsdialog ist **kein Nachweis einer Lesefreigabe**. Apple lässt den Zugriff je Datenart steuern und verbirgt verweigerte Lesefreigaben vor der App. Leere Ergebnisse dürfen deshalb weder als „alles freigegeben“ noch als Krankheit oder schlechter Wert ausgelegt werden. Siehe [Authorizing access to health data](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data).
- [ ] Mit und ohne Apple Watch prüfen: Schlafnacht/Schlafphasen, verspätete Synchronisierung, fehlende VO₂max- oder HRV-Messung. Vorhandene Werte mit Apple Health einschließlich Datum, Einheit und Zeitraum vergleichen; fehlende Werte nicht als erfundene Nullmessungen anzeigen.
- [ ] Freigaben in Apple Health widerrufen, zur App zurückkehren und neu laden: keine veralteten Werte als aktuelle erfolgreiche Messung ausgeben. Test auch nach Sperren/Entsperren durchführen; der geschützte HealthKit-Speicher kann bei gesperrtem Gerät nicht lesbar sein. Siehe [Protecting user privacy](https://developer.apple.com/documentation/healthkit/protecting-user-privacy).
- [ ] Zeitzonen-/Tageswechsel und Schlaf über Mitternacht testen. Veraltete oder unvollständige Messungen müssen erkennbar bleiben.
- [ ] Backup speichern und auf einem zweiten Gerät wiederherstellen: keine Health-Werte oder Verbindungsmarker enthalten; dort erneut selbst verbinden.

## Angaben außerhalb der App vor Release aktualisieren

- [ ] Öffentliche Datenschutzerklärung um dieselben Datentypen, freiwilligen Zugriff, lokale Verarbeitung und fehlende Speicherung/Übertragung ergänzen. Eine In-App-Erklärung ersetzt die öffentliche Datenschutzseite nicht; Apple verlangt für HealthKit eine Datenschutzerklärung. Siehe [Protecting user privacy](https://developer.apple.com/documentation/healthkit/protecting-user-privacy).
- [ ] App-Store-Beschreibung, Versionshinweise und Review-Notizen in DE/EN/PL abgleichen: Apple Health ausdrücklich nennen, optionale Messwerte erklären; keine Versprechen zu biologischem Alter, gemessenem „Energielevel“ oder medizinisch validierter Trainingsbereitschaft. VO₂max ist ein vorhandener Apple-Health-Wert, Aktivitätsenergie bezeichnet Aktivitätskalorien.
- [ ] App-Privacy-Antworten in App Store Connect anhand des **gesamten tatsächlichen Builds einschließlich SDKs** kontrollieren. Nur lokal verarbeitete Daten zählen nach Apples Definition nicht als Datenerhebung für das Privacy-Label; neue Übertragungen oder abgeleitete extern übermittelte Werte müssten neu bewertet werden. Die öffentliche Datenschutz-URL muss erreichbar sein. Siehe [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/).
- [ ] Keine medizinische Diagnose oder garantierte Apple-Genehmigung behaupten. TestFlight-Abnahme auf dem Gerät durchführen, bevor die Version zur App-Prüfung eingereicht wird.
