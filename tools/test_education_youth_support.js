const assert = require("node:assert/strict");
const fs = require("node:fs");

const game = JSON.parse(fs.readFileSync("out/game.json", "utf8"));
const educationActions = [
  "public_schools",
  "public_hs",
  "school_boards",
  "dem_major",
  "dem_minor",
  "vocational",
  "vocational_major",
  "vocational_minor",
  "human_major",
  "human_minor",
  "science_major",
  "science_minor",
  "trad_major",
  "trad_minor"
];

for (const action of educationActions) {
  const scene = game.scenes[`education_science.${action}`];
  assert.ok(scene && scene.onArrival && scene.onArrival[0],
    `${action} is available in the compiled education scene`);
  const qualities = {
    age_16_19_spd: 0,
    age_20_39_spd: 0,
    age_40_59_spd: 2,
    budget: 10
  };
  new Function("Q", scene.onArrival[0].$code)(qualities);
  assert.ok(qualities.age_16_19_spd > 0,
    `${action} improves SPD support among 16-19-year-olds`);
  assert.ok(qualities.age_20_39_spd > 0,
    `${action} improves SPD support among 20-39-year-olds`);
  assert.equal(qualities.age_40_59_spd, 2,
    `${action} targets youth rather than older age groups`);
}

const researchAction = game.scenes["education_science.kwg"];
const researchQualities = { age_16_19_spd: 0, age_20_39_spd: 0, budget: 10 };
new Function("Q", researchAction.onArrival[0].$code)(researchQualities);
assert.equal(researchQualities.age_16_19_spd, 0,
  "research-only funding does not receive the education policy polling effect");
assert.equal(researchQualities.age_20_39_spd, 0,
  "research-only funding does not receive the education policy polling effect");

const cutAction = game.scenes["education_science.cut_funding"];
const cutQualities = {
  age_16_19_spd: 1,
  age_20_39_spd: 1,
  science_funding: 1,
  budget: 0
};
new Function("Q", cutAction.onArrival[0].$code)(cutQualities);
assert.ok(cutQualities.age_16_19_spd < 1,
  "cutting education and research funding reduces youth support");
assert.ok(cutQualities.age_20_39_spd < 1,
  "funding cuts also reduce young-adult support");

console.log("Education policies boost youth SPD support; research-only funding does not.");
