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
const finalizedCabinetState = {
  spd_in_government: 1,
  government_parties: ["spd", "greens"],
  spd_ministries_selected: ["interior", "defense", "economic", "finance"],
  modern_election_result: { seats: { spd: 200, greens: 120 } },
  police_timer: 0,
  military_policy_timer: 0,
  fiscal_policy_timer: 0
};
new Function("Q", compiledGameData.scenes.modern_finalize_cabinet.onArrival[0].$code)(
  finalizedCabinetState
);
assert.equal(finalizedCabinetState.interior_minister_party, "SPD",
  "modern cabinet formation stores the SPD ministry in the canonical case");
assert.equal(
  new Function("Q", compiledGameData.scenes.police.viewIf.$code)(finalizedCabinetState),
  true,
  "the Internal Affairs card is eligible after assigning Interior to the SPD"
);
assert.equal(
  new Function("Q", compiledGameData.scenes.military_policy.viewIf.$code)(finalizedCabinetState),
  true,
  "the Defence Policy card is eligible after assigning Defence to the SPD"
);
assert.equal(
  new Function("Q", compiledGameData.scenes.fiscal_policy.viewIf.$code)(finalizedCabinetState),
  true,
  "the Finance Affairs card is eligible after assigning Finance to the SPD"
);
assert.equal(finalizedCabinetState.transport_minister_party, "GREENS",
  "Transportation follows the shared Climate, Energy and Transportation portfolio");
assert.equal(
  new Function("Q", compiledGameData.scenes.police.viewIf.$code)({
    spd_in_government: 1,
    interior_minister_party: "spd",
    police_timer: 0
  }),
  true,
  "the Internal Affairs card remains eligible for saves with lowercase party values"
);
const allMinistriesState = {
  spd_in_government: 1,
  government_parties: ["spd"],
  spd_ministries_selected: [
    "foreign", "interior", "justice", "labor", "finance",
    "economic", "health", "environment", "defense", "education"
  ],
  modern_election_result: { seats: { spd: 200 } },
  modern_scenario: 1,
  historical_mode: 0,
  chancellor_party: "SPD",
  black_thursday_seen: 0
};
new Function("Q", compiledGameData.scenes.modern_finalize_cabinet.onArrival[0].$code)(
  allMinistriesState
);
[
  ["foreign", "foreign_policy"],
  ["interior", "police"],
  ["justice", "judiciary"],
  ["labor", "labor_affairs"],
  ["economic", "economic_democracy"],
  ["finance", "fiscal_policy"],
  ["health", "health_policy"],
  ["environment", "CET"],
  ["defense", "military_policy"],
  ["education", "education_science"]
].forEach(([ministry, sceneId]) => {
  const scene = compiledGameData.scenes[sceneId];
  assert.ok(scene, `${ministry} has a government card`);
  assert.equal(new Function("Q", scene.viewIf.$code)(allMinistriesState), true,
    `${ministry} card is drawable when the SPD holds the ministry`);
});
assert.equal(
  new Function("Q", compiledGameData.scenes.CET.viewIf.$code)(allMinistriesState),
  true,
  "the C-E-T card is available when the SPD holds Climate, Energy and Transportation"
);
const economicCard = compiledGameData.scenes.economic_democracy;
assert.equal(economicCard.isCard, true, "Economic Affairs has a government card");
assert.equal(
  new Function("Q", economicCard.viewIf.$code)({
    spd_in_government: 1,
    economic_minister_party: "SPD",
    economic_democracy_timer: 0
  }),
  true,
  "the Economy card is drawable with Economic Affairs alone"
);
assert.equal(
  new Function("Q", economicCard.viewIf.$code)({
    spd_in_government: 1,
    economic_minister_party: "GREENS",
    economic_democracy_timer: 0
  }),
  false,
  "the Economy card is unavailable when the SPD does not hold Economic Affairs"
);
assert.equal(
  compiledGameData.scenes.economic_policy,
  undefined,
  "the deleted Jobs and Climate card is absent from the rebuilt game"
);
const cetCard = compiledGameData.scenes.CET;
assert.equal(cetCard.title, "C-E-T", "Climate, Energy and Transport share one card");
assert.deepEqual(
  cetCard.options.slice(0, 3),
  [
    { id: "@CET.climate", title: "Climate" },
    { id: "@CET.energy", title: "Energy" },
    { id: "@CET.transport", title: "Transport" }
  ],
  "C-E-T links to each of the three policy scenes"
);
assert.notEqual(compiledGameData.scenes["CET.energy"].isCard, true,
  "Energy is no longer a separate government card");
assert.notEqual(compiledGameData.scenes.transport_policy.isCard, true,
  "Transport is no longer a separate government card");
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
assert.equal(cabinetState.shuffle_cabinet_timer, 7,
  "cabinet review cooldown lasts six months");
cabinetState.shuffle_cabinet_timer = 6;
assert.equal(cabinetAvailable(cabinetState), false,
  "cabinet review stays hidden during its cooldown");
cabinetState.shuffle_cabinet_timer = 0;
assert.equal(cabinetAvailable(cabinetState), true,
  "cabinet review returns after its cooldown");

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

new Function("Q", cabinetScene.onArrival[0].$code)(cabinetState);
new Function("Q", "window", timerBlock)(cabinetState, window);
for (let month = 1; month <= 6; month++) {
  assert.equal(cabinetAvailable(cabinetState), false,
    `cabinet review stays hidden during cooldown month ${month}`);
  new Function("Q", "window", timerBlock)(cabinetState, window);
}
assert.equal(cabinetState.shuffle_cabinet_timer, 0,
  "cabinet review cooldown expires after six months");
assert.equal(cabinetAvailable(cabinetState), true,
  "cabinet review becomes available after six months");

const governmentCardCooldowns = [
  {
    sceneId: "social_welfare",
    timer: "social_welfare_timer",
    state: { spd_in_government: 1, labor_minister_party: "SPD" }
  },
  {
    sceneId: "military_policy",
    timer: "military_policy_timer",
    state: { spd_in_government: 1, defense_minister_party: "SPD" }
  },
  {
    sceneId: "police",
    timer: "police_timer",
    state: { spd_in_government: 1, interior_minister_party: "SPD" }
  }
];
governmentCardCooldowns.forEach(({ sceneId, timer, state }) => {
  const card = compiledGameData.scenes[sceneId];
  const available = new Function("Q", card.viewIf.$code);
  new Function("Q", card.onArrival[0].$code)(state);
  assert.equal(state[timer], 4, `${card.title} starts a three-month cooldown`);

  new Function("Q", "window", timerBlock)(state, window);
  for (let month = 1; month <= 3; month++) {
    assert.equal(available(state), false,
      `${card.title} remains unavailable during cooldown month ${month}`);
    new Function("Q", "window", timerBlock)(state, window);
  }
  assert.equal(state[timer], 0, `${card.title} cooldown expires after three months`);
  assert.equal(available(state), true, `${card.title} becomes available again`);
});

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
