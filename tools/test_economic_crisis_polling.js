const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const game = JSON.parse(fs.readFileSync("out/game.json", "utf8"));
const crisisDeck = game.scenes["main.crises"];
assert.ok(crisisDeck && crisisDeck.chooseIf, "Crisis Management deck is compiled");
const economicCards = [
  {
    sceneId: "economic_unemployment_crisis",
    crisisId: "economic_unemployment",
    image: "img/Unemployment.jpg",
    distinctText: "Unemployment has crossed the crisis threshold"
  },
  {
    sceneId: "economic_inflation_crisis",
    crisisId: "economic_inflation",
    image: "img/inflation.jpg",
    distinctText: "Inflation has crossed the crisis threshold"
  },
  {
    sceneId: "economic_growth_crisis",
    crisisId: "economic_growth",
    image: "img/EconGrowth.jpg",
    distinctText: "Growth has fallen below zero"
  }
];

for (const [partyPath, electionPath] of [
  ["source/template/+parties.js", "source/template/+elections.js"],
  ["out/html/parties.js", "out/html/elections.js"]
]) {
  const context = { console, window: {} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(partyPath, "utf8"), context, { filename: partyPath });
  vm.runInContext(fs.readFileSync(electionPath, "utf8"), context, { filename: electionPath });

  const system = context.window.electionSystem;
  assert.ok(Math.abs(system.calculateEconomicScore({ unemployment: 7, inflation: 4, growth: 1 }).score) < 0.0001,
    `${electionPath} has no economic polling penalty before punishment begins`);
  const pollAtEconomy = (metrics) => {
    const qualities = {
      modern_scenario: 1,
      historical_mode: 0,
      year: 2024,
      month: 4,
      unemployed: metrics.unemployment,
      inflation: metrics.inflation,
      economic_growth: metrics.growth,
      government_parties: ["spd", "greens"],
      spd_in_government: 1,
      government_trust: 60,
      government_approval: 50,
      political_polarization: 25,
      polling_start_year: 2020
    };
    context.window.partySystem.initializePartyState(qualities);
    system.initializeScenario(qualities);
    return system.voteShares(qualities, {
      excludeStreet: true,
      excludePollingTransition: true,
      excludeJiggle: true
    });
  };
  const healthyShares = pollAtEconomy({ unemployment: 5, inflation: 2, growth: 2 });
  const thresholdShares = pollAtEconomy({ unemployment: 7, inflation: 4, growth: 1 });
  for (const id of Object.keys(healthyShares)) {
    assert.ok(Math.abs(healthyShares[id] - thresholdShares[id]) < 0.0001,
      `${electionPath} has no polling effect below the punishment thresholds`);
  }

  const standardCrises = system.economicCrisisStatuses({ unemployment: 10, inflation: 6, growth: -0.1 });
  assert.equal(standardCrises.length, 3, `${electionPath} activates all three crises at their thresholds`);
  assert.ok(standardCrises.every((crisis) => !crisis.severe),
    `${electionPath} keeps crisis-level conditions below the severe thresholds`);
  const severeCrises = system.economicCrisisStatuses({ unemployment: 15, inflation: 10, growth: -3.1 });
  assert.ok(severeCrises.every((crisis) => crisis.severe),
    `${electionPath} recognizes all three severe-crisis thresholds`);
  assert.equal(system.economicCrisisStatuses({ unemployment: 9.9, inflation: 5.9, growth: 0 }).length, 0,
    `${electionPath} does not activate crises below their thresholds`);

  const ids = ["spd", "greens", "cdu", "die_linke", "afd", "fdp"];
  const baseShares = { spd: 30, greens: 20, cdu: 25, die_linke: 10, afd: 10, fdp: 5 };
  const transfer = (crises) => system.applyEconomicCrisisPollingTransfer(
    { ...baseShares }, ids, ["spd", "greens"], crises
  );
  const beforeGovernment = baseShares.spd + baseShares.greens;
  const standardShares = transfer(standardCrises);
  const standardGovernment = standardShares.spd + standardShares.greens;
  assert.ok(Math.abs((beforeGovernment - standardGovernment) - 9) < 0.0001,
    `${electionPath} adds a 3-point transfer for each active standard crisis`);
  assert.ok(Math.abs(Object.values(standardShares).reduce((sum, share) => sum + share, 0) - 100) < 0.0001,
    `${electionPath} keeps crisis polling transfers zero-sum`);
  assert.ok(standardShares.afd - baseShares.afd >
    Math.max(standardShares.cdu - baseShares.cdu, standardShares.die_linke - baseShares.die_linke,
      standardShares.fdp - baseShares.fdp),
  `${electionPath} weights economic crisis gains toward AfD`);
  assert.deepEqual(transfer(standardCrises), standardShares,
    `${electionPath} does not accumulate the same crisis effect on repeated polling calls`);

  const severeShares = transfer(severeCrises);
  assert.ok(Math.abs((beforeGovernment - severeShares.spd - severeShares.greens) - 15) < 0.0001,
    `${electionPath} adds the severe effect for each active crisis`);
  assert.ok(Math.abs(Object.values(severeShares).reduce((sum, share) => sum + share, 0) - 100) < 0.0001,
    `${electionPath} keeps severe crisis transfers zero-sum`);

  const qualities = {
    modern_scenario: 1,
    historical_mode: 0,
    year: 2024,
    month: 4,
    unemployed: 10,
    inflation: 6,
    economic_growth: -0.1,
    active_crises: [{ id: "covid19", expiresAt: 99999 }]
  };
  const synced = system.syncEconomicCrises(qualities);
  assert.equal(synced.length, 3, `${electionPath} syncs one crisis per economic factor`);
  assert.equal(qualities.active_crises.filter((crisis) => crisis.id === "covid19").length, 1,
    `${electionPath} preserves unrelated active crises`);
  qualities.unemployed = 7;
  qualities.inflation = 4;
  qualities.economic_growth = 1;
  assert.equal(system.syncEconomicCrises(qualities).length, 0,
    `${electionPath} removes economic crises after recovery below activation thresholds`);
  assert.ok(qualities.active_crises.some((crisis) => crisis.id === "covid19"),
    `${electionPath} keeps unrelated crises after economic recovery`);
}

