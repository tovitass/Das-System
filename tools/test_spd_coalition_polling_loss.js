const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const pollingOptions = {
  excludeStreet: true,
  excludePollingTransition: true,
  excludeJiggle: true
};

for (const [partyPath, electionPath] of [
  ["source/template/+parties.js", "source/template/+elections.js"],
  ["out/html/parties.js", "out/html/elections.js"]
]) {
  const randomValues = [];
  const context = { console, randomValues, randomCalls: 0, window: {} };
  vm.createContext(context);
  vm.runInContext("Math.random = function() { randomCalls++; return randomValues.shift() ?? 0.99; };", context);
  vm.runInContext(fs.readFileSync(partyPath, "utf8"), context, { filename: partyPath });
  vm.runInContext(fs.readFileSync(electionPath, "utf8"), context, { filename: electionPath });

  const system = context.window.electionSystem;
  const qualities = {
    modern_scenario: 1,
    historical_mode: 0,
    year: 2024,
    month: 4,
    unemployed: 5,
    inflation: 2,
    economic_growth: 2,
    government_active: 1,
    spd_in_government: 1,
    government_parties: ["spd", "greens"],
    government_trust: 60,
    government_approval: 50,
    political_polarization: 25
  };
  context.window.partySystem.initializePartyState(qualities);
  system.initializeScenario(qualities);
  qualities.government_active = 1;
  qualities.spd_in_government = 1;
  qualities.government_parties = ["spd", "greens"];
  delete qualities.spd_coalition_polling_losses;

  const baseline = system.voteShares(qualities, pollingOptions);
  delete qualities.spd_coalition_polling_losses;
  context.randomValues.push(0.2, 0.3, 0.45, 0.6, 0.75);
  context.randomCalls = 0;
  qualities.government_parties = ["spd", "fdp"];
  const firstCoalitionMonth = system.voteShares(qualities, pollingOptions);
  assert.ok(Math.abs((baseline.spd - firstCoalitionMonth.spd) - 1) < 0.001,
    `${electionPath} applies a one-point national loss on the 40% outcome`);
  assert.ok(Math.abs(Object.values(firstCoalitionMonth).reduce((sum, share) => sum + share, 0) - 100) < 0.001,
    `${electionPath} keeps coalition polling loss zero-sum`);
  assert.equal(qualities.spd_coalition_polling_losses[0].amount, 1);
  assert.ok(qualities.spd_coalition_polling_losses[0].demographic,
    `${electionPath} records the selected demographic`);
  const callsAfterFirstPoll = context.randomCalls;
  const repeatedPoll = system.voteShares(qualities, pollingOptions);
  assert.deepEqual(repeatedPoll, firstCoalitionMonth,
    `${electionPath} does not reroll or accumulate a loss on repeated polling reads`);
  assert.equal(context.randomCalls, callsAfterFirstPoll);

  qualities.month = 5;
  const secondCoalitionMonth = system.voteShares(qualities, pollingOptions);
  assert.ok(Math.abs((firstCoalitionMonth.spd - secondCoalitionMonth.spd) - 2) < 0.001,
    `${electionPath} applies the two-point loss on the 10% outcome`);
  assert.equal(qualities.spd_coalition_polling_losses[1].amount, 2);
  assert.ok(Math.abs(Object.values(secondCoalitionMonth).reduce((sum, share) => sum + share, 0) - 100) < 0.001);

  qualities.month = 6;
  qualities.government_parties = ["spd"];
  qualities.government_toleration_parties = ["fdp"];
  const beforeToleratedMonth = system.voteShares(qualities, pollingOptions);
  assert.equal(qualities.spd_coalition_polling_losses.length, 2,
    `${electionPath} does not treat FDP toleration as a coalition`);
  assert.equal(context.randomCalls, 4,
    `${electionPath} only draws a monthly outcome and demographic when a qualifying coalition exists`);
  assert.ok(beforeToleratedMonth.spd < baseline.spd,
    `${electionPath} preserves prior coalition losses after leaving the coalition`);

  qualities.month = 7;
  qualities.government_parties = ["spd", "cdu"];
  const beforeNoLossMonth = system.voteShares(qualities, pollingOptions);
  assert.equal(qualities.spd_coalition_polling_losses[2].amount, 0,
    `${electionPath} supports the 50% no-loss outcome`);
  assert.equal(context.randomCalls, 5,
    `${electionPath} does not select a demographic for a no-loss outcome`);
  assert.deepEqual(system.voteShares(qualities, pollingOptions), beforeNoLossMonth,
    `${electionPath} keeps the no-loss outcome stable throughout the month`);
}

console.log("SPD coalition polling losses are monthly, zero-sum, persistent, and demographic-specific.");
