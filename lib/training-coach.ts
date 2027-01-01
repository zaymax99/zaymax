import type { AppLanguage } from "./i18n";
import type { Exercise, Workout, WorkoutHistoryEntry } from "./workouts";
import type { Weekday } from "./reminders";
import { hasPerformedWorkout } from "./workout-history";

export const coachOptions = {
  goal: ["muscle", "fatLoss", "endurance", "recomp"],
  level: ["beginner", "intermediate", "advanced"],
  location: ["home", "gym", "outdoors"],
  style: ["weights", "bodyweight", "mixed"],
  equipment: ["none", "dumbbells", "gym", "bar"],
  activity: ["low", "medium", "high"],
  sex: ["female", "male", "unspecified"],
  days: [2, 3, 4, 5, 6],
  minutes: [20, 30, 45, 60, 90],
} as const;
type Option<K extends keyof typeof coachOptions> =
  (typeof coachOptions)[K][number];
export type CoachPreferences = {
  [K in keyof typeof coachOptions]: Option<K>;
} & { nutrition: boolean };
export const defaultCoach: CoachPreferences = {
  goal: "muscle",
  level: "beginner",
  location: "gym",
  style: "mixed",
  equipment: "gym",
  activity: "medium",
  sex: "unspecified",
  days: 3,
  minutes: 45,
  nutrition: false,
};

export function normalizeCoach(value: unknown): CoachPreferences | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const raw = value as Record<string, unknown>;
  if (
    Object.entries(coachOptions).some(
      ([key, options]) => !(options as readonly unknown[]).includes(raw[key]),
    ) ||
    typeof raw.nutrition !== "boolean"
  )
    return;
  return Object.fromEntries([
    ...Object.keys(coachOptions).map((key) => [key, raw[key]]),
    ["nutrition", raw.nutrition],
  ]) as CoachPreferences;
}

type L = readonly [string, string, string];
export const local = (value: L, language: AppLanguage) =>
  value[language === "de" ? 0 : language === "pl" ? 2 : 1];
