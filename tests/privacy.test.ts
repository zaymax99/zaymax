import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const privacySource = readFileSync(
  path.join(process.cwd(), "app/privacy.tsx"),
  "utf8",
);

describe("local workout and profile privacy", () => {
  it("keeps release metadata current and lets scaled list bullets size naturally", () => {
    expect(privacySource).toContain('Constants.expoConfig?.version ?? "1.0.4"');
    expect(privacySource).toContain('POLICY_VERSION = "28.09.2026"');
    expect(privacySource).not.toContain("width: 17");
    expect(privacySource).toContain("flexShrink: 0");
    expect(privacySource).toContain("marginRight: 8");
  });

  it("does not advertise the retired integration or imported measurements", () => {
    expect(privacySource).not.toMatch(
      /Apple Health|HealthKit|Health-Trends|Health trends|VO₂max|HRV|Schlafphasen|sleep stages/i,
    );
  });

  it("keeps manual profile, workout, widget and backup disclosures", () => {
    for (const phrase of [
      "manuell eingegebenen Profildaten",
      "manually entered profile data",
      "ręcznie wprowadzone dane profilu",
      "Gewicht, Größe und Geburtstag",
      "weight, height and birthday",
      "masa ciała, wzrost i data urodzenia",
      "Trainingshistorie",
      "iOS-App-Gruppe",
      "JSON-Datei",
      "Alle lokalen Daten löschen",
    ]) {
      expect(privacySource).toContain(phrase);
    }
  });

  it("explains the retained BMI and workout insights in all three languages", () => {
    const source = ts.createSourceFile(
      "privacy.tsx",
      privacySource,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const calls: ts.CallExpression[] = [];
    function visit(node: ts.Node) {
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(source) === "t" &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0]) &&
        node.arguments[0].text.startsWith("BMI, Farbbereiche")
      ) {
        calls.push(node);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    expect(calls).toHaveLength(1);
    const translations = calls[0].arguments.map((argument) => {
      expect(ts.isStringLiteral(argument)).toBe(true);
      return (argument as ts.StringLiteral).text;
    });
    expect(translations).toHaveLength(3);
    expect(translations[0]).toContain("deinen manuellen Eingaben");
    expect(translations[1]).toContain("your manual entries");
    expect(translations[2]).toContain("ręcznie wprowadzonych danych");
  });

  it("updates website help, optional notifications and user-controlled exports", () => {
    for (const phrase of [
      "Kontakt und Hilfe auf zaymax.net",
      "visit zaymax.net for contact information and help",
      "kontakt i pomoc znajdziesz na zaymax.net",
      "unverschlüsselte JSON-Datei",
      "unencrypted JSON file",
      "niezaszyfrowany plik JSON",
      "Bereits exportierte Backups und geteilte Bilder",
      "Previously exported backups and shared images",
      "wcześniej wyeksportowanych kopii ani udostępnionych obrazów",
      "plant Zaymax die Erinnerung lokal",
      "Zaymax schedules the reminder locally",
      "Zaymax zaplanuje przypomnienie lokalnie",
    ]) {
      expect(privacySource).toContain(phrase);
    }
    expect(privacySource).not.toContain("Zaymax-Produktseite im App Store");
    expect(privacySource).not.toContain("Zaymax product page in the App Store");
  });

  it("distinguishes internal backup cleanup from copies deliberately saved elsewhere", () => {
    for (const phrase of [
      "intern erstellten Backup-Dateien",
      "internally generated backup files",
      "utworzone wewnętrznie pliki kopii zapasowych",
      "zeigt Zaymax eine Fehlermeldung",
      "Zaymax displays an error",
      "Zaymax wyświetli błąd",
      "ausgewählte Originaldatei bleibt erhalten",
      "your selected original file is kept",
      "oryginał pozostaje",
      "separat am jeweiligen Speicherort",
      "separately from their storage locations",
      "oddzielnie z miejsc",
    ])
      expect(privacySource).toContain(phrase);
  });
});
