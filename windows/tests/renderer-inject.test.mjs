import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const windowsRoot = path.resolve(here, "..");
const template = await fs.readFile(path.join(windowsRoot, "assets", "renderer-inject.js"), "utf8");
const css = await fs.readFile(path.join(windowsRoot, "assets", "dream-skin.css"), "utf8");
const buildPayload = (config = {}, decorations = {}) => template
  .replace("__DREAM_CSS_JSON__", JSON.stringify(".fixture { color: blue; }"))
  .replace("__DREAM_ART_JSON__", JSON.stringify("data:image/png;base64,AA=="))
  .replace("__DREAM_THEME_JSON__", JSON.stringify(config))
  .replace("__DREAM_DECORATIONS_JSON__", JSON.stringify(decorations));
const payload = buildPayload();

assert.doesNotMatch(
  css,
  /main\.main-surface\s*>\s*header\.app-header-tint\s*\{[^}]*\b(?:position|z-index)\s*:/,
  "The skin must preserve Codex's native fixed header so the side-panel toggle remains reachable.",
);
assert.match(
  css,
  /#codex-dream-skin-chrome\.dream-has-decorations\s*\{[^}]*display:\s*block !important;[^}]*pointer-events:\s*none !important;/s,
  "The optional decoration layer must remain pointer-events-free.",
);
assert.match(
  css,
  /\.dream-home-shell \.dream-decoration\[data-show-on="home"\]/,
  "Home-only decorations must be route-scoped.",
);
assert.match(
  css,
  /:not\(\.dream-home-shell\) \.dream-decoration\[data-show-on="task"\]/,
  "Task-only decorations must be route-scoped.",
);
assert.match(
  css,
  /@media \(max-width: 900px\)[\s\S]*?\.dream-decoration--hero\s*\{[^}]*display:\s*none !important;/,
  "Large hero art must be hidden before it can crowd a narrow composer.",
);