export type Movement = "legs" | "hinge" | "push" | "pull" | "core" | "cardio";
export type CatalogExercise = {
  id: string;
  name: L;
  muscles: L;
  movement: Movement;
  equipment: Option<"equipment">;
  cue: L;
  aliases?: readonly string[];
};
export const exerciseCatalog: readonly CatalogExercise[] = [
  {
    id: "squat",
    name: ["Kniebeuge", "Bodyweight squat", "Przysiad"],
    muscles: ["Beine · Gesäß", "Legs · glutes", "Nogi · pośladki"],
    movement: "legs",
    equipment: "none",
    cue: [
      "Füße stabil, Hüfte nach hinten und unten. Knie folgen den Fußspitzen.",
      "Keep feet planted, sit back and down. Knees follow toes.",
      "Stopy stabilnie, biodra w tył i w dół. Kolana w kierunku palców.",
    ],
  },
  {
    id: "split",
    name: ["Ausfallschritte", "Split squat", "Wykroki"],
    muscles: ["Beine · Gesäß", "Legs · glutes", "Nogi · pośladki"],
    movement: "legs",
    equipment: "none",
    cue: [
      "Großer Schritt, kontrolliert absenken und über den vorderen Fuß aufrichten.",
      "Take a long step, lower slowly and push through the front foot.",
      "Zrób długi krok, opuść się i wstań przez przednią stopę.",
    ],
  },
  {
    id: "legpress",
    name: ["Beinpresse", "Leg press", "Wypychanie na suwnicy"],
    muscles: ["Beine · Gesäß", "Legs · glutes", "Nogi · pośladki"],
    movement: "legs",
    equipment: "gym",
    cue: [
      "Rücken anlehnen, Füße stabil. Gewicht langsam absenken, Knie nicht durchdrücken.",
      "Support your back, plant your feet. Lower slowly; avoid locking knees.",
      "Oprzyj plecy, ustaw stopy. Opuszczaj powoli, nie blokuj kolan.",
    ],
  },
  {
    id: "goblet",
    name: ["Goblet Squat", "Goblet squat", "Przysiad goblet"],
    muscles: ["Beine · Rumpf", "Legs · core", "Nogi · tułów"],
    movement: "legs",
    equipment: "dumbbells",
    cue: [
      "Hantel vor der Brust halten, kontrolliert beugen und aufrichten.",
      "Hold the dumbbell at chest level, lower and stand with control.",
      "Trzymaj hantel przy klatce, kontroluj zejście i wstawanie.",
    ],
  },
  {
    id: "bridge",
    name: ["Glute Bridge", "Glute bridge", "Most biodrowy"],
    muscles: [
      "Gesäß · Beinrückseite",
      "Glutes · hamstrings",
      "Pośladki · tył ud",
    ],
    movement: "hinge",
    equipment: "none",
    cue: [
      "Auf dem Rücken, Füße aufstellen. Hüfte anheben, ohne ins Hohlkreuz zu gehen.",
      "Lie on your back, feet planted. Lift hips without arching the back.",
      "Połóż się, oprzyj stopy. Unieś biodra bez wyginania pleców.",
    ],
  },
  {
    id: "rdl",
    name: [
      "Rumänisches Kreuzheben mit Hanteln",
      "Dumbbell Romanian deadlift",
      "Martwy ciąg rumuński z hantlami",
    ],
    muscles: [
      "Beinrückseite · Gesäß",
      "Hamstrings · glutes",
      "Tył ud · pośladki",
    ],
    movement: "hinge",
    equipment: "dumbbells",
    cue: [
      "Hüfte nach hinten, Knie leicht gebeugt, Rücken neutral. Hanteln nah am Körper.",
      "Hinge at the hips, soften knees, keep back neutral and weights close.",
      "Cofnij biodra, lekko ugnij kolana, trzymaj plecy neutralnie i hantle blisko.",
    ],
  },
  {
    id: "legcurl",
    name: ["Beinbeuger", "Leg curl", "Uginanie nóg"],
    muscles: ["Beinrückseite", "Hamstrings", "Tył ud"],
    movement: "hinge",
    equipment: "gym",
    cue: [
      "Gerät passend einstellen, Beine langsam beugen und kontrolliert zurückführen.",
      "Adjust the machine, curl slowly and return with control.",
      "Ustaw maszynę, powoli ugnij nogi i wróć kontrolowanie.",
    ],
  },
  {
    id: "pushup",
    name: ["Liegestütze erhöht", "Incline push-up", "Pompki na podwyższeniu"],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "none",
    cue: [
      "Hände auf einer festen erhöhten Fläche abstützen, Körper gerade. Brust kontrolliert absenken.",
      "Use a stable raised surface, keep body straight and lower chest slowly.",
      "Oprzyj dłonie na stabilnym podwyższeniu, utrzymuj prosty tułów.",
    ],
  },
  {
    id: "press",
    name: ["Brustpresse", "Chest press", "Wyciskanie na maszynie"],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Griffe auf Brusthöhe, Schulterblätter stabil. Langsam drücken und zurückführen.",
      "Set handles at chest height, keep shoulders stable, press and return slowly.",
      "Ustaw uchwyty na wysokości klatki, stabilizuj barki, wyciskaj powoli.",
    ],
  },
  {
    id: "bench",
    name: ["Bankdrücken", "Bench press", "Wyciskanie na ławce"],
    aliases: ["bankdrucken", "Bankdruecken"],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Stabile Bank und Sicherheitsablagen nutzen. Mit leichtem Gewicht starten, Schulterblätter stabil halten.",
      "Use a stable bench and safety supports. Start light and keep shoulders stable.",
      "Użyj stabilnej ławki i zabezpieczeń. Zacznij lekko, stabilizuj barki.",
    ],
  },
  {
    id: "latpulldown",
    name: ["Latzug", "Lat pulldown", "Ściąganie drążka"],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "gym",
    cue: [
      "Aufrecht sitzen, Drückpolster einstellen. Drück die Ellbogen nach unten, zieh den Griff vor den Körper.",
      "Sit tall, set thigh pads. Drive elbows down and pull the handle in front of you.",
      "Usiądź prosto, ustaw podpórki. Kieruj łokcie w dół i ściągaj drążek przed sobą.",
    ],
  },
  {
    id: "floorpress",
    name: [
      "Kurzhantel-Floor-Press",
      "Dumbbell floor press",
      "Wyciskanie hantli na podłodze",
    ],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "dumbbells",
    cue: [
      "Auf dem Rücken liegen, Ellbogen kontrolliert zum Boden führen und hochdrücken.",
      "Lie on your back, lower elbows gently to the floor and press up.",
      "Leżąc na plecach opuść łokcie do podłogi i wyciśnij hantle.",
    ],
  },
  {
    id: "row",
    name: ["Rudern am Kabel", "Cable row", "Wiosłowanie na wyciągu"],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "gym",
    cue: [
      "Aufrecht sitzen, Ellbogen nach hinten ziehen. Rückweg ohne Schwung.",
      "Sit tall, draw elbows back, return without swinging.",
      "Usiądź prosto, pociągnij łokcie w tył, wróć bez rozpędu.",
    ],
  },
  {
    id: "dbrow",
    name: ["Kurzhantel-Rudern", "Dumbbell row", "Wiosłowanie hantlą"],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "dumbbells",
    cue: [
      "Mit stabiler Stütze, Rücken neutral, Ellbogen Richtung Hüfte ziehen.",
      "Use stable support, keep back neutral, pull elbow toward hip.",
      "Podeprzyj się stabilnie, utrzymuj plecy neutralnie, ciągnij łokieć do biodra.",
    ],
  },
  {
    id: "prone",
    name: ["Rückenheben W", "Prone W raise", "Unoszenie ramion W"],
    muscles: [
      "Oberer Rücken · Schultern",
      "Upper back · shoulders",
      "Górne plecy · barki",
    ],
    movement: "pull",
    equipment: "none",
    cue: [
      "In Bauchlage Arme in W-Form leicht anheben, Schulterblätter zusammenziehen.",
      "Lie face down, gently lift arms in a W and squeeze shoulder blades.",
      "Leżąc na brzuchu lekko unieś ramiona w kształcie W i zbliż łopatki.",
    ],
  },
  {
    id: "pullup",
    name: [
      "Unterstützte Klimmzüge",
      "Assisted pull-up",
      "Podciąganie z pomocą",
    ],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "bar",
    cue: [
      "Nur an stabiler Stange mit sicherer Unterstützung. Langsam hochziehen und ablassen.",
      "Use a secure bar and appropriate assistance. Pull up and lower slowly.",
      "Użyj stabilnego drążka i bezpiecznego wsparcia, podciągaj się powoli.",
    ],
  },
  {
    id: "deadbug",
    name: ["Dead Bug", "Dead bug", "Martwy robak"],
    muscles: ["Rumpf", "Core", "Tułów"],
    movement: "core",
    equipment: "none",
    cue: [
      "Rückenlage, gegenüberliegenden Arm und Bein langsam strecken. Rumpf stabil halten.",
      "On your back, extend opposite arm and leg slowly, keeping core steady.",
      "Na plecach powoli prostuj przeciwną rękę i nogę, stabilizuj tułów.",
    ],
  },
  {
    id: "bird",
    name: ["Bird Dog", "Bird dog", "Bird dog"],
    muscles: ["Rumpf · Rücken", "Core · back", "Tułów · plecy"],
    movement: "core",
    equipment: "none",
    cue: [
      "Im Vierfüßlerstand gegenüberliegenden Arm und Bein strecken. Becken ruhig halten.",
      "On hands and knees, extend opposite arm and leg without twisting.",
      "W klęku podpartym wyprostuj przeciwną rękę i nogę, utrzymuj miednicę stabilnie.",
    ],
  },
  {
    id: "walk",
    name: ["Zügiges Gehen", "Brisk walking", "Szybki marsz"],
    muscles: ["Ausdauer", "Endurance", "Wytrzymałość"],
    movement: "cardio",
    equipment: "none",
    cue: [
      "Beginne locker. Wähle ein Tempo, bei dem du noch sprechen kannst.",
      "Start gently and choose a pace where you can still talk.",
      "Zacznij spokojnie, w tempie pozwalającym rozmawiać.",
    ],
  },
  {
    id: "treadmill",
    name: ["Laufband", "Treadmill", "Bieżnia"],
    muscles: ["Ausdauer", "Endurance", "Wytrzymałość"],
    movement: "cardio",
    equipment: "gym",
    cue: [
      "Beginne langsam und erhöhe das Tempo nur, wenn du dich sicher fühlst.",
      "Start slowly and increase speed only when comfortable.",
      "Zacznij powoli i zwiększ tempo tylko wtedy, gdy czujesz się pewnie.",
    ],
  },
  {
    id: "bike",
    name: ["Fahrradergometer", "Stationary bike", "Rower stacjonarny"],
    muscles: ["Ausdauer · Beine", "Endurance · legs", "Wytrzymałość · nogi"],
    movement: "cardio",
    equipment: "gym",
    cue: [
      "Sattel bequem einstellen, locker starten und gleichmäßig treten.",
      "Adjust the seat, start gently and pedal steadily.",
      "Ustaw siodełko, zacznij lekko i pedałuj równomiernie.",
    ],
  },
  {
    id: "inclinepress",
    name: [
      "Schrägbrustpresse",
      "Incline chest press",
      "Wyciskanie na maszynie skośnej",
    ],
    aliases: ["Brustpresse schräg", "Schrägbankpresse"],
    muscles: [
      "Obere Brust · Trizeps",
      "Upper chest · triceps",
      "Górna klatka · triceps",
    ],
    movement: "push",
    equipment: "gym",
    cue: [
      "Sitz passend einstellen, Rücken anlehnen und Griffe kontrolliert nach oben vorne drücken.",
      "Adjust the seat, support your back and press the handles up and forward with control.",
      "Ustaw siedzisko, oprzyj plecy i wyciskaj uchwyty w górę i do przodu.",
    ],
  },
  {
    id: "flatpress",
    name: [
      "Brustpresse flach",
      "Flat chest press",
      "Wyciskanie poziome na maszynie",
    ],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Rücken anlehnen, Griffe auf Brusthöhe einstellen und gleichmäßig drücken.",
      "Support your back, set handles at chest height and press smoothly.",
      "Oprzyj plecy, ustaw uchwyty na wysokości klatki i wyciskaj płynnie.",
    ],
  },
  {
    id: "pecdeck",
    name: ["Butterfly", "Pec deck", "Rozpiętki na maszynie"],
    aliases: ["Pec Deck", "Brustfly Maschine"],
    muscles: ["Brust", "Chest", "Klatka"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Sitz einstellen, Ellbogen leicht gebeugt lassen und Arme vor der Brust zusammenführen.",
      "Adjust the seat, keep elbows slightly bent and bring arms together in front of your chest.",
      "Ustaw siedzisko, lekko ugnij łokcie i zbliż ramiona przed klatką.",
    ],
  },
  {
    id: "shoulderpress",
    name: [
      "Schulterpresse",
      "Machine shoulder press",
      "Wyciskanie barków na maszynie",
    ],
    muscles: ["Schultern · Trizeps", "Shoulders · triceps", "Barki · triceps"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Rücken anlehnen, Sitz auf Griffhöhe einstellen und kontrolliert nach oben drücken.",
      "Support your back, adjust the seat to handle height and press upwards with control.",
      "Oprzyj plecy, ustaw siedzisko do wysokości uchwytów i wyciskaj w górę.",
    ],
  },
  {
    id: "lateralraise",
    name: [
      "Seitheben an der Maschine",
      "Machine lateral raise",
      "Unoszenie bokiem na maszynie",
    ],
    muscles: ["Seitliche Schulter", "Side deltoids", "Boczne barki"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Polster passend einstellen, Arme seitlich anheben und langsam absenken.",
      "Adjust the pads, raise arms to the sides and lower slowly.",
      "Ustaw podpórki, unoś ramiona na boki i opuszczaj powoli.",
    ],
  },
  {
    id: "machinerow",
    name: ["Rudermaschine", "Seated row machine", "Wiosłowanie na maszynie"],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "gym",
    cue: [
      "Brustpolster einstellen, Ellbogen nach hinten führen und ohne Schwung zurück.",
      "Adjust the chest pad, draw elbows back and return without swinging.",
      "Ustaw podpórkę klatki, prowadź łokcie w tył i wracaj bez rozpędu.",
    ],
  },
  {
    id: "reversefly",
    name: [
      "Reverse Butterfly",
      "Reverse pec deck",
      "Odwrotne rozpiętki na maszynie",
    ],
    muscles: [
      "Hintere Schulter · oberer Rücken",
      "Rear deltoids · upper back",
      "Tylne barki · górne plecy",
    ],
    movement: "pull",
    equipment: "gym",
    cue: [
      "Brust am Polster halten und Arme mit leicht gebeugten Ellbogen nach außen führen.",
      "Keep chest against the pad and guide arms out with softly bent elbows.",
      "Oprzyj klatkę o podpórkę i prowadź lekko ugięte ramiona na zewnątrz.",
    ],
  },
  {
    id: "legextension",
    name: ["Beinstrecker", "Leg extension", "Prostowanie nóg na maszynie"],
    muscles: ["Oberschenkelvorderseite", "Quadriceps", "Mięśnie czworogłowe"],
    movement: "legs",
    equipment: "gym",
    cue: [
      "Knie an der Drehachse ausrichten, Beine gleichmäßig strecken und langsam absenken.",
      "Align knees with the pivot, extend smoothly and lower slowly.",
      "Ustaw kolana przy osi obrotu, prostuj nogi płynnie i opuszczaj powoli.",
    ],
  },
  {
    id: "hacksquat",
    name: [
      "Hackenschmidt-Kniebeuge",
      "Hack squat machine",
      "Hack przysiad na maszynie",
    ],
    aliases: ["Hack Squat", "Hackenschmidt"],
    muscles: ["Beine · Gesäß", "Legs · glutes", "Nogi · pośladki"],
    movement: "legs",
    equipment: "gym",
    cue: [
      "Schulterpolster und Sicherung prüfen, Füße stabil halten und kontrolliert beugen.",
      "Check shoulder pads and safety stops, plant feet and squat with control.",
      "Sprawdź podpórki i zabezpieczenia, ustaw stopy i wykonaj kontrolowany przysiad.",
    ],
  },
  {
    id: "seatedlegcurl",
    name: ["Beinbeuger sitzend", "Seated leg curl", "Uginanie nóg siedząc"],
    muscles: ["Beinrückseite", "Hamstrings", "Tył ud"],
    movement: "hinge",
    equipment: "gym",
    cue: [
      "Knie an der Geräteachse ausrichten, Polster einstellen und Beine langsam beugen.",
      "Align knees with the pivot, adjust pads and curl slowly.",
      "Ustaw kolana przy osi, dopasuj podpórki i powoli uginaj nogi.",
    ],
  },
  {
    id: "hipthrust",
    name: [
      "Hip-Thrust-Maschine",
      "Hip thrust machine",
      "Hip thrust na maszynie",
    ],
    muscles: ["Gesäß", "Glutes", "Pośladki"],
    movement: "hinge",
    equipment: "gym",
    cue: [
      "Polster an der Hüfte einstellen, Füße stabil halten und Hüfte kontrolliert strecken.",
      "Adjust the hip pad, plant your feet and extend your hips with control.",
      "Ustaw poduszkę na biodrach, oprzyj stopy i prostuj biodra kontrolowanie.",
    ],
  },
  {
    id: "calfraise",
    name: [
      "Wadenheben an der Maschine",
      "Machine calf raise",
      "Wspięcia na palce na maszynie",
    ],
    muscles: ["Waden", "Calves", "Łydki"],
    movement: "legs",
    equipment: "gym",
    cue: [
      "Ballen stabil aufstellen, Fersen kontrolliert heben und senken.",
      "Plant the balls of your feet, raise and lower heels with control.",
      "Oprzyj przodostopie stabilnie, unoś i opuszczaj pięty kontrolowanie.",
    ],
  },
  {
    id: "hipabduction",
    name: [
      "Abduktorenmaschine",
      "Hip abduction machine",
      "Odwodzenie nóg na maszynie",
    ],
    muscles: ["Seitliches Gesäß", "Outer glutes", "Boczne pośladki"],
    movement: "hinge",
    equipment: "gym",
    cue: [
      "Sitz und Polster einstellen, Knie gleichmäßig nach außen führen und langsam zurück.",
      "Adjust the seat and pads, move knees outward smoothly and return slowly.",
      "Ustaw siedzisko i podpórki, prowadź kolana na zewnątrz i wracaj powoli.",
    ],
  },
  {
    id: "hipadduction",
    name: [
      "Adduktorenmaschine",
      "Hip adduction machine",
      "Przywodzenie nóg na maszynie",
    ],
    muscles: ["Oberschenkelinnenseite", "Inner thighs", "Wewnętrzne uda"],
    movement: "legs",
    equipment: "gym",
    cue: [
      "Bequeme Startposition einstellen, Beine kontrolliert zusammenführen und langsam öffnen.",
      "Set a comfortable starting position, bring legs together with control and slowly reopen.",
      "Ustaw wygodną pozycję początkową, zbliżaj nogi kontrolowanie i powoli otwieraj.",
    ],
  },
  {
    id: "abcrunch",
    name: ["Bauchmaschine", "Ab crunch machine", "Brzuszki na maszynie"],
    muscles: ["Bauch", "Abdominals", "Brzuch"],
    movement: "core",
    equipment: "gym",
    cue: [
      "Gerät einstellen, Oberkörper aus dem Bauch einrollen und langsam zurückführen.",
      "Adjust the machine, curl your torso using your abs and return slowly.",
      "Ustaw maszynę, zginaj tułów mięśniami brzucha i wracaj powoli.",
    ],
  },
  {
    id: "tricepspushdown",
    name: [
      "Trizepsdrücken am Kabel",
      "Cable triceps pushdown",
      "Prostowanie ramion na wyciągu",
    ],
    muscles: ["Trizeps", "Triceps", "Triceps"],
    movement: "push",
    equipment: "gym",
    cue: [
      "Ellbogen am Körper halten, Unterarme nach unten strecken und langsam zurückführen.",
      "Keep elbows close, extend forearms downward and return slowly.",
      "Trzymaj łokcie przy tułowiu, prostuj przedramiona w dół i wracaj powoli.",
    ],
  },
  {
    id: "bicepscurl",
    name: [
      "Bizepsmaschine",
      "Machine biceps curl",
      "Uginanie ramion na maszynie",
    ],
    muscles: ["Bizeps", "Biceps", "Biceps"],
    movement: "pull",
    equipment: "gym",
    cue: [
      "Oberarme am Polster halten, Ellbogen beugen und Gewicht langsam absenken.",
      "Keep upper arms on the pad, curl and lower slowly.",
      "Oprzyj ramiona o podpórkę, zginaj łokcie i opuszczaj powoli.",
    ],
  },
  {
    id: "elliptical",
    name: ["Crosstrainer", "Elliptical trainer", "Orbitrek"],
    muscles: ["Ausdauer", "Endurance", "Wytrzymałość"],
    movement: "cardio",
    equipment: "gym",
    cue: [
      "Mit niedrigem Widerstand beginnen und gleichmäßig in aufrechter Haltung bewegen.",
      "Start at low resistance and move steadily with an upright posture.",
      "Zacznij z małym oporem i poruszaj się płynnie w pozycji wyprostowanej.",
    ],
  },
  {
    id: "pushupstandard",
    name: ["Liegestütze", "Push-up", "Pompki"],
    muscles: ["Brust · Trizeps", "Chest · triceps", "Klatka · triceps"],
    movement: "push",
    equipment: "none",
    cue: [
      "Körper gerade halten, Brust kontrolliert absenken und nach oben drücken.",
      "Keep your body straight, lower your chest with control and press up.",
      "Utrzymuj prosty tułów, opuszczaj klatkę kontrolowanie i wypychaj w górę.",
    ],
  },
  {
    id: "dbshoulderpress",
    name: [
      "Kurzhantel-Schulterdrücken",
      "Dumbbell shoulder press",
      "Wyciskanie hantli nad głowę",
    ],
    muscles: ["Schultern · Trizeps", "Shoulders · triceps", "Barki · triceps"],
    movement: "push",
    equipment: "dumbbells",
    cue: [
      "Rumpf stabil halten, Hanteln von Schulterhöhe kontrolliert nach oben drücken.",
      "Brace your torso and press dumbbells up from shoulder height with control.",
      "Ustabilizuj tułów i wyciskaj hantle nad głowę z wysokości barków.",
    ],
  },
  {
    id: "plankalternating",
    name: [
      "Schultertippen im Stütz",
      "Plank shoulder taps",
      "Dotykanie barków w podporze",
    ],
    muscles: ["Rumpf · Schultern", "Core · shoulders", "Tułów · barki"],
    movement: "core",
    equipment: "none",
    cue: [
      "Im hohen Stütz abwechselnd die gegenüberliegende Schulter berühren, Becken ruhig halten.",
      "In a high plank, tap opposite shoulders alternately and keep hips steady.",
      "W wysokim podporze dotykaj naprzemiennie przeciwnego barku, stabilizuj biodra.",
    ],
  },
  {
    id: "scapularpullup",
    name: [
      "Schulterblatt-Klimmzüge",
      "Scapular pull-up",
      "Podciąganie łopatkowe",
    ],
    muscles: [
      "Rücken · Schulterblätter",
      "Back · shoulder blades",
      "Plecy · łopatki",
    ],
    movement: "pull",
    equipment: "bar",
    cue: [
      "An einer sicheren Stange mit gestreckten Armen hängen, Schulterblätter sanft nach unten ziehen und lösen.",
      "Hang from a secure bar with straight arms, gently draw shoulder blades down and release.",
      "Zawiśnij na stabilnym drążku z prostymi ramionami, delikatnie ściągnij łopatki w dół i rozluźnij.",
    ],
  },
  {
    id: "strictpullup",
    name: ["Klimmzüge", "Pull-up", "Podciąganie"],
    muscles: ["Rücken · Bizeps", "Back · biceps", "Plecy · biceps"],
    movement: "pull",
    equipment: "bar",
    cue: [
      "An einer sicheren Stange ohne Schwung hochziehen und kontrolliert ablassen.",
      "Pull up on a secure bar without swinging and lower with control.",
      "Podciągaj się na stabilnym drążku bez bujania i opuszczaj kontrolowanie.",
    ],
  },
  {
    id: "dbcurl",
    name: [
      "Kurzhantel-Bizepscurls",
      "Dumbbell biceps curl",
      "Uginanie ramion z hantlami",
    ],
    muscles: ["Bizeps", "Biceps", "Biceps"],
    movement: "pull",
    equipment: "dumbbells",
    cue: [
      "Ellbogen am Körper halten, Hanteln ohne Schwung anheben und langsam absenken.",
      "Keep elbows close, curl without swinging and lower slowly.",
      "Trzymaj łokcie przy tułowiu, unoś hantle bez rozpędu i opuszczaj powoli.",
    ],
  },
  {
    id: "dblateralraise",
    name: [
      "Kurzhantel-Seitheben",
      "Dumbbell lateral raise",
      "Unoszenie hantli bokiem",
    ],
    muscles: ["Seitliche Schulter", "Side deltoids", "Boczne barki"],
    movement: "push",
    equipment: "dumbbells",
    cue: [
      "Mit leichtem Gewicht und locker gebeugten Ellbogen seitlich anheben und langsam absenken.",
      "Use light weights, raise to the sides with softly bent elbows and lower slowly.",
      "Użyj lekkich hantli, unoś lekko ugięte ramiona na boki i opuszczaj powoli.",
    ],
  },
  {
    id: "dbtriceps",
    name: [
      "Kurzhantel-Trizepsstrecken",
      "Dumbbell triceps extension",
      "Prostowanie ramion z hantlem",
    ],
    muscles: ["Trizeps", "Triceps", "Triceps"],
    movement: "push",
    equipment: "dumbbells",
    cue: [
      "Mit beiden Händen eine leichte Hantel hinter dem Kopf halten, Ellbogen kontrolliert strecken.",
      "Hold a light dumbbell with both hands behind your head and extend elbows with control.",
      "Trzymaj lekki hantel oburącz za głową i prostuj łokcie kontrolowanie.",
    ],
  },
  {
    id: "standingcalf",
    name: [
      "Wadenheben im Stand",
      "Standing calf raise",
      "Wspięcia na palce stojąc",
    ],
    muscles: ["Waden", "Calves", "Łydki"],
    movement: "legs",
    equipment: "none",
    cue: [
      "Bei Bedarf festhalten, Fersen anheben und langsam absenken.",
      "Hold a stable support if needed, raise and lower heels slowly.",
      "W razie potrzeby przytrzymaj stabilną podporę, unoś i opuszczaj pięty powoli.",
    ],
  },
  {
    id: "sidelegraise",
    name: [
      "Seitliches Beinheben",
      "Side-lying leg raise",
      "Unoszenie nogi bokiem w leżeniu",
    ],
    muscles: ["Seitliches Gesäß", "Outer glutes", "Boczne pośladki"],
    movement: "hinge",
    equipment: "none",
    cue: [
      "In Seitenlage Becken ruhig halten, oberes Bein kontrolliert anheben und absenken.",
      "Lie on your side, keep pelvis steady and raise and lower the top leg with control.",
      "Leżąc na boku utrzymuj miednicę stabilnie i unoś oraz opuszczaj górną nogę.",
    ],
  },
  {
    id: "jog",
    name: ["Lockeres Joggen", "Easy jogging", "Lekki trucht"],
    muscles: ["Ausdauer", "Endurance", "Wytrzymałość"],
    movement: "cardio",
    equipment: "none",
    cue: [
      "Locker beginnen, ein gleichmäßiges Tempo wählen und bei Bedarf Gehpausen einlegen.",
      "Start gently, keep a steady pace and take walking breaks as needed.",
      "Zacznij spokojnie, utrzymuj równe tempo i w razie potrzeby rób przerwy na marsz.",
    ],
  },
];

