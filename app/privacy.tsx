import { Linking, ScrollView, Text, View } from "react-native";
import { Alert } from "@/lib/app-alert";
import Constants from "expo-constants";
import { useRouter } from "expo-router";

import { GlassMaterial } from "@/components/glass-material";
import { GlassButton } from "@/components/glass-button";
import { GoldAccent } from "@/components/gold-accent";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import { useColors } from "@/hooks/use-colors";
import { hapticTap } from "@/lib/haptics";
import { useLanguage } from "@/lib/i18n";

const POLICY_VERSION = "28.09.2026";
const APP_VERSION = Constants.expoConfig?.version ?? "1.0.4";

export default function PrivacyScreen() {
  const colors = useColors("dark");
  const router = useRouter();
  const { t } = useLanguage();

  const openWebsite = async () => {
    try {
      await Linking.openURL("https://zaymax.net");
    } catch {
      Alert.alert(
        t(
          "Website nicht geöffnet",
          "Website could not be opened",
          "Nie udało się otworzyć strony",
        ),
        t(
          "Öffne zaymax.net bitte direkt in deinem Browser.",
          "Please open zaymax.net directly in your browser.",
          "Otwórz zaymax.net bezpośrednio w przeglądarce.",
        ),
      );
    }
  };

  return (
    <ScreenContainer
      className="px-5"
      containerClassName="bg-background"
      edges={["top", "bottom", "left", "right"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        <View className="flex-row items-start pt-3 pb-6">
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text
                className="text-muted"
                style={ZAYMAX_DESIGN.typography.eyebrow}
              >
                ZAYMAX / PRIVACY
              </Text>
              <GoldAccent />
            </View>
            <Text
              className="mt-1 text-foreground"
              style={ZAYMAX_DESIGN.typography.pageTitle}
            >
              {t("Datenschutz & Hilfe", "Privacy & help")}
            </Text>
          </View>
        </View>

        <GlassButton
          accessibilityRole="button"
          accessibilityLabel={t("Zurück", "Back")}
          onPress={() => {
            hapticTap();
            if (router.canGoBack()) router.back();
            else router.replace("/settings");
          }}
          style={{ marginBottom: 16 }}
          surfaceStyle={{
            minHeight: 50,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <IconSymbol name="chevron.left" size={21} color={colors.primary} />
          <Text
            className="ml-1 text-foreground"
            style={ZAYMAX_DESIGN.typography.button}
          >
            {t("Zurück", "Back")}
          </Text>
        </GlassButton>

        <PrivacyCard
          eyebrow={t("Kurzfassung", "At a glance")}
          title={t("Deine Daten bleiben bei dir", "Your data stays with you")}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Zaymax benötigt kein Konto, enthält keine Werbung und verwendet kein Tracking oder Analyse-SDK. Deine Trainings-, Tagebuch- und manuell eingegebenen Profildaten werden nicht an Zaymax oder den Entwickler übertragen.",
              "Zaymax requires no account, contains no advertising and uses no tracking or analytics SDK. Your workout, journal and manually entered profile data are not transmitted to Zaymax or the developer.",
              "Zaymax nie wymaga konta, nie zawiera reklam i nie używa narzędzi śledzących ani analitycznych. Dane treningowe, wpisy dziennika i ręcznie wprowadzone dane profilu nie są przesyłane do Zaymax ani twórcy aplikacji.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t("Widgets", "Widgets", "Widżety")}
          title={t(
            "Notiz und Trainingsserie auf einen Blick",
            "Your note and training streak at a glance",
            "Notatka i seria treningowa na pierwszy rzut oka",
          )}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Wenn du einen Tagebucheintrag selbst für das Sperrbildschirm-Widget auswählst, speichert Zaymax genau diese Notiz lokal in einer gemeinsamen iOS-App-Gruppe für die App und ihre Widget-Erweiterung. Es erfolgt keine Übertragung an den Entwickler oder externe Server. Das Widget fügst du selbst über „Sperrbildschirm anpassen“ hinzu und kannst es dort jederzeit wieder entfernen. In Zaymax kann immer genau eine Notiz für das Widget ausgewählt sein. Für das Serien-Widget speichert Zaymax dort außerdem deine aktuelle und beste Trainingsserie sowie, welche Tage dieser Woche geplant und erledigt sind. Beim Löschen aller lokalen Daten wird auch dieser Stand entfernt.",
              "When you select a journal entry for the Lock Screen widget, Zaymax stores only that note locally in an iOS App Group shared by the app and its widget extension. Nothing is transmitted to the developer or external servers. You add the widget yourself through Customize Lock Screen and can remove it there at any time. Exactly one note can be selected for the widget in Zaymax. For the streak widget, Zaymax also stores your current and best training streak there, plus which days of this week are planned and done. Deleting all local data removes this as well.",
              "Gdy wybierzesz wpis dziennika dla widżetu ekranu blokady, Zaymax zapisze wyłącznie tę notatkę lokalnie we wspólnej grupie iOS używanej przez aplikację i rozszerzenie widżetu. Dane nie są przesyłane do twórcy ani na zewnętrzne serwery. Widżet dodajesz samodzielnie przez opcję dostosowania ekranu blokady i możesz go w każdej chwili usunąć. W Zaymax można wybrać dokładnie jedną notatkę dla widżetu. Dla widżetu serii Zaymax zapisuje tam również aktualną i najlepszą serię treningową oraz to, które dni tego tygodnia są zaplanowane i ukończone. Usunięcie wszystkich danych lokalnych usuwa również te informacje.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t("Lokale Daten", "Local data")}
          title={t("Was gespeichert wird", "What is stored")}
          colors={colors}
        >
          <Bullet colors={colors}>
            {t(
              "Workouts, Übungen, Sätze, Gewicht und Wiederholungen sowie Cardio-Dauer, optionale Strecke, Tempo und Steigung",
              "Workouts, exercises, sets, weight and repetitions, plus cardio duration, optional distance, speed and incline",
              "Treningi, ćwiczenia, serie, ciężar i powtórzenia oraz czas cardio, opcjonalny dystans, prędkość i nachylenie",
            )}
          </Bullet>
          <Bullet colors={colors}>
            {t(
              "Trainingshistorie, Fortschritte und dein Trainingsgefühl",
              "Workout history, progress and how the workout felt",
            )}
          </Bullet>
          <Bullet colors={colors}>
            {t(
              "Tagebucheinträge, ausgewählte Trainingstage, optional die für das Sperrbildschirm-Widget gewählte Notiz und der Serienstand für das Serien-Widget",
              "Journal entries, selected training days, optionally the note selected for the Lock Screen widget, and your streak for the streak widget",
              "Wpisy dziennika, wybrane dni treningowe, opcjonalnie notatka wybrana dla widżetu ekranu blokady oraz stan serii dla widżetu serii",
            )}
          </Bullet>
          <Bullet colors={colors}>
            {t(
              "Optional: Gewicht, Größe und Geburtstag sowie Gewichtsverlauf, Trainingsziele, Erfahrung, Ausstattung, Aktivität und Berechnungsgrundlage für den Trainingsassistenten und Ernährungsrichtwerte.",
              "Optional: weight, height and birthday, plus weight history, training goals, experience, equipment, activity and calculation basis for the training coach and nutrition estimates.",
              "Opcjonalnie: masa ciała, wzrost i data urodzenia oraz historia wagi, cele, doświadczenie, sprzęt, aktywność i podstawa obliczeń dla asystenta treningowego i szacunków żywieniowych.",
            )}
          </Bullet>
          <Bullet colors={colors}>
            {t(
              "App-Einstellungen für Sprache, Einheiten, Pausentimer, Klänge und Haptik sowie die Grundlage deiner Trainingsserie",
              "App preferences for language, units, rest timer, sounds and haptics, and the data used for your training streak",
              "Ustawienia języka, jednostek, timera przerw, dźwięków i haptyki oraz dane używane do obliczania serii treningowej",
            )}
          </Bullet>
          <BodyText colors={colors} style={{ marginTop: 12 }}>
            {t(
              "Zaymax speichert diese Daten lokal auf deinem Gerät und greift nicht auf Standort, Kontakte, Kamera oder Mikrofon zu. Betriebssystem- und Gerätebackups richten sich nach deinen Geräteeinstellungen und den Datenschutzregeln des jeweiligen Anbieters.",
              "Zaymax stores this data locally on your device and does not access location, contacts, camera or microphone. Operating-system and device backups depend on your device settings and the provider's privacy terms.",
              "Zaymax zapisuje te dane lokalnie na urządzeniu i nie korzysta z lokalizacji, kontaktów, aparatu ani mikrofonu. Kopie systemowe i kopie urządzenia zależą od ustawień urządzenia oraz zasad prywatności dostawcy.",
            )}
          </BodyText>
          <BodyText colors={colors}>
            {t(
              "Kalorien- und Eiweißbereiche sind freiwillige Schätzungen für gesunde Erwachsene. Die Berechnung erfolgt auf dem Gerät. Du kannst sie im Trainingsassistenten deaktivieren.",
              "Calorie and protein ranges are optional estimates for healthy adults, calculated on the device. You can disable them in Training Coach.",
              "Zakresy kalorii i białka to dobrowolne szacunki dla zdrowych dorosłych, obliczane na urządzeniu. Można je wyłączyć w asystencie.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t(
            "Backup und Teilen",
            "Backup and sharing",
            "Kopie i udostępnianie",
          )}
          title={t(
            "Export unter deiner Kontrolle",
            "Export under your control",
          )}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Wenn du selbst ein Backup erstellst, erzeugt Zaymax eine unverschlüsselte JSON-Datei mit deinen lokalen App-Daten. Beim Teilen eines Trainings wird ein Bild mit der Trainingszusammenfassung erstellt. Du entscheidest über das Teilen-Menü oder den Browser-Download, ob und wo du die Datei speicherst oder teilst. Bewahre Backups sicher auf; sie können persönliche Trainings-, Tagebuch- und Profildaten enthalten. Für den gewählten Dienst gelten dessen Datenschutzregeln.",
              "When you create a backup, Zaymax generates an unencrypted JSON file containing your local app data. Sharing a workout creates an image of its summary. You decide through the share sheet or browser download whether and where to save or share the file. Store backups securely; they may contain personal workout, journal and profile data. The chosen service applies its own privacy terms.",
              "Gdy tworzysz kopię zapasową, Zaymax generuje niezaszyfrowany plik JSON z lokalnymi danymi aplikacji. Udostępnianie treningu tworzy obraz jego podsumowania. W menu udostępniania lub przez pobieranie w przeglądarce decydujesz, czy i gdzie zapisać lub udostępnić plik. Przechowuj kopie bezpiecznie; mogą zawierać osobiste dane treningowe, wpisy dziennika i dane profilu. Obowiązują zasady prywatności wybranej usługi.",
            )}
          </BodyText>
          <BodyText colors={colors} style={{ marginTop: 12 }}>
            {t(
              "Auf dem iPhone entfernt Zaymax die temporäre interne Exportdatei nach dem Teilen-Menü, auch bei Abbruch. Beim Laden eines Backups wird die interne Importkopie nach dem Einlesen entfernt; die von dir ausgewählte Originaldatei bleibt erhalten. Schlägt die Bereinigung fehl, zeigt die App einen Fehler. Bei einem Abbruch des Teilens wird kein Backup für dich gespeichert.",
              "On iPhone, Zaymax removes the temporary internal export file after the share sheet closes, including cancellation. When loading a backup, the internal import copy is removed after reading it; your selected original file is kept. If cleanup fails, the app displays an error. Cancelling sharing does not save a backup for you.",
              "Na iPhonie Zaymax usuwa tymczasowy wewnętrzny plik eksportu po zamknięciu menu udostępniania, także po anulowaniu. Przy wczytywaniu kopii jej wewnętrzny plik tymczasowy jest usuwany po odczytaniu; wybrany przez Ciebie oryginał pozostaje. Jeśli usuwanie się nie powiedzie, aplikacja wyświetli błąd. Anulowanie udostępniania nie zapisuje kopii zapasowej.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t("Mitteilungen", "Notifications", "Powiadomienia")}
          title={t(
            "Freiwillige Pausen-Erinnerungen",
            "Optional rest reminders",
            "Opcjonalne przypomnienia o przerwie",
          )}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Wenn du Pausenende-Klänge auch bei gesperrtem Bildschirm aktivierst und Mitteilungen erlaubst, plant Zaymax die Erinnerung lokal auf deinem Gerät. Dafür werden keine Trainingsdaten an einen Zaymax-Server übertragen. Du kannst die Funktion in den App-Einstellungen und Mitteilungen in den Systemeinstellungen deaktivieren.",
              "If you enable rest-end sounds while the screen is locked and allow notifications, Zaymax schedules the reminder locally on your device. No workout data is sent to a Zaymax server for this. You can disable the feature in the app and notifications in your system settings.",
              "Jeśli włączysz dźwięki końca przerwy przy zablokowanym ekranie i zezwolisz na powiadomienia, Zaymax zaplanuje przypomnienie lokalnie na urządzeniu. Dane treningowe nie są w tym celu wysyłane na serwer Zaymax. Funkcję możesz wyłączyć w aplikacji, a powiadomienia w ustawieniach systemu.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t("Löschung", "Deletion")}
          title={t("Du behältst die Kontrolle", "You stay in control")}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Einzelne Workouts und Einträge kannst du direkt in der App löschen. Unter Einstellungen → Alle lokalen Daten löschen entfernst du deine gespeicherten App-Daten und die intern erstellten Backup-Dateien. Falls das nicht vollständig gelingt, zeigt Zaymax eine Fehlermeldung. Auch das Löschen der App entfernt den lokalen App-Speicher. Zaymax besitzt keine Serverkopie deiner Trainings-, Tagebuch- oder manuell eingegebenen Profildaten.",
              "You can delete individual workouts and entries inside the app. Settings → Delete all local data removes your saved app data and internally generated backup files. If this cannot be completed, Zaymax displays an error. Deleting the app also removes its local app storage. Zaymax has no server copy of your workout, journal or manually entered profile data.",
              "Poszczególne treningi i wpisy możesz usunąć w aplikacji. Ustawienia → Usuń wszystkie dane lokalne usuwa zapisane dane aplikacji i utworzone wewnętrznie pliki kopii zapasowych. Jeśli operacja nie powiedzie się w całości, Zaymax wyświetli błąd. Usunięcie aplikacji również usuwa jej lokalne dane. Zaymax nie przechowuje na serwerze kopii danych treningowych, wpisów dziennika ani ręcznie wprowadzonych danych profilu.",
            )}
          </BodyText>
          <BodyText colors={colors} style={{ marginTop: 12 }}>
            {t(
              "Bereits exportierte Backups und geteilte Bilder werden dadurch nicht gelöscht. Entferne diese bei Bedarf separat am jeweiligen Speicherort.",
              "Previously exported backups and shared images are not deleted by this action. Remove them separately from their storage locations if needed.",
              "Nie usuwa to wcześniej wyeksportowanych kopii ani udostępnionych obrazów. W razie potrzeby usuń je oddzielnie z miejsc, w których są zapisane.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t(
            "Profil und Training",
            "Profile and training",
            "Profil i trening",
          )}
          title={t(
            "BMI und Trainingsauswertungen",
            "BMI and workout insights",
            "BMI i podsumowania treningów",
          )}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "BMI, Farbbereiche und Trainingsauswertungen beruhen auf deinen manuellen Eingaben und sind allgemeine Orientierungshilfen, keine medizinische Beratung, Diagnose oder Behandlung. Bei gesundheitlichen Beschwerden oder Unsicherheit wende dich an medizinisches Fachpersonal.",
              "BMI, color ranges and workout insights are based on your manual entries and provide general guidance, not medical advice, diagnosis or treatment. If you have health concerns or are unsure, consult a qualified medical professional.",
              "BMI, zakresy kolorów i podsumowania treningów opierają się na ręcznie wprowadzonych danych i służą ogólnej orientacji, a nie poradzie medycznej, diagnozie lub leczeniu. W razie dolegliwości lub wątpliwości skonsultuj się z wykwalifikowanym specjalistą medycznym.",
            )}
          </BodyText>
        </PrivacyCard>

        <PrivacyCard
          eyebrow={t("Hilfe", "Help")}
          title={t("Support", "Support")}
          colors={colors}
        >
          <BodyText colors={colors}>
            {t(
              "Bei Fragen, Problemen oder Datenschutzanliegen findest du Kontakt und Hilfe auf zaymax.net. Die App erstellt und versendet keine automatischen Fehlerberichte. Wenn du dich über die Website meldest, entscheidest du selbst, welche Angaben du übermittelst. Bitte sende keine vollständigen Backups oder vertraulichen Profildaten.",
              "For questions, issues or privacy requests, visit zaymax.net for contact information and help. The app does not create or send automatic error reports. When contacting us through the website, you choose which information to provide. Please do not send complete backups or confidential profile data.",
              "W razie pytań, problemów lub spraw dotyczących prywatności kontakt i pomoc znajdziesz na zaymax.net. Aplikacja nie tworzy ani nie wysyła automatycznych raportów błędów. Kontaktując się przez stronę, samodzielnie wybierasz przekazywane informacje. Nie wysyłaj pełnych kopii zapasowych ani poufnych danych profilu.",
            )}
          </BodyText>
          <Text
            testID="privacy-website-link"
            accessibilityRole="link"
            accessibilityLabel={t(
              "zaymax.net im Browser öffnen",
              "Open zaymax.net in your browser",
              "Otwórz zaymax.net w przeglądarce",
            )}
            onPress={openWebsite}
            style={{
              ...ZAYMAX_DESIGN.typography.body,
              color: colors.foreground,
              textDecorationLine: "underline",
              minHeight: 44,
              paddingVertical: 12,
              alignSelf: "flex-start",
            }}
          >
            zaymax.net
          </Text>
          <BodyText colors={colors}>
            {t(
              "Erst beim Öffnen der Website wird eine Verbindung zu deren Anbieter hergestellt. Es gelten die dort verlinkten Datenschutzhinweise; deine lokalen App-Daten werden nicht an den Link angehängt.",
              "A connection to the website provider is made only when you open the website. The privacy information linked there applies; your local app data is not added to the link.",
              "Połączenie z dostawcą strony następuje dopiero po jej otwarciu. Obowiązują podlinkowane tam zasady prywatności; lokalne dane aplikacji nie są dołączane do odnośnika.",
            )}
          </BodyText>
        </PrivacyCard>

        <Text className="mt-6 text-center text-xs leading-5 text-muted">
          {t("Stand", "Last updated")}: {POLICY_VERSION}
          {"\n"}Zaymax {APP_VERSION}
        </Text>
      </ScrollView>
    </ScreenContainer>
  );
}