const lightOverlayRule = css.match(
  /html\.electron-light\.codex-dream-skin\.dream-theme-dark\s+:is\(([\s\S]*?)\)\s*\{([\s\S]*?)\n\}/,
);
assert.ok(
  lightOverlayRule,
  "Native light overlays need a scoped foreground-token reset in dark Dream Skin.",
);
const [, lightOverlaySelectors, lightOverlayDeclarations] = lightOverlayRule;
for (const selector of [
  '[role="menu"]',
  '[role="listbox"]',
  '[role="dialog"]',
  "[cmdk-root]",
  "[data-cmdk-root]",
  '[class~="bg-token-menu-background"]',
  '[class~="bg-token-dropdown-background"]',
  '[class~="bg-token-dropdown-background/50"]:has(.thread-diff-virtualized)',
]) {
  assert.ok(
    lightOverlaySelectors.includes(selector),
    `The light-overlay reset must cover ${selector}.`,
  );
}
for (const token of [
  "--color-token-foreground",
  "--color-token-dropdown-foreground",
  "--color-text-foreground-secondary",
  "--color-token-conversation-summary-trailing",
  "--color-token-text-tertiary",
  "--color-token-disabled-foreground",
  "--vscode-menu-foreground",
  "--vscode-input-placeholderForeground",
  "--vscode-list-activeSelectionForeground",
  "--vscode-quickInputList-focusForeground",
  "--vscode-chat-editedFileForeground",
]) {
  assert.ok(
    lightOverlayDeclarations.includes(`${token}:`),
    `The light-overlay reset must define ${token}.`,
  );
}
assert.doesNotMatch(
  lightOverlaySelectors,
  /\[class\*=/,
  "Light-overlay targeting must use exact class tokens instead of broad substring matches.",
);
assert.doesNotMatch(
  lightOverlayDeclarations,
  /(?:success|error|warning|git|diff|added|deleted)/i,
  "Semantic status and diff colors must remain untouched.",
);
assert.doesNotMatch(
  lightOverlayDeclarations,
  /\*\s*\{[^}]*\bcolor\s*:/,
  "The reset must not force a single color onto every descendant.",
);

function createFixture({
  shellPresent,
  mainPresent = shellPresent,
  sidebarPresent = shellPresent,
  staleSkin = false,
  homePresent = false,
  utilityPresent = false,
  shellAppearance = "dark",
  computedColorScheme = "",
  osAppearance = "light",
  analysisFixture = null,
}) {
  const nodes = new Map();
  const rootClasses = new Set(staleSkin ? ["codex-dream-skin"] : []);
  const rootStyles = new Map(staleSkin ? [["--dream-art", "url(\"blob:stale\")"]] : []);
  const revokedUrls = [];
  const observers = [];
  let objectUrlCount = 0;
  let hasMain = mainPresent;
  let hasSidebar = sidebarPresent;
  let hasHome = homePresent;
  let root;

  const queueRootClassMutation = () => {
    for (const observer of observers) {
      if (observer.target !== root || !observer.options?.attributes) continue;
      if (observer.options.attributeFilter && !observer.options.attributeFilter.includes("class")) continue;
      observer.records.push({ type: "attributes", attributeName: "class", target: root });
    }
  };
  const makeClassList = (classes = new Set(), onMutation = () => {}) => ({
    add(...values) {
      let changed = false;
      for (const value of values) {
        if (!classes.has(value)) { classes.add(value); changed = true; }
      }
      if (changed) onMutation();
    },
    remove(...values) {
      let changed = false;
      for (const value of values) changed = classes.delete(value) || changed;
      if (changed) onMutation();
    },
    toggle(value, enabled) {
      const changed = enabled ? !classes.has(value) : classes.has(value);
      if (enabled) classes.add(value);
      else classes.delete(value);
      if (changed) onMutation();
    },
    contains(value) { return classes.has(value); },
  });

  root = {
    className: shellAppearance,
    classList: makeClassList(rootClasses, queueRootClassMutation),
    getAttribute() { return null; },
    style: {
      setProperty(key, value) { rootStyles.set(key, value); },
      removeProperty(key) { rootStyles.delete(key); },
    },
    appendChild(node) {
      node.parentElement = root;
      nodes.set(node.id, node);
    },
  };
  const bodyChildren = [];
  const body = {
    className: "",
    getAttribute() { return null; },
    appendChild(node) {
      node.parentElement = body;
      bodyChildren.push(node);
      nodes.set(node.id, node);
    },
  };
  const shellMain = {
    classList: makeClassList(),
    getBoundingClientRect() {
      return { left: 290, top: 36, width: 990, height: 784 };
    },
  };
  const routeClasses = new Set();
  const utilityClasses = new Set();
  const utilityNode = { classList: makeClassList(utilityClasses) };
  const routeMain = {
    classList: makeClassList(routeClasses),
    querySelectorAll(selector) {
      if (selector === '[class*="_homeUtilityBar_"]' && utilityPresent) return [utilityNode];
      return [];
    },
  };
  const staleHome = { classList: makeClassList(new Set(["dream-home"])) };
  const staleShell = { classList: makeClassList(new Set(["dream-home-shell"])) };

  const createElement = (tagName) => {
    if (tagName === "canvas" && analysisFixture) {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            drawImage() {},
            getImageData() { return { data: analysisFixture.pixels }; },
          };
        },
      };
    }
    const classes = new Set();
    const styles = new Map();
    const attributes = new Map();
    const children = [];
    const node = {
      id: "",
      dataset: {},
      style: {
        setProperty(key, value) { styles.set(key, value); },
        removeProperty(key) { styles.delete(key); },
      },
      classList: makeClassList(classes),
      parentElement: null,
      textContent: "",
      innerHTML: "",
      children,
      _classes: classes,
      _styles: styles,
      _attributes: attributes,
      setAttribute(name, value) { attributes.set(name, value); },
      appendChild(child) {
        child.parentElement = node;
        children.push(child);
      },
      replaceChildren(...values) {
        for (const child of children) child.parentElement = null;
        children.splice(0, children.length, ...values);
        for (const child of children) child.parentElement = node;
      },
      remove() {
        nodes.delete(this.id);
        const siblings = this.parentElement?.children ?? (
          this.parentElement === body ? bodyChildren : null
        );
        const index = siblings?.indexOf(this) ?? -1;
        if (index >= 0) siblings.splice(index, 1);
        this.parentElement = null;
      },
    };
    return node;
  };
  if (staleSkin) {
    const style = createElement();
    style.id = "codex-dream-skin-style";
    nodes.set(style.id, style);
    const chrome = createElement();
    chrome.id = "codex-dream-skin-chrome";
    nodes.set(chrome.id, chrome);
  }

  const document = {
    documentElement: root,
    head: root,
    body,
    createElement,
    getElementById(id) { return nodes.get(id) ?? null; },
    querySelector(selector) {
      if (selector === "main.main-surface") return hasMain ? shellMain : null;
      if (selector === "main") return hasMain ? shellMain : null;
      if (selector === "aside.app-shell-left-panel") return hasSidebar ? {} : null;
      if (selector === '[role="main"]:has([data-testid="home-icon"])') {
        return hasMain && hasHome ? routeMain : null;
      }
      if (selector === '[role="main"]') return hasMain ? routeMain : null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '[role="main"]') return hasMain ? [routeMain] : [];
      if (selector === ".dream-task") return routeClasses.has("dream-task") ? [routeMain] : [];
      if (selector === ".dream-home-utility") {
        return utilityClasses.has("dream-home-utility") ? [utilityNode] : [];
      }
      if (!staleSkin) return [];
      if (selector === ".dream-home") return [staleHome];
      if (selector === ".dream-home-shell") return [staleShell];
      return [];
    },
  };
  const context = {
    window: {
      matchMedia() { return { matches: osAppearance === "dark" }; },
    },
    document,
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
        this.records = [];
        this.target = null;
        this.options = null;
        observers.push(this);
      }
      observe(target, options = {}) {
        this.target = target;
        this.options = options;
      }
      disconnect() {
        this.target = null;
        this.records = [];
      }
      takeRecords() {
        const records = this.records;
        this.records = [];
        return records;
      }
    },
    URL: {
      createObjectURL() { objectUrlCount += 1; return `blob:fixture-${objectUrlCount}`; },
      revokeObjectURL(value) { revokedUrls.push(value); },
    },
    Blob,
    Uint8Array,
    atob,
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 2,
    clearTimeout: () => {},
    getComputedStyle() { return { colorScheme: computedColorScheme }; },
  };
  if (analysisFixture) {
    context.Image = class {
      naturalWidth = analysisFixture.naturalWidth;
      naturalHeight = analysisFixture.naturalHeight;
      set src(_) { this.onload(); }
    };
  }

  return {
    context,
    nodes,
    observers,
    rootClasses,
    rootStyles,
    revokedUrls,
    routeClasses,
    utilityClasses,
    setShellPresent(value) {
      hasMain = value;
      hasSidebar = value;
    },
    setSidebarPresent(value) { hasSidebar = value; },
    setMainPresent(value) { hasMain = value; },
    setHomePresent(value) { hasHome = value; },
  };
}