export function availableExercises(coach: CoachPreferences) {
  const equipment =
    coach.location === "outdoors" && coach.equipment === "gym"
      ? "none"
      : coach.equipment;
  return exerciseCatalog.filter(
    (item) =>
      item.equipment === "none" ||
      ((coach.style !== "bodyweight" ||
        item.equipment === "bar" ||
        item.movement === "cardio") &&
        (item.equipment === equipment ||
          (equipment === "gym" &&
            (item.equipment === "dumbbells" ||
              (coach.location === "gym" && item.equipment === "bar"))))),
  );
}

export function findCatalogExercise(name: string) {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
      .toLowerCase();
  const normalized = normalize(name);
  return exerciseCatalog.find((item) =>
    [...item.name, ...(item.aliases ?? [])].some(
      (label) => normalize(label) === normalized,
    ),
  );
}
export function alternativesFor(
  exercise: CatalogExercise,
  coach?: CoachPreferences,
) {
  const alternatives = (
    coach ? availableExercises(coach) : exerciseCatalog
  ).filter(
    (item) => item.id !== exercise.id && item.movement === exercise.movement,
  );
  const group = exerciseGroups.find((ids) => ids.includes(exercise.id));
  return alternatives.sort((a, b) => {
    const rank = (item: CatalogExercise) =>
      (group?.includes(item.id) ? 0 : 4) +
      (item.equipment === exercise.equipment ? 0 : 1) +
      (exercise.equipment === "gym" && item.id === "bench" ? 1 : 0);
    return rank(a) - rank(b);
  });
}

