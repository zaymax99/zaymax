/* Original ZAYMAX earcons. No recordings, samples, external assets or randomness.
 * Run: node scripts/generate-app-sounds.cjs
 * PCM mono WAV keeps playback portable and the 12 files below 1 MB in total.
 */
const fs = require("node:fs");
const path = require("node:path");
const { Buffer } = require("node:buffer");

const SAMPLE_RATE = 44100;
const THEMES = ["silk", "bloom", "glass"];
const EVENTS = {
  setComplete: {
    file: "set-complete",
    duration: 0.22,
    peak: 0.52,
    notes: [[0.006, 0, 0.184, 1]],
  },
  improvement: {
    file: "improvement",
    duration: 0.46,
    peak: 0.58,
    notes: [
      [0.006, 0, 0.18, 0.78],
      [0.178, 4, 0.235, 1],
    ],
  },
  restComplete: {
    file: "rest-complete",
    duration: 0.64,
    peak: 0.66,
    // Two unhurried pulses at the same pitch; the silence between them makes
    // this a gentle reminder without needing a sharp transient or high note.
    notes: [
      [0.006, 0, 0.21, 0.92],
      [0.29, 0, 0.235, 1],
    ],
  },
  workoutComplete: {
    file: "workout-complete",
    duration: 0.96,
    peak: 0.72,
    notes: [
      [0.006, 0, 0.25, 0.74],
      [0.24, 4, 0.27, 0.8],
      [0.476, 7, 0.365, 1],
    ],
  },
};
const VOICES = {
  // Rounded, muted wood. The quiet octave adds body on small speakers.
  silk: {
    root: 415.3047,
    attack: 0.028,
    release: 0.09,
    decay: 2.2,
    partials: [
      [1, 1],
      [2, 0.075],
      [3, 0.008],
    ],
  },
  // A softer, slightly higher, almost pure tone with a slower bloom.
  bloom: {
    root: 493.8833,
    attack: 0.034,
    release: 0.1,
    decay: 1.8,
    partials: [
      [1, 1],
      [2, 0.025],
    ],
  },
  // Light frosted glass, kept harmonic and restrained rather than metallic.
  glass: {
    root: 587.33,
    attack: 0.023,
    release: 0.085,
    decay: 2.6,
    partials: [
      [1, 1],
      [2, 0.045],
      [3, 0.012],
    ],
  },
};

function synthesize(theme, event) {
  const voice = VOICES[theme];
  const score = EVENTS[event];
  if (!voice || !score) throw new Error("Unknown ZAYMAX sound");
  const samples = new Float64Array(Math.round(score.duration * SAMPLE_RATE));
  for (const [start, semitones, duration, gain] of score.notes) {
    const frequency = voice.root * Math.pow(2, semitones / 12);
    const startSample = Math.round(start * SAMPLE_RATE);
    const noteSamples = Math.round(duration * SAMPLE_RATE);
    for (
      let index = 0;
      index < noteSamples && startSample + index < samples.length;
      index++
    ) {
      const time = index / SAMPLE_RATE;
      const attack =
        Math.sin((Math.min(1, time / voice.attack) * Math.PI) / 2) ** 2;
      const release =
        Math.sin(
          (Math.min(
            1,
            (noteSamples - 1 - index) / (voice.release * SAMPLE_RATE),
          ) *
            Math.PI) /
            2,
        ) ** 2;
      const envelope =
        attack * release * Math.exp((-voice.decay * time) / duration);
      let tone = 0;
      for (const [ratio, amplitude] of voice.partials) {
        tone += amplitude * Math.sin(2 * Math.PI * frequency * ratio * time);
      }
      samples[startSample + index] += tone * envelope * gain;
    }
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  // Keep a small clip-safe headroom and the event hierarchy at the source,
  // including OS reminder playback. Foreground playback applies APP_SOUND_VOLUME.
  const scale = peak > 0 ? score.peak / peak : 1;
  const dataLength = samples.length * 2;
  const wav = Buffer.alloc(44 + dataLength);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataLength, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // Uncompressed PCM.
  wav.writeUInt16LE(1, 22); // Mono.
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataLength, 40);
  for (let index = 0; index < samples.length; index++) {
    wav.writeInt16LE(
      Math.round(samples[index] * scale * 32767),
      44 + index * 2,
    );
  }
  return wav;
}

if (require.main === module) {
  const directory = path.resolve(
    path.dirname(module.filename),
    "../assets/sounds",
  );
  fs.mkdirSync(directory, { recursive: true });
  let total = 0;
  for (const theme of THEMES) {
    for (const [event, score] of Object.entries(EVENTS)) {
      const wav = synthesize(theme, event);
      fs.writeFileSync(path.join(directory, `${theme}-${score.file}.wav`), wav);
      total += wav.length;
    }
  }
  process.stdout.write(
    `Generated 12 original ZAYMAX sounds (${total} bytes).\n`,
  );
}

module.exports = { SAMPLE_RATE, THEMES, EVENTS, synthesize };