const main = createFixture({ shellPresent: true });
const mainResult = vm.runInNewContext(payload, main.context);
assert.equal(mainResult.installed, true);
assert.equal(mainResult.decorationCount, 0);
assert.equal(main.rootClasses.has("codex-dream-skin"), true);
assert.equal(main.rootStyles.get("--dream-art"), 'url("blob:fixture-1")');
assert.equal(main.nodes.has("codex-dream-skin-style"), true);
assert.equal(main.nodes.has("codex-dream-skin-chrome"), true);
assert.equal(main.nodes.get("codex-dream-skin-chrome").children.length, 0);
assert.deepEqual(
  [...main.context.window.__CODEX_DREAM_SKIN_STATE__.assetUrls],
  ["blob:fixture-1"],
);
assert.equal(main.rootClasses.has("dream-theme-dark"), true);
assert.equal(main.rootClasses.has("dream-art-standard"), true);
assert.equal(main.rootClasses.has("dream-task-ambient"), true);
assert.equal(main.routeClasses.has("dream-task"), true);
assert.equal(main.context.window.__CODEX_DREAM_SKIN_STATE__.cleanup(), true);
assert.equal(main.rootClasses.has("codex-dream-skin"), false);
assert.equal(main.rootClasses.has("dream-theme-dark"), false);
assert.equal(main.nodes.has("codex-dream-skin-style"), false);
assert.equal(main.nodes.has("codex-dream-skin-chrome"), false);
assert.deepEqual(main.revokedUrls, ["blob:fixture-1"]);