// Keep the main movements and accessory slots distinct, especially chest and shoulder work.
const exerciseGroups: readonly (readonly string[])[] = [
  [
    "press",
    "inclinepress",
    "flatpress",
    "pecdeck",
    "bench",
    "floorpress",
    "pushup",
    "pushupstandard",
  ],
  ["legpress", "hacksquat", "legextension", "goblet", "squat", "split"],
  ["legcurl", "seatedlegcurl", "hipthrust", "rdl", "bridge"],
  [
    "latpulldown",
    "row",
    "machinerow",
    "dbrow",
    "pullup",
    "strictpullup",
    "scapularpullup",
    "prone",
  ],
  ["shoulderpress", "lateralraise", "dbshoulderpress", "dblateralraise"],
  ["reversefly", "prone"],
  ["calfraise", "standingcalf"],
  ["tricepspushdown", "dbtriceps"],
  ["bicepscurl", "dbcurl"],
  ["hipabduction", "sidelegraise"],
  ["hipadduction"],
];

const mainExerciseIds: Record<Movement, readonly string[]> = {
  legs: ["squat", "split", "goblet"],
  push: ["pushup", "pushupstandard", "floorpress"],
  pull: ["prone", "dbrow", "pullup", "scapularpullup", "strictpullup"],
  hinge: ["bridge", "rdl"],
  core: ["deadbug", "bird", "plankalternating"],
  cardio: ["walk", "jog", "treadmill", "bike", "elliptical"],
};