const genericCrisisResponse = game.scenes.crisis_response;
assert.ok(genericCrisisResponse, "generic crisis response card is compiled");
const genericCrisisState = {
  modern_scenario: 1,
  historical_mode: 0,
  spd_in_government: 1,
  year: 2024,
  month: 4,
  active_crises: [{ id: "unhandled_crisis", expiresAt: 2024 * 12 + 4 }],
  crisis_card_cooldowns: {}
};
assert.equal(new Function("Q", genericCrisisResponse.chooseIf.$code)(genericCrisisState), true,
  "generic crisis response remains available for crises without a dedicated card");
const uniqueCardTexts = new Set();
const uniqueCardImages = new Set();
for (const { sceneId, crisisId, image, distinctText } of economicCards) {
  const scene = game.scenes[sceneId];
  assert.ok(scene && scene.tags.includes("crisis_deck"), `${sceneId} is included in Crisis Management`);
  assert.equal(scene.cardImage, image, `${sceneId} uses its matching crisis image`);
  assert.ok(fs.existsSync(`out/html/${image}`), `${sceneId} image exists in the generated bundle`);
  assert.ok(!uniqueCardImages.has(scene.cardImage), `${sceneId} uses a distinct crisis image`);
  uniqueCardImages.add(scene.cardImage);
  const cardText = (Array.isArray(scene.content) ? scene.content : [scene.content])
    .map((block) => typeof block === "string" ? block : block?.content || "")
    .join(" ");
  assert.ok(cardText.includes(distinctText), `${sceneId} has crisis-specific text`);
  assert.ok(!uniqueCardTexts.has(cardText), `${sceneId} text is unique`);
  uniqueCardTexts.add(cardText);

  const now = 2024 * 12 + 4;
  const qualities = {
    modern_scenario: 1,
    historical_mode: 0,
    spd_in_government: 1,
    year: 2024,
    month: 4,
    month_actions: 0,
    active_crises: [{ id: crisisId, expiresAt: now + 10 }],
    crisis_card_cooldowns: {}
  };
  assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), true,
    `${sceneId} is available while its economic crisis is active`);
  assert.equal(new Function("Q", genericCrisisResponse.chooseIf.$code)(qualities), false,
    `${sceneId} does not expose the generic crisis response card`);
  assert.equal(new Function("Q", crisisDeck.chooseIf.$code)(qualities), true,
    `${sceneId} makes the Crisis Management tab available`);
  const window = {
    electionSystem: {
      recordCrisisCardUse(state, month, cooldown) {
        state.crisis_card_last_action_month = month;
        state.crisis_card_cooldown_months = cooldown;
      }
    }
  };
  new Function("Q", "window", scene.onArrival[0].$code)(qualities, window);
  assert.equal(qualities.crisis_card_cooldowns[crisisId], now + 3,
    `${sceneId} sets a three-month cooldown when played`);
  assert.equal(qualities.crisis_card_cooldown_months, 3,
    `${sceneId} records a three-month crisis-card cooldown`);
  assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), false,
    `${sceneId} respects its cooldown in the month it is played`);
  assert.equal(new Function("Q", crisisDeck.chooseIf.$code)(qualities), false,
    `${sceneId} leaves no available crisis action during its cooldown`);
  for (const month of [5, 6]) {
    qualities.month = month;
    assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), false,
      `${sceneId} remains unavailable during cooldown month ${month}`);
    assert.equal(new Function("Q", crisisDeck.chooseIf.$code)(qualities), false,
      `${sceneId} keeps the deck unavailable during cooldown month ${month}`);
  }
  qualities.month = 7;
  assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), true,
    `${sceneId} becomes available after three months`);
  assert.equal(new Function("Q", crisisDeck.chooseIf.$code)(qualities), true,
    `${sceneId} reopens Crisis Management after three months`);
}