const reinjected = createFixture({ shellPresent: true });
vm.runInNewContext(payload, reinjected.context);
const firstState = reinjected.context.window.__CODEX_DREAM_SKIN_STATE__;
vm.runInNewContext(payload, reinjected.context);
const secondState = reinjected.context.window.__CODEX_DREAM_SKIN_STATE__;
assert.notEqual(secondState.installToken, firstState.installToken);
assert.equal(secondState.artUrl, "blob:fixture-2");
assert.equal(reinjected.rootStyles.get("--dream-art"), 'url("blob:fixture-2")');
assert.deepEqual(reinjected.revokedUrls, ["blob:fixture-1"]);
assert.equal(firstState.cleanup(), false);
assert.equal(secondState.cleanup(), true);

const decorationPayload = buildPayload({}, {
  hero: {
    dataUrl: "data:image/webp;base64,AA==",
    side: "right",
    showOn: "home",
    opacity: .94,
    scale: 1.1,
  },
  corner: {
    dataUrl: "data:image/png;base64,AA==",
    side: "left",
    showOn: "task",
    opacity: .3,
    scale: .9,
  },
  sidebar: {
    dataUrl: "data:image/jpeg;base64,AA==",
    showOn: "all",
    opacity: .22,
    scale: 1,
  },
  unsupported: {
    dataUrl: "data:image/png;base64,AA==",
    showOn: "all",
  },
});
const decorated = createFixture({ shellPresent: true, homePresent: true });
const decoratedResult = vm.runInNewContext(decorationPayload, decorated.context);
assert.equal(decoratedResult.decorationCount, 3);
const decoratedFirstState = decorated.context.window.__CODEX_DREAM_SKIN_STATE__;
assert.deepEqual(
  [...decoratedFirstState.assetUrls],
  ["blob:fixture-1", "blob:fixture-2", "blob:fixture-3", "blob:fixture-4"],
);
const decoratedChrome = decorated.nodes.get("codex-dream-skin-chrome");
assert.equal(decoratedChrome._classes.has("dream-has-decorations"), true);
assert.equal(decoratedChrome._classes.has("dream-home-shell"), true);
assert.equal(decoratedChrome.children.length, 3);
const [heroDecoration, cornerDecoration, sidebarDecoration] = decoratedChrome.children;
assert.equal(heroDecoration.src, "blob:fixture-2");
assert.equal(heroDecoration._classes.has("dream-decoration--hero"), true);
assert.equal(heroDecoration._classes.has("dream-decoration--right"), true);
assert.equal(heroDecoration.dataset.showOn, "home");
assert.equal(heroDecoration._styles.get("--dream-decoration-opacity"), "0.94");
assert.equal(heroDecoration._styles.get("--dream-decoration-scale"), "1.1");
assert.equal(heroDecoration._attributes.get("aria-hidden"), "true");
assert.equal(heroDecoration.alt, "");
assert.equal(heroDecoration.draggable, false);
assert.equal(cornerDecoration.src, "blob:fixture-3");
assert.equal(cornerDecoration._classes.has("dream-decoration--left"), true);
assert.equal(cornerDecoration.dataset.showOn, "task");
assert.equal(sidebarDecoration.src, "blob:fixture-4");
assert.equal(sidebarDecoration._classes.has("dream-decoration--sidebar"), true);
assert.equal(sidebarDecoration.dataset.showOn, "all");