function machineStrengthExercises(
  coach: CoachPreferences,
  index: number,
  split: boolean,
  count: number,
) {
  const beginner = coach.level === "beginner";
  const chest = ["press", "inclinepress", "flatpress"][
    split ? Math.floor(index / 2) % 3 : index % 3
  ];
  const legs = beginner || index % 2 === 0 ? "legpress" : "hacksquat";
  const back = index % 2 === 0 ? "latpulldown" : "machinerow";
  const otherBack = back === "latpulldown" ? "row" : "latpulldown";
  const hamstrings = index % 2 === 0 ? "legcurl" : "seatedlegcurl";
  const core =
    coach.style === "mixed" && index % 2 === 1 ? "deadbug" : "abcrunch";
  const ids = split
    ? index % 2 === 0
      ? [
          chest,
          back,
          index === 0 ? otherBack : "shoulderpress",
          index === 0 ? "shoulderpress" : otherBack,
          "pecdeck",
          "lateralraise",
          "tricepspushdown",
          "bicepscurl",
        ]
      : [
          legs,
          hamstrings,
          "hipthrust",
          "legextension",
          "calfraise",
          core,
          "hipabduction",
          "hipadduction",
        ]
    : [
        count === 3 && index % 2 === 1 ? hamstrings : legs,
        chest,
        back,
        hamstrings,
        count === 5 && index === 2
          ? core
          : index % 2 === 0
            ? "shoulderpress"
            : "pecdeck",
        core,
        otherBack,
        index % 2 === 0 ? "pecdeck" : "legextension",
      ];
  return ids
    .slice(0, count)
    .map((id) => exerciseCatalog.find((item) => item.id === id)!);
}

