const fs = require("node:fs");
const path = require("node:path");
const { Buffer } = require("node:buffer");
const {
  IOSConfig,
  withDangerousMod,
  withXcodeProject,
} = require("expo/config-plugins");

const MANIFEST_PATH = "assets/app-icons/catalog.json";

function readCatalog(projectRoot) {
  const catalog = JSON.parse(
    fs.readFileSync(path.join(projectRoot, MANIFEST_PATH), "utf8"),
  );
  if (
    !catalog ||
    !Array.isArray(catalog.alternates) ||
    catalog.alternates.length === 0
  ) {
    throw new Error(
      "Zaymax alternate app icons: an alternate icon catalog is required.",
    );
  }
  const names = new Set();
  const ids = new Set();
  for (const icon of catalog.alternates) {
    if (
      !icon ||
      typeof icon.id !== "string" ||
      typeof icon.nativeName !== "string" ||
      typeof icon.file !== "string" ||
      !/^[a-z][a-z0-9-]*$/.test(icon.id) ||
      !/^Zaymax[A-Za-z0-9]+$/.test(icon.nativeName) ||
      !/^[a-z][a-z0-9-]*\.png$/.test(icon.file) ||
      names.has(icon.nativeName) ||
      ids.has(icon.id)
    ) {
      throw new Error(
        "Zaymax alternate app icons: invalid or duplicate catalog entry.",
      );
    }
    names.add(icon.nativeName);
    ids.add(icon.id);
  }
  return catalog.alternates;
}

function assertIconPng(buffer, filename) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const invalid = () =>
    new Error(
      `Zaymax alternate app icon ${filename} must be a 1024x1024, 8-bit RGB PNG without alpha.`,
    );
  if (
    buffer.length < 33 ||
    !buffer.subarray(0, 8).equals(signature) ||
    buffer.readUInt32BE(8) !== 13 ||
    buffer.toString("ascii", 12, 16) !== "IHDR" ||
    buffer.readUInt32BE(16) !== 1024 ||
    buffer.readUInt32BE(20) !== 1024 ||
    buffer[24] !== 8 ||
    buffer[25] !== 2
  ) {
    throw invalid();
  }
  let offset = 8;
  let imageData = false;
  let ended = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const end = offset + 12 + length;
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    // RGB PNGs can also carry transparency through a tRNS chunk.
    if (end > buffer.length || type === "tRNS") throw invalid();
    if (type === "IDAT") imageData = true;
    if (type === "IEND") {
      ended = length === 0 && end === buffer.length;
      break;
    }
    offset = end;
  }
  if (!imageData || !ended) throw invalid();
}

function writeIconCatalogs(
  projectRoot,
  assetCatalogRoot,
  alternates = readCatalog(projectRoot),
) {
  // Validate the complete input set before writing any generated native assets.
  const inputs = alternates.map((icon) => {
    const data = fs.readFileSync(
      path.join(projectRoot, "assets/app-icons", icon.file),
    );
    assertIconPng(data, icon.file);
    return { icon, data };
  });
  for (const { icon, data } of inputs) {
    const destination = path.join(
      assetCatalogRoot,
      `${icon.nativeName}.appiconset`,
    );
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(path.join(destination, icon.file), data);
    // Xcode's single-size iOS app icon entry includes the App Store 1024 asset,
    // and generates required device sizes (the same format Expo SDK 54 uses).
    fs.writeFileSync(
      path.join(destination, "Contents.json"),
      JSON.stringify(
        {
          images: [
            {
              filename: icon.file,
              idiom: "universal",
              platform: "ios",
              size: "1024x1024",
            },
          ],
          info: { version: 1, author: "xcode" },
        },
        null,
        2,
      ) + "\n",
    );
  }
}

function configureAlternateIcons(project, alternates) {
  const application = project.getTarget("com.apple.product-type.application");
  if (!application)
    throw new Error(
      "Zaymax alternate app icons: main iOS app target was not found.",
    );
  const configurations = IOSConfig.XcodeUtils.getBuildConfigurationsForListId(
    project,
    application.target.buildConfigurationList,
  );
  for (const [, configuration] of configurations) {
    const settings = configuration.buildSettings;
    // Do not alter the primary AppIcon or the widget extension's settings.
    settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = alternates.map(
      (icon) => icon.nativeName,
    );
    settings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = "YES";
  }
  return project;
}

function withAlternateAppIcons(config) {
  config = withDangerousMod(config, [
    "ios",
    async (mod) => {
      const { projectRoot } = mod.modRequest;
      const sourceRoot = IOSConfig.Paths.getSourceRoot(projectRoot);
      writeIconCatalogs(projectRoot, path.join(sourceRoot, "Images.xcassets"));
      return mod;
    },
  ]);
  return withXcodeProject(config, (mod) => {
    configureAlternateIcons(
      mod.modResults,
      readCatalog(mod.modRequest.projectRoot),
    );
    return mod;
  });
}

module.exports = withAlternateAppIcons;
module.exports.readCatalog = readCatalog;
module.exports.assertIconPng = assertIconPng;
module.exports.writeIconCatalogs = writeIconCatalogs;
module.exports.configureAlternateIcons = configureAlternateIcons;