decorated.setHomePresent(false);
decoratedFirstState.ensure();
assert.equal(decoratedChrome._classes.has("dream-home-shell"), false);
assert.equal(decorated.routeClasses.has("dream-task"), true);

vm.runInNewContext(decorationPayload, decorated.context);
const decoratedSecondState = decorated.context.window.__CODEX_DREAM_SKIN_STATE__;
assert.deepEqual(
  decorated.revokedUrls,
  ["blob:fixture-1", "blob:fixture-2", "blob:fixture-3", "blob:fixture-4"],
);
assert.equal(decoratedChrome.children.length, 3);
assert.equal(decoratedChrome.children[0].src, "blob:fixture-6");
assert.equal(decoratedFirstState.cleanup(), false);
assert.deepEqual(
  decorated.revokedUrls,
  ["blob:fixture-1", "blob:fixture-2", "blob:fixture-3", "blob:fixture-4"],
);
assert.equal(decoratedSecondState.cleanup(), true);
assert.deepEqual(
  decorated.revokedUrls,
  [
    "blob:fixture-1", "blob:fixture-2", "blob:fixture-3", "blob:fixture-4",
    "blob:fixture-5", "blob:fixture-6", "blob:fixture-7", "blob:fixture-8",
  ],
);

const auxiliary = createFixture({ shellPresent: false, staleSkin: true });
const auxiliaryResult = vm.runInNewContext(payload, auxiliary.context);
assert.equal(auxiliaryResult.installed, true);
assert.equal(auxiliary.rootClasses.has("codex-dream-skin"), false);
assert.equal(auxiliary.rootStyles.has("--dream-art"), false);
assert.equal(auxiliary.nodes.has("codex-dream-skin-style"), false);
assert.equal(auxiliary.nodes.has("codex-dream-skin-chrome"), false);

auxiliary.setShellPresent(true);
auxiliary.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(auxiliary.rootClasses.has("codex-dream-skin"), true);
assert.equal(auxiliary.nodes.has("codex-dream-skin-style"), true);
assert.equal(auxiliary.nodes.has("codex-dream-skin-chrome"), true);

// Collapsing the left rail removes aside.app-shell-left-panel while the main
// surface remains. The active theme must stay applied instead of flashing the
// native Codex chrome.
const collapsedSidebar = createFixture({
  shellPresent: true,
  mainPresent: true,
  sidebarPresent: false,
  staleSkin: true,
});
const collapsedResult = vm.runInNewContext(payload, collapsedSidebar.context);
assert.equal(collapsedResult.installed, true);
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), true);
assert.equal(collapsedSidebar.rootStyles.has("--dream-art"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-chrome"), true);
assert.equal(collapsedSidebar.rootClasses.has("dream-theme-dark"), true);

collapsedSidebar.setSidebarPresent(false);
collapsedSidebar.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), true);

collapsedSidebar.setMainPresent(false);
collapsedSidebar.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), false);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), false);

const configured = createFixture({
  shellPresent: true,
  homePresent: true,
  utilityPresent: true,
});
const configuredPayload = buildPayload({
  appearance: "light",
  palette: { accent: "#d45a70" },
  art: { focusX: .15, focusY: .8, safeArea: "right", taskMode: "off" },
});
const configuredResult = vm.runInNewContext(configuredPayload, configured.context);
assert.equal(configuredResult.adaptive, true);
assert.equal(configured.rootClasses.has("dream-theme-light"), true);
assert.equal(configured.rootClasses.has("dream-theme-dark"), false);
assert.equal(configured.rootClasses.has("dream-focus-left"), true);
assert.equal(configured.rootClasses.has("dream-safe-right"), true);
assert.equal(configured.rootClasses.has("dream-task-off"), true);
assert.equal(configured.rootStyles.get("--dream-art-position"), "15% 80%");
assert.equal(configured.rootStyles.get("--dream-accent"), "#d45a70");
assert.equal(configured.routeClasses.has("dream-home"), true);
assert.equal(configured.routeClasses.has("dream-task"), false);
assert.equal(configured.utilityClasses.has("dream-home-utility"), true);
assert.equal(configured.context.window.__CODEX_DREAM_SKIN_STATE__.cleanup(), true);
assert.equal(configured.utilityClasses.has("dream-home-utility"), false);