export function recommendedDays(count: number): Weekday[] {
  const days: Weekday[] = [
    "monday",
    "thursday",
    "saturday",
    "tuesday",
    "friday",
    "wednesday",
    "sunday",
  ];
  const order: Weekday[] = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  return order.filter((day) => days.slice(0, count).includes(day));
}

export function generateTrainingPlan(
  coach: CoachPreferences,
  language: AppLanguage,
  createId: () => string,
  now = new Date(),
): Workout[] {
  const available = availableExercises(coach);
  const sets = coach.level === "beginner" || coach.minutes <= 30 ? 2 : 3;
  const reps = coach.level === "beginner" ? 8 : 10;
  const groups: Movement[] = ["legs", "push", "pull", "hinge", "core"];
  const count =
    coach.minutes <= 20 || (coach.minutes === 30 && coach.goal !== "muscle")
      ? 3
      : coach.minutes <= 30
        ? 4
        : coach.minutes <= 45
          ? 5
          : coach.minutes <= 60
            ? 6
            : 8;
  const machinesAvailable =
    coach.equipment === "gym" &&
    coach.location !== "outdoors" &&
    coach.style !== "bodyweight";
  const strengthDays = Math.min(
    coach.goal === "endurance"
      ? Math.min(2, coach.days - 1)
      : coach.level === "beginner"
        ? 3
        : 4,
    coach.days,
  );
  const stamp = now.toISOString();
  const programId = createId();
  const weekdays = recommendedDays(coach.days);
  const makeExercise = (
    item: CatalogExercise,
    cardioMinutes: number,
  ): Exercise => ({
    id: createId(),
    name: local(item.name, language),
    kind: item.movement === "cardio" ? "cardio" : "strength",
    ...(item.movement === "cardio"
      ? { cardio: { durationSeconds: cardioMinutes * 60 } }
      : {}),
    sets,
    reps,
    repsPerSet: Array(sets).fill(reps),
    weightsPerSetKg: Array(sets).fill(null),
    note: local(item.cue, language),
  });
  let strengthIndex = 0;
  return Array.from({ length: coach.days }, (_, index) => {
    const strength =
      Math.floor(((index + 1) * strengthDays) / coach.days) >
      Math.floor((index * strengthDays) / coach.days);
    const pick = (movement: Movement, offset: number) => {
      const candidates = available.filter(
        (item) =>
          item.movement === movement &&
          mainExerciseIds[movement].includes(item.id) &&
          (coach.level !== "beginner" ||
            !["pushupstandard", "plankalternating", "jog"].includes(item.id)) &&
          (item.id !== "jog" || coach.location === "outdoors"),
      );
      if (movement === "cardio") {
        const cardioMachines = candidates.filter(
          (item) => item.equipment === "gym",
        );
        return (cardioMachines.length ? cardioMachines : candidates)[
          offset % (cardioMachines.length || candidates.length)
        ];
      }
      const preferred = candidates.filter((item) => item.equipment !== "none");
      const bodyweight = candidates.filter((item) => item.equipment === "none");
      if (
        movement === "pull" &&
        (coach.equipment === "bar" ||
          (coach.style === "bodyweight" && coach.equipment === "gym"))
      ) {
        const barId =
          coach.level === "beginner" ? "scapularpullup" : "strictpullup";
        const barExercise = candidates.find((item) => item.id === barId);
        if (barExercise) return barExercise;
      }
      const useEquipment =
        coach.style === "weights" ||
        (coach.style === "bodyweight" &&
          coach.equipment === "bar" &&
          movement === "pull") ||
        (coach.style === "mixed" &&
          (offset + groups.indexOf(movement)) % 2 === 0);
      const pool =
        useEquipment && preferred.length
          ? preferred
          : bodyweight.length
            ? bodyweight
            : candidates;
      return pool[offset % pool.length];
    };
    const movements = strength
      ? strengthDays === 4
        ? ((strengthIndex % 2 === 0
            ? ["push", "pull", "core"]
            : ["legs", "hinge", "core"]) as Movement[])
        : count === 3 && strengthIndex % 2 === 1
          ? (["hinge", "push", "pull"] as Movement[])
          : count === 4 && strengthIndex % 2 === 1
            ? (["legs", "push", "pull", "core"] as Movement[])
            : groups.slice(0, count)
      : (["cardio"] as Movement[]);
    const selected =
      strength && machinesAvailable
        ? machineStrengthExercises(
            coach,
            strengthIndex,
            strengthDays === 4,
            count,
          )
        : movements.map((movement) =>
            pick(movement, strength ? strengthIndex : index),
          );
    if (strength && !machinesAvailable && selected.length < count) {
      const upperAccessories = [
        "dbshoulderpress",
        "dblateralraise",
        "dbcurl",
        "dbtriceps",
      ];
      const lowerAccessories = ["standingcalf", "sidelegraise", "split"];
      const accessoryIds =
        strengthDays === 4
          ? strengthIndex % 2 === 0
            ? upperAccessories
            : lowerAccessories
          : [...upperAccessories, ...lowerAccessories];
      for (const id of accessoryIds) {
        if (selected.length >= count) break;
        const item = available.find((exercise) => exercise.id === id);
        if (item && !selected.some((exercise) => exercise.id === id))
          selected.push(item);
      }
    }
    const exercises = selected.map((item) =>
      makeExercise(
        item,
        Math.max(
          10,
          Math.min(coach.minutes - 5, coach.level === "beginner" ? 25 : 45),
        ),
      ),
    );
    if (strength && coach.minutes >= 30 && coach.goal !== "muscle") {
      exercises.push(
        makeExercise(
          pick("cardio", index),
          coach.minutes === 30
            ? 6
            : coach.goal === "fatLoss" || coach.goal === "endurance"
              ? 12
              : 10,
        ),
      );
    }
    const title = strength
      ? `${local(strengthDays === 4 ? (strengthIndex % 2 === 0 ? ["Oberkörper", "Upper body", "Góra ciała"] : ["Unterkörper", "Lower body", "Dół ciała"]) : ["Ganzkörper", "Full body", "Całe ciało"], language)} ${String.fromCharCode(65 + strengthIndex++)}`
      : `${local(["Ausdauer", "Cardio", "Cardio"], language)} ${index + 1}`;
    return {
      id: createId(),
      coachProgram: { id: programId, day: weekdays[index], level: coach.level },
      title,
      createdAt: stamp,
      updatedAt: stamp,
      exercises,
    };
  });
}

