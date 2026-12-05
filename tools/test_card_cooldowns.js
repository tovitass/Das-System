const assert = require("node:assert/strict");
const fs = require("node:fs");
const Engine = require("../node_modules/dendrynexus/lib/engine");

global.window = {};
require("../parties.js");
require("../elections.js");
window.electionSystem.initializePollingTransition = function() {};

const gameJson = fs.readFileSync("out/game.json", "utf8");
const compiledGameData = JSON.parse(gameJson);
const gameScript = fs.readFileSync("out/html/game.js", "utf8");
const cooldownHelper = gameScript.match(
  /var cooldownTimerNames = \[[\s\S]*?window\.dasSystemEnsureCooldownTimers = function\(qualities\) \{[\s\S]*?\n  \};/
);
assert.ok(cooldownHelper, "compiled game exports the cooldown recovery helper");
new Function("window", cooldownHelper[0])(window);

let game;
Engine.convertJSONToGame(gameJson, (error, compiledGame) => {
  if (error) throw error;
  game = compiledGame;
});

const engine = new Engine.DendryEngine(new Engine.NullUserInterface(), game);
engine.beginGame([1, 2, 3, 4, 5]);
engine.state.qualities.government_affairs_last_action_month = 1;
engine.state.qualities.government_card_inactivity_event_pending = 1;
engine.state.qualities.government_card_inactivity_event_reported = 1;
engine.goToScene("root.2020_main");
const qualities = engine.state.qualities;
assert.equal(qualities.timers, undefined, "2020 start exercises the legacy missing-timer state");
assert.equal(qualities.government_affairs_last_action_month, 2020 * 12 + 1,
  "2020 start resets inactivity timing to the scenario start");
assert.equal(qualities.government_card_inactivity_event_pending, 0,
  "2020 start clears stale inactivity events");
assert.equal(qualities.annual_budget_income, 8,
  "2020 starts provide eight budget points per year");
assert.equal(qualities.starting_budget, 8,
  "2020 starts define eight initial budget points");
assert.equal(qualities.budget, 8,
  "2020 starts with eight available budget points");
assert.equal(qualities.finance_minister_party, "SPD",
  "the 2020 SPD finance minister enables the Finance Affairs card");
assert.equal(
  new Function("Q", compiledGameData.scenes.fiscal_policy.viewIf.$code)({
    spd_in_government: 1,
    finance_minister_party: qualities.finance_minister_party,
    fiscal_policy_timer: 0
  }),
  true,
  "the Finance Affairs card is available in the 2020 scenario"
);
qualities.active_crises = [{ id: "covid19", expiresAt: 2020 * 12 + 12 }];
qualities.spd_in_government = 1;
window.electionSystem.voteShares(qualities, { excludeJiggle: true, excludeStreet: true });
assert.equal(qualities.government_card_inactivity_event_pending, 0,
  "a fresh 2020 start does not trigger an immediate government-inactivity event");
engine.goToScene("main");

const cabinetScene = compiledGameData.scenes.shuffle_cabinet;
assert.ok(cabinetScene, "cabinet review scene is compiled");
const cabinetAvailable = new Function("Q", cabinetScene.viewIf.$code);
const cabinetState = { spd_in_government: 1, shuffle_cabinet_timer: 0 };
assert.equal(cabinetAvailable(cabinetState), true, "cabinet review starts available");
new Function("Q", cabinetScene.onArrival[0].$code)(cabinetState);
assert.equal(cabinetState.shuffle_cabinet_timer, 2,
  "cabinet review cooldown is doubled");
cabinetState.shuffle_cabinet_timer = 1;
assert.equal(cabinetAvailable(cabinetState), false,
  "cabinet review stays hidden after one month");
cabinetState.shuffle_cabinet_timer = 0;
assert.equal(cabinetAvailable(cabinetState), true,
  "cabinet review returns after two months");

const originalDrawFromDeck = engine._drawFromDeck;
engine._drawFromDeck = function(deckId) {
  window.dasSystemEnsureCooldownTimers(this.state.qualities);
  return originalDrawFromDeck.apply(this, arguments);
};
for (const deckId of ["main.party", "main.govt", "main.crises"]) {
  assert.ok(engine._drawFromDeck(deckId), `${deckId} remains drawable after timer recovery`);
}
assert.ok(Array.isArray(qualities.timers));
assert.equal(qualities.inter_party_relationships_timer, 0);

const postEvent = game.scenes.post_event.onArrival[0].source;
const timerBlockStart = postEvent.indexOf("window.dasSystemEnsureCooldownTimers(Q);");
const timerBlockEnd = postEvent.indexOf("Q.economic_records.push", timerBlockStart);
assert.ok(timerBlockStart >= 0 && timerBlockEnd > timerBlockStart,
  "monthly processing repairs and decrements cooldowns");
const timerBlock = postEvent.slice(timerBlockStart, timerBlockEnd);
const oldSave = { party_organizations_timer: 1, advisor_action_timer: 4 };
new Function("Q", "window", timerBlock)(oldSave, window);
assert.equal(oldSave.party_organizations_timer, 0, "expired cooldown reaches zero");
assert.equal(oldSave.advisor_action_timer, 3, "active cooldown decreases by one month");
assert.ok(oldSave.timers.includes("party_organizations"));

const yearEnd = {
  year: 2024,
  month: 13,
  month_actions: 1,
  annual_income: 0,
  annual_budget_income: 8,
  budget: 4,
  resources: 0,
  economic_records: []
};
const budgetRollover = postEvent.match(/if \(Q\.month >= 13\) \{[\s\S]*?\n    \}/);
assert.ok(budgetRollover, "monthly processing contains an annual budget rollover");
new Function("Q", budgetRollover[0])(yearEnd);
assert.equal(yearEnd.budget, 12, "year rollover adds eight budget points");

engine.goToScene("root.start");
assert.equal(engine.state.qualities.annual_budget_income, 8,
  "the standard 2017 start provides eight budget points per year");
assert.equal(engine.state.qualities.starting_budget, 8,
  "the standard 2017 start defines eight initial budget points");
assert.equal(engine.state.qualities.budget, 8,
  "the standard 2017 scenario starts with eight available budget points");

const financeIncreaseState = { annual_budget_income: 8 };
new Function("Q", compiledGameData.scenes["fiscal_policy.raise_poor"].onArrival[0].$code)(
  financeIncreaseState,
  window
);
assert.equal(financeIncreaseState.annual_budget_income, 9,
  "Finance Affairs can increase yearly budget income");
const financeDecreaseState = { annual_budget_income: 9 };
new Function("Q", compiledGameData.scenes["fiscal_policy.lower_tariffs"].onArrival[0].$code)(
  financeDecreaseState,
  window
);
assert.equal(financeDecreaseState.annual_budget_income, 8,
  "Finance Affairs can decrease yearly budget income");

const customDifficulty = compiledGameData.scenes.custom_difficulty;
const customBudgetState = {};
const customValues = {
  resources: 2,
  fundraising_income: 2,
  annual_income: 10,
  budget: 4,
  starting_relations: 1,
  starting_rb_strength: 2000,
  discard_disabled: 0,
  saves_disabled: 0
};
const customDocument = {
  getElementById(id) {
    return { value: customValues[id] };
  }
};
new Function("Q", "window", "document", customDifficulty.onDeparture[0].$code)
  .call({ state: {} }, customBudgetState, window, customDocument);
assert.equal(customBudgetState.annual_budget_income, 8,
  "custom modern starts provide eight budget points per year");

const budgetFallback = postEvent.match(
  /if \(Q\.annual_budget_income === undefined \|\| Q\.annual_budget_income === null\) [^\n]+/
);
assert.ok(budgetFallback, "monthly processing has a default annual budget income");
const fallbackState = { modern_scenario: 1, historical_mode: 0 };
new Function("Q", budgetFallback[0])(fallbackState);
assert.equal(fallbackState.annual_budget_income, 8,
  "modern saves without an annual budget default to eight");

console.log("Cabinet cooldown, initial and yearly budget, finance actions, and deck cooldowns pass.");