const otherCrisisCards = [
  ["crisis_response", "unhandled_crisis", "crisis_response"],
  ["crisis_brexit", "2020_brexit", "crisis_brexit"],
  ["crisis_ukraine", "ukraine_invasion", "crisis_ukraine"],
  ["crisis_gaza", "gaza_war", "crisis_gaza"],
  ["crisis_trump", "2017_trump_takes_office", "crisis_trump"],
  ["covid_response", "covid19", "covid_response"]
];
for (const [sceneId, crisisId, cooldownKey] of otherCrisisCards) {
  const scene = game.scenes[sceneId];
  assert.ok(scene && scene.tags.includes("crisis_deck"), `${sceneId} is included in Crisis Management`);
  const now = 2024 * 12 + 4;
  const qualities = {
    modern_scenario: 1,
    historical_mode: 0,
    spd_in_government: 1,
    year: 2024,
    month: 4,
    month_actions: 0,
    active_crises: [{ id: crisisId, expiresAt: now + 10 }],
    crisis_card_cooldowns: {}
  };
  assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), true,
    `${sceneId} is available while its crisis is active`);
  const window = {
    electionSystem: {
      recordCrisisCardUse(state, month, cooldown) {
        state.crisis_card_last_action_month = month;
        state.crisis_card_cooldown_months = cooldown;
      }
    }
  };
  new Function("Q", "window", scene.onArrival[0].$code)(qualities, window);
  assert.equal(qualities.crisis_card_cooldowns[cooldownKey], now + 3,
    `${sceneId} sets a three-month cooldown when played`);
  assert.equal(qualities.crisis_card_cooldown_months, 3,
    `${sceneId} records a three-month crisis-card cooldown`);
  for (const month of [5, 6]) {
    qualities.month = month;
    assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), false,
      `${sceneId} remains unavailable during cooldown month ${month}`);
  }
  qualities.month = 7;
  assert.equal(new Function("Q", scene.chooseIf.$code)(qualities), true,
    `${sceneId} becomes available after three months`);
}

console.log("Economic crisis thresholds, additive polling transfers, zero-sum totals, and crisis cards passed.");