const analysisPixels = new Uint8ClampedArray(48 * 12 * 4);
for (let index = 0; index < 48 * 12; index += 1) {
  const offset = index * 4;
  const x = index % 48;
  const subject = x >= 34 && x <= 42;
  analysisPixels[offset] = subject ? 210 : 246;
  analysisPixels[offset + 1] = subject ? 84 : 239;
  analysisPixels[offset + 2] = subject ? 112 : 237;
  analysisPixels[offset + 3] = 255;
}
const analyzed = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 1200, naturalHeight: 400, pixels: analysisPixels },
});
vm.runInNewContext(payload, analyzed.context);
await Promise.resolve();
assert.equal(analyzed.rootClasses.has("dream-theme-dark"), true);
assert.equal(analyzed.rootClasses.has("dream-theme-light"), false);
assert.equal(analyzed.rootClasses.has("dream-art-wide"), true);
assert.equal(analyzed.rootClasses.has("dream-task-banner"), true);
assert.equal(analyzed.rootClasses.has("dream-safe-left"), true);
assert.notEqual(analyzed.rootStyles.get("--dream-accent"), "rgb(216 104 119)");

const standardArt = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 800, naturalHeight: 800, pixels: analysisPixels },
});
vm.runInNewContext(payload, standardArt.context);
await Promise.resolve();
assert.equal(standardArt.rootClasses.has("dream-art-standard"), true);
assert.equal(standardArt.rootClasses.has("dream-task-ambient"), true);
assert.equal(standardArt.rootClasses.has("dream-task-banner"), false);

const mediumWide = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 2100, naturalHeight: 1000, pixels: analysisPixels },
});
vm.runInNewContext(payload, mediumWide.context);
await Promise.resolve();
assert.equal(mediumWide.rootClasses.has("dream-art-wide"), true);
assert.equal(mediumWide.rootClasses.has("dream-task-ambient"), true);
assert.equal(mediumWide.rootClasses.has("dream-task-banner"), false);

const nativeLight = createFixture({ shellPresent: true, shellAppearance: "light" });
vm.runInNewContext(payload, nativeLight.context);
assert.equal(nativeLight.rootClasses.has("dream-theme-light"), true);
assert.equal(nativeLight.rootClasses.has("dream-theme-dark"), false);

const nativeComputedDark = createFixture({
  shellPresent: true,
  shellAppearance: "",
  computedColorScheme: "dark",
  osAppearance: "light",
});
vm.runInNewContext(payload, nativeComputedDark.context);
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-dark"), true);
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-light"), false);
nativeComputedDark.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-dark"), true);
const nativeObserver = nativeComputedDark.observers[0];
nativeObserver.takeRecords();
nativeComputedDark.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(nativeObserver.takeRecords().length, 0,
  "Sampling the native computed color-scheme must not queue a self-triggering root mutation pass.");

const metadataWide = createFixture({ shellPresent: true });
vm.runInNewContext(buildPayload({ artMetadata: { ratio: 16 / 9 } }), metadataWide.context);
assert.equal(metadataWide.rootClasses.has("dream-art-wide"), true);
assert.equal(metadataWide.rootClasses.has("dream-art-standard"), false);

console.log("PASS: renderer applies adaptive theme metadata, keeps skin without a sidebar, and preserves transparent auxiliary windows.");
