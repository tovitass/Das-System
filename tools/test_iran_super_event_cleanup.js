const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const eventSource = fs.readFileSync("source/scenes/events/modern/2025_iran_attack.scene.dry", "utf8");
const departure = eventSource.match(/on-departure:\s*\{!([\s\S]*?)!\}/);
assert.ok(departure, "Iran strike event has a departure action");

const gameSource = fs.readFileSync("source/template/+game.js", "utf8");
const endHandler = gameSource.match(/window\.endCrisisSuperEvent = function\(sceneId\) \{[\s\S]*?\n  \};/);
assert.ok(endHandler, "super-event cleanup handler exists");

const classes = new Set(["super-event-iran"]);
let backgroundRestored = false;
let audioStopped = false;
const context = {
  window: {},
  document: {
    body: {
      classList: {
        contains: (className) => classes.has(className),
        remove: (...classNames) => classNames.forEach((className) => classes.delete(className))
      }
    }
  },
  crisisSuperEvents: {
    "2025_iran_attack": { className: "super-event-iran" }
  },
  crisisBackgroundScene: "2025_iran_attack",
  crisisAudioSnapshot: {},
  restoreCrisisBackground() {
    backgroundRestored = true;
    this.crisisBackgroundScene = null;
  },
  stopCrisisAudio() {
    audioStopped = true;
  }
};

vm.runInNewContext(endHandler[0], context);
new Function("Q", "window", departure[1])({}, context.window);

assert.equal(classes.has("super-event-iran"), false, "event exit removes the cutscene class");
assert.equal(backgroundRestored, true, "event exit restores the normal background");
assert.equal(audioStopped, true, "event exit stops super-event audio");

const sceneChangeCleanup = gameSource.match(
  /if \(state && state\.sceneId !== lastDisplayedSceneId && crisisSuperEvents\[lastDisplayedSceneId\]\) \{\s*window\.endCrisisSuperEvent\(lastDisplayedSceneId\);\s*\}/
);
assert.ok(sceneChangeCleanup, "runtime also cleans up a super-event when its scene changes");

classes.add("super-event-iran");
context.crisisBackgroundScene = "2025_iran_attack";
backgroundRestored = false;
audioStopped = false;
new Function("state", "lastDisplayedSceneId", "crisisSuperEvents", "window", sceneChangeCleanup[0])(
  { sceneId: "main" },
  "2025_iran_attack",
  context.crisisSuperEvents,
  context.window
);
assert.equal(classes.has("super-event-iran"), false, "scene change returns to the normal layout");
assert.equal(backgroundRestored, true, "scene change restores the normal background");

const css = fs.readFileSync("source/template/+game.css", "utf8");
assert.match(css, /body\.super-event-iran #stats_sidebar\s*\{\s*display:\s*none;/,
  "Iran event retains the cutscene layout while active");
assert.match(css, /body\.super-event-iran #content > ul\.choices[\s\S]*?super-event-continue-arrives/,
  "Iran event retains its delayed continue control");

console.log("Iran super-event cleanup and in-event presentation passed.");
