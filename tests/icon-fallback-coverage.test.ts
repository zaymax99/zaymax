import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = process.cwd();
function sourceFile(file: string) {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
}
function visit(node: ts.Node, action: (node: ts.Node) => void) {
  action(node);
  ts.forEachChild(node, (child) => visit(child, action));
}
function screenFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory()
      ? screenFiles(file)
      : entry.name.endsWith(".tsx")
        ? [file]
        : [];
  });
}

function iconValues(node: ts.Node): string[] {
  if (ts.isStringLiteral(node)) return [node.text];
  if (ts.isJsxExpression(node))
    return node.expression ? iconValues(node.expression) : [];
  if (ts.isParenthesizedExpression(node)) return iconValues(node.expression);
  if (ts.isConditionalExpression(node))
    return [...iconValues(node.whenTrue), ...iconValues(node.whenFalse)];
  return [];
}

describe("cross-platform icon coverage", () => {
  it("maps every literal and conditional SF Symbol used by app screens and components", () => {
    const mappingSource = sourceFile(
      path.join(root, "components/ui/icon-symbol.tsx"),
    );
    const mapped = new Set<string>();
    visit(mappingSource, (node) => {
      if (
        ts.isVariableDeclaration(node) &&
        node.name.getText(mappingSource) === "MAPPING" &&
        node.initializer
      ) {
        visit(node.initializer, (property) => {
          if (
            ts.isPropertyAssignment(property) &&
            (ts.isStringLiteral(property.name) ||
              ts.isIdentifier(property.name))
          )
            mapped.add(property.name.text);
        });
      }
    });
    const missing: string[] = [];
    let count = 0;
    for (const file of [
      ...screenFiles(path.join(root, "app")),
      ...screenFiles(path.join(root, "components")),
    ]) {
      const source = sourceFile(file);
      visit(source, (node) => {
        if (
          !(ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) ||
          node.tagName.getText(source) !== "IconSymbol"
        )
          return;
        const name = node.attributes.properties.find(
          (prop) =>
            ts.isJsxAttribute(prop) && prop.name.getText(source) === "name",
        );
        if (!name || !ts.isJsxAttribute(name) || !name.initializer) return;
        for (const value of iconValues(name.initializer)) {
          count += 1;
          if (!mapped.has(value))
            missing.push(`${path.relative(root, file)}: ${value}`);
        }
      });
    }
    // The Fokus redesign uses fewer icons; still guard a broad sample.
    expect(count).toBeGreaterThan(40);
    expect(missing).toEqual([]);
  });
});
