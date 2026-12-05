const assert = require("node:assert/strict");
const fs = require("node:fs");

const game = JSON.parse(fs.readFileSync("out/game.json", "utf8"));
const rally = game.scenes.rally;
const ukrainePage = game.scenes["rally.ukraine_theme"];
const ukraineSupport = game.scenes["rally.ukraine_support"];
assert.ok(rally && ukrainePage && ukraineSupport,
  "compiled rally scenes include the Ukraine route and support option");

const ukraineRoute = rally.goTo.find((route) => route.id === "rally.ukraine_theme");
assert.ok(ukraineRoute && ukraineRoute.predicate,
  "rally routes to a Ukraine-specific theme page conditionally");
const shouldShowUkrainePage = new Function("Q", ukraineRoute.predicate.$code);

function enterRally(activeCrises) {
  const qualities = {
    year: 2022,
    month: 3,
    month_actions: 0,
    active_crises: activeCrises,
    rally_timer: 0
  };
  const window = {
    partySystem: {
      streetRallyBlockChance() {
        return 0;
      }
    }
  };
  new Function("Q", "window", rally.onArrival[0].$code)(qualities, window);
  return qualities;
}

const activeCrisis = enterRally([
  { id: "ukraine_invasion", expiresAt: 2022 * 12 + 3 }
]);
assert.equal(activeCrisis.modern_rally_ukraine, 1);
assert.equal(shouldShowUkrainePage(activeCrisis), true,
  "an active Ukraine crisis opens the Ukraine rally options");

const expiredCrisis = enterRally([
  { id: "ukraine_invasion", expiresAt: 2022 * 12 + 2 }
]);
assert.equal(expiredCrisis.modern_rally_ukraine, 0);
assert.equal(shouldShowUkrainePage(expiredCrisis), false,
  "an expired Ukraine crisis does not open the special rally options");

assert.ok(ukrainePage.options.some((option) => option.id === "@rally.ukraine_support"),
  "the Ukraine page offers a rally supporting Ukraine");
assert.ok(ukrainePage.options.some((option) => option.id === "@rally.rally_theme"),
  "the Ukraine page still offers a regular rally theme");
assert.equal(ukraineSupport.goTo[0].id, "rally.ukraine_support_outcome",
  "the Ukraine-support choice reaches its outcome scene");

let effectivenessApplied = false;
const supportState = { national_spd: 0, age_20_39_spd: 0, government_trust: 60 };
new Function("Q", "window", ukraineSupport.onArrival[0].$code)(supportState, {
  partySystem: {
    applyStreetRallyEffectiveness() {
      effectivenessApplied = true;
    }
  }
});
assert.equal(supportState.national_spd, 0.5);
assert.equal(supportState.age_20_39_spd, 0.3);
assert.equal(effectivenessApplied, true,
  "the Ukraine-support rally applies its polling effectiveness");

console.log("Ukraine rally options appear only during the active Ukraine crisis.");
