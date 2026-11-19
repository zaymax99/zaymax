import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function screenFiles(directory: string): string[] {
  return readdirSync(path.join(process.cwd(), directory), {
    withFileTypes: true,
  }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`;
    return entry.isDirectory()
      ? screenFiles(file)
      : file.endsWith(".tsx")
        ? [file]
        : [];
  });
}

function inspectCurves(filename: string, radiusPattern: RegExp) {
  const source = ts.createSourceFile(
    filename,
    readFileSync(path.join(process.cwd(), filename), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const mismatches: string[] = [];
  const namedStyles = new Map<string, ts.ObjectLiteralExpression>();
  function collectStyles(node: ts.Node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      node.initializer.expression.getText(source) === "StyleSheet.create"
    ) {
      const styles = node.initializer.arguments[0];
      if (styles && ts.isObjectLiteralExpression(styles)) {
        for (const style of styles.properties.filter(ts.isPropertyAssignment)) {
          if (ts.isObjectLiteralExpression(style.initializer)) {
            namedStyles.set(
              `${node.name.text}.${style.name.getText(source)}`,
              style.initializer,
            );
          }
        }
      }
    }
    ts.forEachChild(node, collectStyles);
  }
  collectStyles(source);

  function curveOf(
    object: ts.ObjectLiteralExpression,
  ): ts.Expression | undefined {
    const ownCurve = object.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) &&
        property.name.getText(source) === "borderCurve",
    )?.initializer;
    if (ownCurve) return ownCurve;
    let inherited: ts.Expression | undefined;
    if (ts.isArrayLiteralExpression(object.parent)) {
      for (const entry of object.parent.elements) {
        if (entry === object) break;
        const priorStyle = ts.isObjectLiteralExpression(entry)
          ? entry
          : namedStyles.get(entry.getText(source));
        if (priorStyle) inherited = curveOf(priorStyle) ?? inherited;
      }
    }
    return inherited;
  }

  let count = 0;
  function visit(node: ts.Node) {
    if (ts.isObjectLiteralExpression(node)) {
      const properties = node.properties.filter(ts.isPropertyAssignment);
      const radius = properties.find(
        (property) =>
          property.name.getText(source) === "borderRadius" &&
          radiusPattern.test(property.initializer.getText(source)),
      );
      if (radius) {
        count += 1;
        const curve = curveOf(node);
        if (
          !curve ||
          !ts.isStringLiteral(curve) ||
          curve.text !== "continuous"
        ) {
          const { line } = source.getLineAndCharacterOfPosition(
            radius.getStart(source),
          );
          mismatches.push(`${filename}:${line + 1}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return { mismatches, count };
}

describe("continuous glass corner geometry", () => {
  it("matches screen cards and inputs to the continuous glass clipping curve", () => {
    const files = [
      ...screenFiles("app").filter((file) => file !== "app/(tabs)/_layout.tsx"),
      ...screenFiles("components").filter((file) =>
        /\/profile-[^/]+\.tsx$/.test(file),
      ),
      "components/app-experience-overlay.tsx",
      "components/training-story.tsx",
    ];
    const results = files.map((file) =>
      inspectCurves(file, /^ZAYMAX_DESIGN\.radius\.\w+$/),
    );
    expect(
      results.reduce((sum, result) => sum + result.count, 0),
    ).toBeGreaterThan(0);
    expect(results.flatMap((result) => result.mismatches)).toEqual([]);
  });

  it("uses the same curve for the shared material and native/fallback glass shells", () => {
    for (const file of [
      "components/glass-material.tsx",
      "components/liquid-glass-surface.tsx",
    ]) {
      const result = inspectCurves(file, /^radius$/);
      expect(result.count, file).toBeGreaterThan(0);
      expect(result.mismatches, file).toEqual([]);
    }
  });
});
