import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, URL } from "node:url";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { SAMPLE_RATE, THEMES, EVENTS, synthesize } =
  require("../scripts/generate-app-sounds.cjs") as {
    SAMPLE_RATE: number;
    THEMES: string[];
    EVENTS: Record<string, { file: string; duration: number }>;
    synthesize: (theme: string, event: string) => Buffer;
  };

function samplesFrom(bytes: Buffer): number[] {
  return Array.from(
    { length: (bytes.length - 44) / 2 },
    (_, index) => bytes.readInt16LE(44 + index * 2) / 32767,
  );
}

function rms(samples: number[]): number {
  return Math.sqrt(
    samples.reduce((sum, value) => sum + value * value, 0) / samples.length,
  );
}

// Measure the rendered PCM, independently of the synthesizer's voice settings.
function spectrum(samples: number[]) {
  const length = 2 ** Math.ceil(Math.log2(samples.length));
  const real = new Float64Array(length);
  const imaginary = new Float64Array(length);
  real.set(samples);
  for (let index = 1, reversed = 0; index < length; index++) {
    let bit = length >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
    }
  }
  for (let width = 2; width <= length; width *= 2) {
    for (let start = 0; start < length; start += width) {
      for (let offset = 0; offset < width / 2; offset++) {
        const phase = (-2 * Math.PI * offset) / width;
        const even = start + offset;
        const odd = even + width / 2;
        const re =
          real[odd] * Math.cos(phase) - imaginary[odd] * Math.sin(phase);
        const im =
          real[odd] * Math.sin(phase) + imaginary[odd] * Math.cos(phase);
        real[odd] = real[even] - re;
        imaginary[odd] = imaginary[even] - im;
        real[even] += re;
        imaginary[even] += im;
      }
    }
  }
  let totalEnergy = 0;
  let highEnergy = 0;
  let dominantEnergy = 0;
  let dominantHz = 0;
  for (let index = 1; index < length / 2; index++) {
    const energy = real[index] ** 2 + imaginary[index] ** 2;
    const frequency = (index * SAMPLE_RATE) / length;
    totalEnergy += energy;
    if (frequency >= 2000) highEnergy += energy;
    if (energy > dominantEnergy) {
      dominantEnergy = energy;
      dominantHz = frequency;
    }
  }
  return { highEnergyFraction: highEnergy / totalEnergy, dominantHz };
}

