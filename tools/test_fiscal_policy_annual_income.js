const assert = require("node:assert/strict");
const game = require("../out/game.json");

const policies = [
  ["cut_overall", -2],
  ["cut_poor", -1],
  ["cut_rich", -1],
  ["raise_overall", 2],
  ["raise_poor", 1],
  ["raise_rich", 2],
  ["raise_tariffs", 2],
  ["lower_tariffs", -1]
];

for (const [policy, incomeChange] of policies) {
  const scene = game.scenes[`fiscal_policy.${policy}`];
  assert.ok(scene, `${policy} Finance option is compiled`);
  assert.match(scene.subtitle, /Annual budget income/,
    `${policy} describes its annual budget effect`);

  const state = {
    budget: 12,
    annual_budget_income: 8,
    upper_tax_rates: 0,
    lower_tax_rates: 0,
    tariffs: 0,
    in_grand_coalition: 0,
    capital_strike_progress: 0
  };
  new Function("Q", scene.onArrival[0].$code)(state);
  assert.equal(state.budget, 12, `${policy} does not change current budget immediately`);
  assert.equal(state.annual_budget_income, 8 + incomeChange,
    `${policy} changes annual budget income`);
}

console.log("Finance options change annual budget income without an immediate budget grant.");
