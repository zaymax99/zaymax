// One-time technical export of generated art; originals remain untouched.
// Usage: node scripts/prepare-app-icon-assets.cjs <sharp module> <four source PNGs in catalog order>
const path = require("node:path");
const fs = require("node:fs");
const { alternates: catalog } = require("../assets/app-icons/catalog.json");
const [sharpModule, ...sources] = process.argv.slice(2);

async function main() {
  if (!sharpModule || sources.length !== catalog.length) {
    throw new Error("Provide sharp and exactly one generated PNG per icon.");
  }
  const sharp = require(sharpModule);
  const directory = path.resolve(__dirname, "../assets/app-icons");
  for (let index = 0; index < catalog.length; index += 1) {
    const source = path.resolve(sources[index]);
    const destination = path.join(directory, catalog[index].file);
    if (fs.existsSync(destination))
      throw new Error(`Output already exists: ${destination}`);
    const metadata = await sharp(source).metadata();
    if (metadata.width !== metadata.height)
      throw new Error(`Icon must be square: ${source}`);
    await sharp(source)
      .resize(1024, 1024)
      .flatten({ background: "#070707" })
      .removeAlpha()
      .toColourspace("srgb")
      .png()
      .toFile(destination);
    const output = await sharp(destination).metadata();
    console.log(
      catalog[index].id,
      output.width,
      output.height,
      output.channels,
      "channels",
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