describe("original offline ZAYMAX earcons", () => {
  it.each(THEMES)(
    "ships deterministic, short, non-clipping %s WAVs",
    (theme) => {
      for (const [event, score] of Object.entries(EVENTS)) {
        const bytes = readFileSync(
          fileURLToPath(
            new URL(
              `../assets/sounds/${theme}-${score.file}.wav`,
              import.meta.url,
            ),
          ),
        );
        expect(bytes.equals(synthesize(theme, event))).toBe(true);
        expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
        expect(bytes.toString("ascii", 8, 16)).toBe("WAVEfmt ");
        expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
        expect(bytes.readUInt16LE(20)).toBe(1);
        expect(bytes.readUInt16LE(22)).toBe(1);
        expect(bytes.readUInt32LE(24)).toBe(SAMPLE_RATE);
        expect(bytes.readUInt16LE(34)).toBe(16);
        const dataLength = bytes.readUInt32LE(40);
        expect(dataLength).toBe(bytes.length - 44);
        expect(dataLength / (SAMPLE_RATE * 2)).toBeCloseTo(score.duration, 4);
        expect(score.duration).toBeLessThanOrEqual(1.2);
        let peak = 0;
        let largestStep = 0;
        let largestCurvature = 0;
        const samples = samplesFrom(bytes);
        for (let index = 0; index < samples.length; index++) {
          const value = samples[index];
          peak = Math.max(peak, Math.abs(value));
          if (index > 0) {
            largestStep = Math.max(
              largestStep,
              Math.abs(value - samples[index - 1]),
            );
          }
          if (index > 1) {
            largestCurvature = Math.max(
              largestCurvature,
              Math.abs(value - 2 * samples[index - 1] + samples[index - 2]),
            );
          }
        }
        // Louder source peaks, still below clipping, before the app playback gain.
        expect(peak).toBeGreaterThan(0.48);
        expect(peak).toBeLessThan(0.78);
        expect(rms(samples)).toBeGreaterThan(0.12);
        expect(rms(samples)).toBeLessThan(0.28);
        expect(largestStep).toBeLessThan(0.12);
        expect(largestCurvature).toBeLessThan(0.016);
        expect(
          Math.abs(
            samples.reduce((sum, value) => sum + value, 0) / samples.length,
          ),
        ).toBeLessThan(0.00001);
        expect(
          samples
            .slice(0, Math.floor(0.004 * SAMPLE_RATE))
            .every((v) => v === 0),
        ).toBe(true);
        expect(
          samples.slice(-Math.floor(0.02 * SAMPLE_RATE)).every((v) => v === 0),
        ).toBe(true);
        // Sharp attacks/metallic overtones show up as energy above this band.
        expect(spectrum(samples).highEnergyFraction).toBeLessThan(0.001);
      }
    },
  );

  it.each(THEMES)("keeps a gentle event volume hierarchy in %s", (theme) => {
    const levels = [
      "setComplete",
      "improvement",
      "restComplete",
      "workoutComplete",
    ].map((event) => {
      const samples = samplesFrom(synthesize(theme, event));
      return { rms: rms(samples), peak: Math.max(...samples.map(Math.abs)) };
    });
    for (let index = 1; index < levels.length; index++) {
      expect(levels[index].peak).toBeGreaterThan(levels[index - 1].peak);
      expect(levels[index].rms).toBeGreaterThan(levels[index - 1].rms);
      expect(levels[index].rms / levels[index - 1].rms).toBeLessThan(1.25);
    }
  });

  it.each(THEMES)(
    "renders exactly two separated, similarly soft rest pulses in %s",
    (theme) => {
      const samples = samplesFrom(synthesize(theme, "restComplete"));
      const windowSize = Math.round(0.01 * SAMPLE_RATE);
      const windows = Array.from(
        { length: samples.length / windowSize },
        (_, index) =>
          rms(samples.slice(index * windowSize, (index + 1) * windowSize)),
      );
      const threshold = Math.max(...windows) * 0.06;
      const pulses: { start: number; end: number }[] = [];
      windows.forEach((level, index) => {
        if (level <= threshold) return;
        if (!index || windows[index - 1] <= threshold) {
          pulses.push({ start: index, end: index });
        } else {
          pulses[pulses.length - 1].end = index;
        }
      });
      expect(pulses).toHaveLength(2);
      const quietGap = (pulses[1].start - pulses[0].end - 1) * 0.01;
      expect(quietGap).toBeGreaterThanOrEqual(0.05);
      expect(quietGap).toBeLessThanOrEqual(0.15);
      const firstLevel = rms(samples.slice(0, Math.round(0.23 * SAMPLE_RATE)));
      const secondLevel = rms(
        samples.slice(
          Math.round(0.28 * SAMPLE_RATE),
          Math.round(0.54 * SAMPLE_RATE),
        ),
      );
      expect(firstLevel / secondLevel).toBeGreaterThan(0.8);
      expect(firstLevel / secondLevel).toBeLessThan(1.1);
    },
  );

  it("keeps exactly three clearly separated, warm theme registers", () => {
    expect(THEMES).toEqual(["silk", "bloom", "glass"]);
    const frequencies = THEMES.map(
      (theme) =>
        spectrum(samplesFrom(synthesize(theme, "restComplete"))).dominantHz,
    );
    for (const frequency of frequencies) {
      expect(frequency).toBeGreaterThan(390);
      expect(frequency).toBeLessThan(620);
    }
    expect(frequencies[1] - frequencies[0]).toBeGreaterThan(65);
    expect(frequencies[2] - frequencies[1]).toBeGreaterThan(65);
  });

  it("has 12 distinct original assets under one MB and rejects undefined themes/events", () => {
    const hashes = new Set<string>();
    let total = 0;
    for (const theme of THEMES) {
      for (const event of Object.keys(EVENTS)) {
        const sound = synthesize(theme, event);
        total += sound.length;
        hashes.add(createHash("sha256").update(sound).digest("hex"));
      }
    }
    expect(hashes.size).toBe(12);
    expect(total).toBeLessThan(1_000_000);
    expect(() => synthesize("missing", "restComplete")).toThrow();
    expect(() => synthesize("silk", "missing")).toThrow();
  });
});
