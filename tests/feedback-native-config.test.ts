import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

import config from "../app.config";

const require = createRequire(import.meta.url);
const { compileModsAsync } = require("expo/config-plugins");
const withAudio = require("expo-audio/app.plugin").default;
const withNotifications = require("expo-notifications/app.plugin").default;
const plist = require("@expo/plist").default;
const xcode = require("xcode");
const tar = require("tar");
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tempRoots: string[] = [];
const sounds = [
  "./assets/sounds/silk-rest-complete.wav",
  "./assets/sounds/bloom-rest-complete.wav",
  "./assets/sounds/glass-rest-complete.wav",
];

function pluginOptions(name: string): Record<string, unknown> {
  const entry = config.plugins?.find(
    (item) => Array.isArray(item) && item[0] === name,
  );
  if (!Array.isArray(entry)) throw new Error(`Missing ${name} plugin options`);
  return entry[1];
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "zaymax-feedback-native-test-"));
  tempRoots.push(root);
  mkdirSync(join(root, "assets"));
  cpSync(join(projectRoot, "assets/sounds"), join(root, "assets/sounds"), {
    recursive: true,
  });
  tar.x({
    file: join(projectRoot, "node_modules/expo/template.tgz"),
    cwd: root,
    strip: 1,
    sync: true,
    filter: (name: string) => name.startsWith("package/ios/"),
  });
  return root;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    const absolute = resolve(root);
    if (
      !absolute.startsWith(resolve(tmpdir()) + sep) ||
      !basename(absolute).startsWith("zaymax-feedback-native-test-")
    )
      throw new Error("Unsafe feedback native test cleanup path");
    rmSync(absolute, { recursive: true, force: true });
  }
});

describe("actual SDK 54 audio and notification native configuration", () => {
  it("opts out of recording and bundles only the three original rest notification sounds", () => {
    const audio = pluginOptions("expo-audio");
    expect(audio.microphonePermission).toBe(false);
    expect(audio.recordAudioAndroid).toBe(false);
    expect(audio.enableBackgroundRecording).not.toBe(true);
    const notifications = pluginOptions("expo-notifications");
    expect(notifications.sounds).toEqual(sounds);
    expect(notifications.enableBackgroundRemoteNotifications).not.toBe(true);
    expect(config.ios?.infoPlist?.NSMicrophoneUsageDescription).toBeUndefined();
    expect(config.ios?.infoPlist?.UIBackgroundModes ?? []).not.toContain(
      "audio",
    );
  });

  it("executes real plugin mods: no microphone/background audio, three main-app resources exactly once", async () => {
    const root = fixture();
    const infoPath = join(root, "ios/HelloWorld/Info.plist");
    const projectPath = join(root, "ios/HelloWorld.xcodeproj/project.pbxproj");
    const originalPlist = plist.parse(readFileSync(infoPath, "utf8"));
    // The explicit false also removes a usage string inherited from an older
    // native project instead of silently retaining recording permission.
    originalPlist.NSMicrophoneUsageDescription = "Previous template permission";
    writeFileSync(infoPath, plist.build(originalPlist));
    const originalProject = xcode.project(projectPath);
    originalProject.parseSync();
    originalProject.addTarget(
      "ExistingWidget",
      "app_extension",
      "ExistingWidget",
      "com.app.zaymax.feedbacktest.widget",
    );
    writeFileSync(projectPath, originalProject.writeSync());

    const buildConfig = () =>
      withNotifications(
        withAudio(
          {
            name: "HelloWorld",
            slug: "feedback-native-test",
            ios: {
              bundleIdentifier: "com.app.zaymax.feedbacktest",
              infoPlist: structuredClone(config.ios?.infoPlist ?? {}),
            },
          },
          pluginOptions("expo-audio"),
        ),
        pluginOptions("expo-notifications"),
      );
    const options = {
      projectRoot: root,
      platforms: ["ios"],
      assertMissingModProviders: true,
    };
    await compileModsAsync(buildConfig(), options);
    const firstProject = readFileSync(projectPath, "utf8");
    const firstInfo = readFileSync(infoPath, "utf8");

    function assertNativeOutputs() {
      const info = plist.parse(readFileSync(infoPath, "utf8"));
      expect(info.NSMicrophoneUsageDescription).toBeUndefined();
      expect(info.UIBackgroundModes ?? []).not.toContain("audio");
      expect(info.UIBackgroundModes ?? []).not.toContain("remote-notification");
      const project = xcode.project(projectPath);
      project.parseSync();
      const mainTarget = project.getTarget(
        "com.apple.product-type.application",
      );
      const resources = project.pbxResourcesBuildPhaseObj(mainTarget.uuid);
      const buildFiles = project.pbxBuildFileSection();
      const references = project.pbxFileReferenceSection();
      for (const sound of sounds) {
        const name = basename(sound);
        const matchingReferences = Object.entries(references).filter(
          ([id, value]) =>
            !id.endsWith("_comment") &&
            typeof value === "object" &&
            String((value as { path?: string }).path).includes(name),
        );
        expect(matchingReferences, name).toHaveLength(1);
        const referenceId = matchingReferences[0][0];
        const matchingBuildFiles = Object.entries(buildFiles).filter(
          ([id, value]) =>
            !id.endsWith("_comment") &&
            (value as { fileRef?: string }).fileRef === referenceId,
        );
        expect(matchingBuildFiles, name).toHaveLength(1);
        expect(
          resources.files.filter(
            (entry: { value: string }) =>
              entry.value === matchingBuildFiles[0][0],
          ),
          `${name} in main app resources phase`,
        ).toHaveLength(1);
        expect(readFileSync(join(root, "ios/HelloWorld", name))).toEqual(
          readFileSync(join(projectRoot, sound)),
        );
      }
    }

    assertNativeOutputs();
    await compileModsAsync(buildConfig(), options);
    assertNativeOutputs();
    expect(readFileSync(projectPath, "utf8")).toBe(firstProject);
    expect(readFileSync(infoPath, "utf8")).toBe(firstInfo);
  }, 20_000);
});
