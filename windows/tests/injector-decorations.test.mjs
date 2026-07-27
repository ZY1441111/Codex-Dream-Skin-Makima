import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const injectorPath = path.resolve(here, "../scripts/injector.mjs");
const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-decorations-"));

function pngHeader(width = 64, height = 64, suffix = Buffer.alloc(0)) {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return Buffer.concat([bytes, suffix]);
}

async function createTheme(label, theme, files = {}) {
  const directory = path.join(temporaryRoot, label);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, "art.png"), pngHeader(1920, 1080));
  for (const [name, bytes] of Object.entries(files)) {
    const target = path.join(directory, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
  }
  await fs.writeFile(path.join(directory, "theme.json"), `${JSON.stringify({
    id: label,
    name: label,
    image: "art.png",
    ...theme,
  })}\n`);
  return directory;
}

function checkPayload(directory) {
  return spawnSync(process.execPath, [
    injectorPath,
    "--check-payload",
    "--theme-dir",
    directory,
  ], {
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  });
}

function parsed(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout.trim());
}

function assertRejected(result, pattern, message) {
  assert.notEqual(result.status, 0, message);
  assert.match(`${result.stdout}\n${result.stderr}`, pattern, message);
}

try {
  const legacyDirectory = await createTheme("legacy", {});
  const legacy = parsed(checkPayload(legacyDirectory));
  assert.equal(legacy.decorationCount, 0);
  assert.deepEqual(legacy.decorationSlots, []);
  assert.deepEqual(legacy.decorations, {});

  const validDirectory = await createTheme("valid", {
    decorations: {
      hero: {
        image: "hero.png",
        side: "left",
        showOn: "all",
        opacity: "0.94",
        scale: "1.1",
      },
      corner: {
        image: "corner.png",
        side: "right",
        showOn: "task",
        opacity: 0.3,
        scale: 0.9,
      },
      sidebar: {
        image: "sidebar.png",
        showOn: "home",
        opacity: 0.22,
        scale: 1,
      },
    },
  }, {
    "hero.png": pngHeader(1536, 2304, Buffer.from([1])),
    "corner.png": pngHeader(3000, 1000),
    "sidebar.png": pngHeader(768, 768),
  });
  const validFirst = parsed(checkPayload(validDirectory));
  assert.equal(validFirst.decorationCount, 3);
  assert.deepEqual(validFirst.decorationSlots, ["hero", "corner", "sidebar"]);
  assert.deepEqual(validFirst.decorations.hero, {
    image: "hero.png",
    side: "left",
    showOn: "all",
    opacity: 0.94,
    scale: 1.1,
  });
  assert.equal(validFirst.decorations.corner.showOn, "task");
  assert.equal(validFirst.decorations.sidebar.side, null);
  assert.equal(validFirst.decorations.sidebar.showOn, "home");

  await fs.writeFile(
    path.join(validDirectory, "hero.png"),
    pngHeader(1536, 2304, Buffer.from([2])),
  );
  const future = new Date(Date.now() + 5000);
  await fs.utimes(path.join(validDirectory, "hero.png"), future, future);
  const validSecond = parsed(checkPayload(validDirectory));
  assert.notEqual(
    validSecond.fingerprint,
    validFirst.fingerprint,
    "Changing only a decoration must change the payload fingerprint.",
  );
  assert.notEqual(
    validSecond.sourceStamp,
    validFirst.sourceStamp,
    "Changing only a decoration must change the watched source stamp.",
  );

  const unknownSlotDirectory = await createTheme("unknown-slot", {
    decorations: { badge: { image: "badge.png" } },
  }, { "badge.png": pngHeader() });
  assertRejected(
    checkPayload(unknownSlotDirectory),
    /unsupported slot: badge/,
    "A fourth or unknown decoration slot must be rejected.",
  );

  const unknownFieldDirectory = await createTheme("unknown-field", {
    decorations: { hero: { image: "hero.png", offsetX: 12 } },
  }, { "hero.png": pngHeader() });
  assertRejected(
    checkPayload(unknownFieldDirectory),
    /unsupported field: offsetX/,
    "Arbitrary layout fields must not reach CSS.",
  );

  const sidebarSideDirectory = await createTheme("sidebar-side", {
    decorations: { sidebar: { image: "sidebar.png", side: "right" } },
  }, { "sidebar.png": pngHeader() });
  assertRejected(
    checkPayload(sidebarSideDirectory),
    /decorations\.sidebar has an unsupported field: side/,
    "The fixed sidebar slot must not accept a side override.",
  );

  const invalidRangeDirectory = await createTheme("invalid-range", {
    decorations: { hero: { image: "hero.png", opacity: 1.01 } },
  }, { "hero.png": pngHeader() });
  assertRejected(
    checkPayload(invalidRangeDirectory),
    /decorations\.hero\.opacity must be a number between 0 and 1/,
    "Decoration opacity must stay within its numeric range.",
  );

  const invalidChoiceDirectory = await createTheme("invalid-choice", {
    decorations: {
      corner: { image: "corner.png", side: "middle", showOn: "settings" },
    },
  }, { "corner.png": pngHeader() });
  assertRejected(
    checkPayload(invalidChoiceDirectory),
    /decorations\.corner\.side has an unsupported value: middle/,
    "Decoration side and route values must be closed enums.",
  );
  const invalidRouteDirectory = await createTheme("invalid-route", {
    decorations: {
      corner: { image: "corner.png", showOn: "settings" },
    },
  }, { "corner.png": pngHeader() });
  assertRejected(
    checkPayload(invalidRouteDirectory),
    /decorations\.corner\.showOn has an unsupported value: settings/,
    "Decoration route values must be closed enums.",
  );

  const missingDirectory = await createTheme("missing", {
    decorations: { hero: { image: "missing.png" } },
  });
  assertRejected(
    checkPayload(missingDirectory),
    /ENOENT|no such file/i,
    "A declared but missing decoration must reject the whole theme.",
  );

  const outsideImage = path.join(temporaryRoot, "outside.png");
  await fs.writeFile(outsideImage, pngHeader());
  const traversalDirectory = await createTheme("traversal", {
    decorations: { hero: { image: "../outside.png" } },
  });
  assertRejected(
    checkPayload(traversalDirectory),
    /must remain inside the selected theme directory/,
    "A decoration path must not traverse outside its theme.",
  );

  const absoluteDirectory = await createTheme("absolute", {
    decorations: { corner: { image: outsideImage } },
  });
  assertRejected(
    checkPayload(absoluteDirectory),
    /must be a relative path/,
    "An absolute decoration path must be rejected.",
  );

  const unsupportedFormatDirectory = await createTheme("unsupported-format", {
    decorations: { corner: { image: "corner.gif" } },
  }, { "corner.gif": pngHeader() });
  assertRejected(
    checkPayload(unsupportedFormatDirectory),
    /Unsupported decorations\.corner\.image format: \.gif/,
    "Animated or unsupported image formats must be rejected.",
  );

  const badHeaderDirectory = await createTheme("bad-header", {
    decorations: { sidebar: { image: "sidebar.png" } },
  }, { "sidebar.png": Buffer.from("not a png") });
  assertRejected(
    checkPayload(badHeaderDirectory),
    /metadata is invalid/,
    "File extensions must not bypass image-header validation.",
  );

  const oversizedDimensionDirectory = await createTheme("oversized-dimension", {
    decorations: { hero: { image: "hero.png" } },
  }, { "hero.png": pngHeader(8193, 100) });
  assertRejected(
    checkPayload(oversizedDimensionDirectory),
    /8192px \/ 16MP safety limit/,
    "Decorations must use their stricter dimension limit.",
  );

  const oversizedPixelsDirectory = await createTheme("oversized-pixels", {
    decorations: { hero: { image: "hero.png" } },
  }, { "hero.png": pngHeader(5000, 4000) });
  assertRejected(
    checkPayload(oversizedPixelsDirectory),
    /8192px \/ 16MP safety limit/,
    "Decorations must use their stricter pixel-count limit.",
  );

  const oversizedFileDirectory = await createTheme("oversized-file", {
    decorations: { hero: { image: "hero.png" } },
  }, { "hero.png": pngHeader() });
  await fs.truncate(path.join(oversizedFileDirectory, "hero.png"), 6 * 1024 * 1024 + 1);
  assertRejected(
    checkPayload(oversizedFileDirectory),
    /exceeds the 6 MB limit/,
    "A single decoration must respect the 6 MiB limit before payload construction.",
  );

  const aggregateDirectory = await createTheme("aggregate", {
    decorations: {
      hero: { image: "hero.png" },
      corner: { image: "corner.png" },
      sidebar: { image: "sidebar.png" },
    },
  }, {
    "hero.png": pngHeader(),
    "corner.png": pngHeader(),
    "sidebar.png": pngHeader(),
  });
  for (const name of ["hero.png", "corner.png", "sidebar.png"]) {
    await fs.truncate(path.join(aggregateDirectory, name), 4 * 1024 * 1024 + 1);
  }
  assertRejected(
    checkPayload(aggregateDirectory),
    /exceed the 12 MB total limit/,
    "All decorations together must respect the aggregate payload limit.",
  );

  const outsideDirectory = path.join(temporaryRoot, "junction-target");
  await fs.mkdir(outsideDirectory);
  await fs.writeFile(path.join(outsideDirectory, "linked.png"), pngHeader());
  const junctionDirectory = await createTheme("junction", {
    decorations: { corner: { image: "linked/linked.png" } },
  });
  let junctionCreated = false;
  try {
    await fs.symlink(outsideDirectory, path.join(junctionDirectory, "linked"), "junction");
    junctionCreated = true;
  } catch (error) {
    if (!["EPERM", "EACCES", "ENOTSUP"].includes(error?.code)) throw error;
  }
  if (junctionCreated) {
    assertRejected(
      checkPayload(junctionDirectory),
      /cannot escape through a link or junction/,
      "A decoration must not escape through a junction.",
    );
  }

  console.log(
    "PASS: Windows injector validates, fingerprints, and packages optional hero/corner/sidebar assets.",
  );
} finally {
  await fs.rm(temporaryRoot, { recursive: true, force: true });
}
