import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import config from "../app.config";
import packageMetadata from "../package.json";

const projectRoot = process.cwd();
const verificationScript = readFileSync(
  path.join(projectRoot, "scripts", "verify-native-resources.mjs"),
  "utf8",
);
const scriptAst = ts.createSourceFile(
  "verify-native-resources.mjs",
  verificationScript,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);

function copiedInputs() {
  const copyLoop = scriptAst.statements.find(
    (statement) =>
      ts.isForOfStatement(statement) &&
      ts.isVariableDeclarationList(statement.initializer) &&
      statement.initializer.declarations.some(
        (declaration) => declaration.name.getText(scriptAst) === "item",
      ),
  );
  if (
    !copyLoop ||
    !ts.isForOfStatement(copyLoop) ||
    !ts.isArrayLiteralExpression(copyLoop.expression)
  ) {
    throw new Error("Native verification copy manifest is missing");
  }
  return copyLoop.expression.elements.map((element) => {
    if (!ts.isStringLiteral(element)) {
      throw new Error("Native verification inputs must be explicit paths");
    }
    return element.text;
  });
}

describe("isolated TestFlight native resource verification", () => {
  it("resolves iOS configuration without HealthKit purpose strings or entitlements", () => {
    const output = execFileSync(
      process.execPath,
      [
        path.join(projectRoot, "node_modules/expo/bin/cli"),
        "config",
        "--type",
        "introspect",
        "--json",
      ],
      { cwd: projectRoot, encoding: "utf8", timeout: 30_000 },
    );
    const resolved = JSON.parse(output);
    const iosMods = resolved._internal.modResults.ios;
    expect(iosMods.infoPlist.CFBundleDisplayName).toBe("Zaymax");
    expect(
      iosMods.entitlements["com.apple.security.application-groups"],
    ).toContain("group.com.app.zaymax");
    expect(JSON.stringify(resolved)).not.toMatch(/healthkit|NSHealth/i);
  }, 30_000);

  it("does not autolink HealthKit or its unused Nitro dependency into iOS", () => {
    const output = execFileSync(
      process.execPath,
      [
        path.join(
          projectRoot,
          "node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js",
        ),
        "react-native-config",
        "--platform",
        "ios",
        "--json",
      ],
      { cwd: projectRoot, encoding: "utf8", timeout: 30_000 },
    );
    const linked = JSON.parse(output);
    expect(
      linked.dependencies["@react-native-async-storage/async-storage"],
    ).toBeDefined();
    expect(JSON.stringify(linked.dependencies)).not.toMatch(/healthkit|nitro/i);
    expect(JSON.stringify(packageMetadata.dependencies)).not.toMatch(
      /healthkit|nitro/i,
    );
    const lockfile = readFileSync(
      path.join(projectRoot, "pnpm-lock.yaml"),
      "utf8",
    );
    expect(
      lockfile.match(/react-native-healthkit|react-native-nitro-modules/g),
    ).toBeNull();
  }, 30_000);

  it("copies every local config plugin before Expo evaluates the temporary project", () => {
    const inputs = copiedInputs();
    const localPlugins = (config.plugins ?? [])
      .map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin))
      .filter(
        (plugin): plugin is string =>
          typeof plugin === "string" && plugin.startsWith("./"),
      );

    expect(localPlugins.length).toBeGreaterThan(0);
    for (const plugin of localPlugins) {
      const pluginRoot = plugin.slice(2).split(/[\\/]/)[0];
      expect(inputs, `Missing isolated input for ${plugin}`).toContain(
        pluginRoot,
      );
    }
  });

  it("includes existing assets, widget sources, and locally autolinked packages", () => {
    const inputs = copiedInputs();
    const nativeModulesDirectory =
      packageMetadata.expo.autolinking.nativeModulesDir.replace(/^\.\//, "");
    expect(inputs).toEqual(
      expect.arrayContaining([
        "app.config.ts",
        "package.json",
        "assets",
        "targets",
        nativeModulesDirectory,
      ]),
    );
    for (const input of inputs) {
      expect(existsSync(path.join(projectRoot, input)), input).toBe(true);
    }
  });

  it("does not install dependencies or misrepresent Windows checks as native packaging", () => {
    expect(verificationScript).toContain('"--no-install"');
    expect(verificationScript).toContain('"--skip-dependency-update"');
    expect(verificationScript).toContain('process.platform === "win32"');
    expect(verificationScript).toContain("process.exit(2)");
    expect(verificationScript).toContain(
      "no native build or packaging was verified on Windows",
    );
    expect(verificationScript).toContain("Not checked: CocoaPods/Xcode");
  });

  it("also checks generated native files for retired HealthKit capabilities", () => {
    expect(verificationScript).toContain(
      "Generated app must not request Health access",
    );
    expect(verificationScript).toContain(
      "Generated entitlements must not enable HealthKit",
    );
    expect(verificationScript).toContain(
      "Generated Xcode project must not enable HealthKit",
    );
  });
});