export function chooseCoachWorkout(
  workouts: readonly Workout[],
  now = new Date(),
  currentDays?: readonly Weekday[],
): Workout | undefined {
  const latest = workouts
    .filter((workout) => workout.coachProgram)
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!latest?.coachProgram) return;
  const group = workouts.filter(
    (workout) => workout.coachProgram?.id === latest.coachProgram!.id,
  );
  const weekday: Weekday[] = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const mondayFirst = [...weekday.slice(1), weekday[0]];
  const scheduledGroup = group
    .filter((workout) => workout.coachProgram?.day)
    .sort(
      (a, b) =>
        mondayFirst.indexOf(a.coachProgram!.day!) -
        mondayFirst.indexOf(b.coachProgram!.day!),
    );
  const actualDays = currentDays
    ? mondayFirst.filter((day) => currentDays.includes(day))
    : scheduledGroup.map((workout) => workout.coachProgram!.day!);
  if (
    scheduledGroup.length === group.length &&
    actualDays.length === group.length &&
    new Set(actualDays).size === group.length
  ) {
    for (let offset = 0; offset < 7; offset++) {
      const index = actualDays.indexOf(weekday[(now.getDay() + offset) % 7]);
      if (index < 0) continue;
      const candidate = scheduledGroup[index];
      if (
        offset !== 0 ||
        !candidate.completedAt ||
        new Date(candidate.completedAt).toDateString() !== now.toDateString()
      )
        return candidate;
    }
  }
  return group
    .slice()
    .sort(
      (a, b) =>
        (a.completedAt ? Date.parse(a.completedAt) : 0) -
        (b.completedAt ? Date.parse(b.completedAt) : 0),
    )[0];
}

