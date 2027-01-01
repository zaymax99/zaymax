import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const secondaryScreens = [
  "app/(tabs)/reminders.tsx",
  "app/settings.tsx",
  "app/privacy.tsx",
];
const profileScreens = [
  "components/profile-bmi-card.tsx",
  "components/profile-form.tsx",
  "components/app-experience-overlay.tsx",
];
const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

describe("secondary-screen Apple UI polish", () => {
  it("keeps journal composer padding explicit on the animated card", () => {
    const source = read("app/(tabs)/reminders.tsx");
    const composer = source.slice(
      source.indexOf("<Animated.View"),
      source.indexOf("</Animated.View>"),
    );
    expect(composer).toContain("padding: 18");
    expect(composer).not.toContain('className="bg-surface p-[18px]"');
  });

  it("keeps a shared readable hierarchy instead of heavy, forced-uppercase labels", () => {
    for (const file of [...secondaryScreens, ...profileScreens]) {
      const source = read(file);
      expect(source, file).not.toContain("font-black");
      expect(source, file).not.toMatch(/fontWeight:\s*"[89]00"/);
      expect(source, file).not.toMatch(/textTransform:\s*"uppercase"/);
    }
    for (const file of secondaryScreens) {
      expect(read(file), file).toContain("ZAYMAX_DESIGN.typography.pageTitle");
      expect(read(file), file).toContain(
        "ZAYMAX_DESIGN.typography.sectionTitle",
      );
    }
  });

  it("uses shared motion controls without changing the existing tap workflows", () => {
    for (const file of [
      ...secondaryScreens.filter((name) => !name.endsWith("privacy.tsx")),
      ...profileScreens,
    ]) {
      const source = read(file);
      expect(source, file).toContain("<MotionPressable");
      expect(source, file).not.toContain("<Pressable");
    }
    expect(read("components/profile-form.tsx")).toMatch(
      /onPress=\{(?:submit|\(\) => void submit\(\))\}/,
    );
    expect(read("app/(tabs)/reminders.tsx")).toContain(
      "onPress={openDaySelection}",
    );
  });

  it("respects reduced motion while retaining birthday effects and the colorful BMI scale", () => {
    for (const file of [
      "app/(tabs)/reminders.tsx",
      "components/profile-bmi-card.tsx",
      "components/app-experience-overlay.tsx",
    ]) {
      expect(read(file), file).toContain("useGlassPreferences()");
      expect(read(file), file).toContain("reduceMotion");
    }
    const overlay = read("components/app-experience-overlay.tsx");
    expect(overlay).toContain("<BirthdayEffects animated={!reduceMotion} />");
    expect(overlay).toContain("<FloatingBalloon");
    expect(overlay).toContain("<FallingConfetti");
    expect(overlay).toContain("if (!animated)");
    const bmi = read("components/profile-bmi-card.tsx");
    for (const level of ["low", "healthy", "elevated", "high"]) {
      expect(bmi).toContain(`backgroundColor: BMI_COLORS.${level}`);
    }
    expect(bmi).toContain("calculateBmi(profile)");
    expect(bmi).toContain("bmiMarkerPosition(bmi)");
  });

  it("keeps the birthday greeting reachable on short screens and large text", () => {
    const overlay = read("components/app-experience-overlay.tsx");
    expect(overlay).toContain("style={styles.birthdayScroll}");
    expect(overlay).toContain(
      "contentContainerStyle={styles.birthdayScrollContent}",
    );
    expect(overlay).toContain('birthdayScroll: {\n    width: "100%",');
    expect(overlay).toContain('width: "100%",\n    flex: 1,');
    expect(overlay).toContain("birthdayScrollContent: {\n    flexGrow: 1,");
  });
});