function PrivacyCard({
  eyebrow,
  title,
  colors,
  children,
}: {
  eyebrow: string;
  title: string;
  colors: any;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        position: "relative",
        overflow: "hidden",
        marginBottom: 14,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: ZAYMAX_DESIGN.radius.card,
        borderCurve: "continuous",
        backgroundColor: "transparent",
        padding: ZAYMAX_DESIGN.spacing.card,
      }}
    >
      <GlassMaterial intensity={22} />
      <Text
        style={{
          color: colors.muted,
          ...ZAYMAX_DESIGN.typography.eyebrow,
        }}
      >
        {eyebrow}
      </Text>
      <Text
        className="mt-2 mb-3 text-foreground"
        style={ZAYMAX_DESIGN.typography.sectionTitle}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function BodyText({
  children,
  colors,
  style,
}: {
  children: React.ReactNode;
  colors: any;
  style?: object;
}) {
  return (
    <Text
      style={[{ ...ZAYMAX_DESIGN.typography.body, color: colors.muted }, style]}
    >
      {children}
    </Text>
  );
}

function Bullet({
  children,
  colors,
}: {
  children: React.ReactNode;
  colors: any;
}) {
  return (
    <View style={{ marginTop: 7, flexDirection: "row" }}>
      <Text
        style={{
          ...ZAYMAX_DESIGN.typography.body,
          flexShrink: 0,
          marginRight: 8,
          color: colors.foreground,
          fontWeight: "700",
        }}
      >
        •
      </Text>
      <Text
        style={{
          ...ZAYMAX_DESIGN.typography.body,
          flex: 1,
          color: colors.muted,
        }}
      >
        {children}
      </Text>
    </View>
  );
}
