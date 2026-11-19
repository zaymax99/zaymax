import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import catalog from "../assets/app-icons/catalog.json";

const require = createRequire(import.meta.url);
const { compileModsAsync, IOSConfig } = require("expo/config-plugins");
const plugin = require("../plugins/with-alternate-app-icons.js");
const xcode = require("xcode");
const tar = require("tar");
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tempRoots: string[] = [];
const nativeSource = readFileSync(
  join(
    projectRoot,
    "native-packages/zaymax-app-icons/ios/ZaymaxAppIconsModule.swift",
  ),
  "utf8",
);

function fixture(withIos = false) {
  const root = mkdtempSync(join(tmpdir(), "zaymax-alternate-icons-test-"));
  tempRoots.push(root);
  mkdirSync(join(root, "assets"));
  cpSync(
    join(projectRoot, "assets/app-icons"),
    join(root, "assets/app-icons"),
    { recursive: true },
  );
  if (withIos) {
    tar.x({
      file: join(projectRoot, "node_modules/expo/template.tgz"),
      cwd: root,
      strip: 1,
      sync: true,
      filter: (name: string) => name.startsWith("package/ios/"),
    });
  }
  return root;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    const absolute = resolve(root);
    if (
      !absolute.startsWith(resolve(tmpdir()) + sep) ||
      !absolute.includes("zaymax-alternate-icons-test-")
    )
      throw new Error("Unsafe test cleanup path");
    rmSync(absolute, { recursive: true, force: true });
  }
});