export function nutritionEstimate(
  coach: CoachPreferences | undefined,
  weightKg?: number,
  heightCm?: number,
  age?: number,
) {
  if (
    !coach?.nutrition ||
    coach.sex === "unspecified" ||
    !weightKg ||
    !heightCm ||
    !age ||
    age < 20 ||
    age > 78 ||
    weightKg < 35 ||
    weightKg > 200 ||
    heightCm < 120 ||
    heightCm > 220
  )
    return;
  const bmi = weightKg / (heightCm / 100) ** 2;
  if (bmi < 18.5 || bmi > 40) return;
  const resting =
    10 * weightKg +
    6.25 * heightCm -
    5 * age +
    (coach.sex === "male" ? 5 : -161);
  const maintenance =
    resting * { low: 1.4, medium: 1.6, high: 1.8 }[coach.activity];
  const adjustment =
    coach.goal === "muscle"
      ? 150
      : coach.goal === "fatLoss" && bmi >= 20
        ? -Math.min(300, maintenance * 0.1)
        : 0;
  const target = Math.max(resting, maintenance + adjustment);
  // Avoid giving unusually low calorie targets from a rough population formula.
  if (!Number.isFinite(target) || target - 100 < 1200) return;
  const round = (n: number) => Math.round(n / 50) * 50;
  const proteinWeight = Math.min(weightKg, 30 * (heightCm / 100) ** 2);
  return {
    resting: round(resting),
    maintenance: round(maintenance),
    caloriesLow: round(Math.max(resting, target - 100)),
    caloriesHigh: round(target + 100),
    proteinLow: Math.round(proteinWeight * 1.4),
    proteinHigh: Math.round(proteinWeight * 1.8),
  };
}

export function monthlyProgress(
  history: readonly WorkoutHistoryEntry[],
  now = new Date(),
) {
  const entries = history.filter((entry) => {
    const date = new Date(entry.completedAt);
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date <= now &&
      hasPerformedWorkout(entry)
    );
  });
  const roundedMinutes = (seconds: number) =>
    seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0;
  return {
    workouts: entries.length,
    sets: entries.reduce(
      (sum, entry) =>
        sum +
        (entry.completedSetCount ??
          entry.exercises.reduce(
            (total, exercise) =>
              total +
              (exercise.skipped
                ? 0
                : exercise.sets.filter((set) => set.reps > 0).length),
            0,
          )),
      0,
    ),
    minutes: roundedMinutes(
      entries.reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0),
    ),
    cardioMinutes: roundedMinutes(
      entries.reduce(
        (sum, entry) =>
          sum +
          entry.exercises.reduce(
            (total, exercise) =>
              total +
              (!exercise.skipped ? (exercise.cardio?.durationSeconds ?? 0) : 0),
            0,
          ),
        0,
      ),
    ),
  };
}
