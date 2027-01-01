import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const fields = readFileSync(
  path.join(root, "components", "cardio-fields.tsx"),
  "utf8",
);

describe("cardio speed input", () => {
  it("exposes a typeable km/h field beside the existing cardio controls", () => {
    expect(fields).toContain('id={`${id}:speed`}');
    expect(fields).toContain('keyboardType="decimal-pad"');
    expect(fields).toContain("speedKmh");
    expect(fields).toContain("CARDIO_LIMITS.speedKmh");
    expect(fields).toContain('id={`${id}:duration`}');
    expect(fields).toContain('id={`${id}:distance`}');
    expect(fields).toContain('id={`${id}:incline`}');
  });
});