describe("alternate icon assets and native prebuild", () => {
  it("uses four allowlisted RGB 1024 icons, without altering the primary icon", () => {
    expect(plugin.readCatalog(projectRoot)).toEqual(catalog.alternates);
    expect(catalog.alternates).toHaveLength(4);
    for (const icon of catalog.alternates) {
      expect(() =>
        plugin.assertIconPng(
          readFileSync(join(projectRoot, "assets/app-icons", icon.file)),
          icon.file,
        ),
      ).not.toThrow();
      expect(nativeSource).toContain(`"${icon.nativeName}"`);
    }
    const appConfig = readFileSync(join(projectRoot, "app.config.ts"), "utf8");
    expect(appConfig).toContain('"./plugins/with-alternate-app-icons"');
    expect(appConfig).toContain('icon: "./assets/images/icon.png"');
  });

  it.each(
    [
      [
        {
          id: "graphite",
          nativeName: "ZaymaxGraphite",
          file: "../outside.png",
        },
      ],
      [{ nativeName: "ZaymaxGraphite", file: "graphite.png" }],
      [catalog.alternates[0], catalog.alternates[0]],
      [{ ...catalog.alternates[0], nativeName: "../AppIcon" }],
    ].map((alternates) => ({ alternates })),
  )("rejects unsafe or duplicated manifest entries", ({ alternates }) => {
    const root = fixture();
    writeFileSync(
      join(root, "assets/app-icons/catalog.json"),
      JSON.stringify({ alternates }),
    );
    expect(() => plugin.readCatalog(root)).toThrow("invalid or duplicate");
  });

  it("rejects wrong dimensions, alpha and truncated PNGs", () => {
    const valid = readFileSync(
      join(projectRoot, "assets/app-icons/graphite.png"),
    );
    const wrongSize = Buffer.from(valid);
    wrongSize.writeUInt32BE(512, 16);
    const alpha = Buffer.from(valid);
    alpha[25] = 6;
    for (const invalid of [wrongSize, alpha, valid.subarray(0, 33)]) {
      expect(() => plugin.assertIconPng(invalid, "broken.png")).toThrow(
        "1024x1024",
      );
    }
  });

  it("validates every image before writing any native icon catalog", () => {
    const root = fixture();
    writeFileSync(
      join(root, "assets/app-icons/wordmark-gold.png"),
      "not a png",
    );
    const destination = join(root, "generated");
    expect(() => plugin.writeIconCatalogs(root, destination)).toThrow(
      "1024x1024",
    );
    expect(existsSync(destination)).toBe(false);
  });

  it("runs both actual Expo mods on a native SDK 54 template and survives a second prebuild", async () => {
    const root = fixture(true);
    const projectPath = join(root, "ios/HelloWorld.xcodeproj/project.pbxproj");
    const imagesRoot = join(root, "ios/HelloWorld/Images.xcassets");
    const primaryPath = join(imagesRoot, "AppIcon.appiconset/Contents.json");
    const primaryBefore = readFileSync(primaryPath, "utf8");
    const infoPath = join(root, "ios/HelloWorld/Info.plist");
    const infoBefore = readFileSync(infoPath, "utf8");
    const template = xcode.project(projectPath);
    template.parseSync();
    template.addTarget(
      "ExistingWidget",
      "app_extension",
      "ExistingWidget",
      "com.app.zaymax.test.widget",
    );
    writeFileSync(projectPath, template.writeSync());
    const original = xcode.project(projectPath);
    original.parseSync();
    const targetId = original.getTarget("com.apple.product-type.application")
      .target.buildConfigurationList;
    const appConfigs = new Set(
      IOSConfig.XcodeUtils.getBuildConfigurationsForListId(
        original,
        targetId,
      ).map(([id]: [string]) => id),
    );
    const untouchedConfigs = Object.entries(
      original.pbxXCBuildConfigurationSection(),
    ).filter(([id]) => !id.endsWith("_comment") && !appConfigs.has(id));
    const options = {
      projectRoot: root,
      platforms: ["ios"],
      assertMissingModProviders: true,
    };
    const config = () => ({
      name: "HelloWorld",
      slug: "alternate-icon-test",
      ios: { bundleIdentifier: "com.app.zaymax.test" },
    });
    await compileModsAsync(plugin(config()), options);
    const firstPass = readFileSync(projectPath, "utf8");
    const generated = xcode.project(projectPath);
    generated.parseSync();
    for (const [
      ,
      build,
    ] of IOSConfig.XcodeUtils.getBuildConfigurationsForListId(
      generated,
      targetId,
    )) {
      expect(
        build.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES,
      ).toEqual(catalog.alternates.map((icon) => icon.nativeName));
      expect(
        build.buildSettings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS,
      ).toBe("YES");
      expect(build.buildSettings.ASSETCATALOG_COMPILER_APPICON_NAME).toBe(
        "AppIcon",
      );
    }
    for (const [id, value] of untouchedConfigs)
      expect(generated.pbxXCBuildConfigurationSection()[id]).toEqual(value);
    for (const icon of catalog.alternates) {
      const target = join(imagesRoot, `${icon.nativeName}.appiconset`);
      expect(
        JSON.parse(readFileSync(join(target, "Contents.json"), "utf8")),
      ).toEqual({
        images: [
          {
            filename: icon.file,
            idiom: "universal",
            platform: "ios",
            size: "1024x1024",
          },
        ],
        info: { version: 1, author: "xcode" },
      });
      expect(readFileSync(join(target, icon.file))).toEqual(
        readFileSync(join(root, "assets/app-icons", icon.file)),
      );
    }
    expect(readFileSync(primaryPath, "utf8")).toBe(primaryBefore);
    // Let Xcode compile CFBundleAlternateIcons; do not overwrite generated dictionaries.
    expect(readFileSync(infoPath, "utf8")).toBe(infoBefore);
    await compileModsAsync(plugin(config()), options);
    expect(readFileSync(projectPath, "utf8")).toBe(firstPass);
  }, 20_000);

  it("is discovered by Expo's real iOS autolinker with the correct pod and Swift class", () => {
    const output = execFileSync(
      process.execPath,
      [
        join(
          projectRoot,
          "node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js",
        ),
        "resolve",
        "--platform",
        "ios",
        "--json",
      ],
      { cwd: projectRoot, encoding: "utf8" },
    );
    const result = JSON.parse(output);
    const module = result.modules.find(
      (item: { packageName: string }) =>
        item.packageName === "zaymax-app-icons",
    );
    expect(module).toBeDefined();
    expect(module.modules).toContain("ZaymaxAppIconsModule");
    expect(module.pods[0].podName).toBe("ZaymaxAppIcons");
    expect(module.pods[0].podspecDir).toContain("zaymax-app-icons");
  }, 20_000);

  it("uses only public UIKit selection, main-thread callbacks and no launch-time mutation", () => {
    expect(nativeSource.match(/\.runOnQueue\(\.main\)/g)).toHaveLength(2);
    expect(nativeSource).toContain("application.supportsAlternateIcons");
    expect(nativeSource).toContain(
      "application.setAlternateIconName(nativeName)",
    );
    expect(nativeSource).toContain("DispatchQueue.main.async");
    expect(nativeSource).toContain(
      "UIApplication.shared.alternateIconName == nativeName",
    );
    expect(nativeSource).toContain("guard !self.changingIcon");
    expect(nativeSource).toContain("application.applicationState == .active");
    expect(nativeSource).not.toMatch(
      /UserDefaults|OnCreate|OnAppEntersForeground|performSelector|_setAlternateIconName/,
    );
  });
});
