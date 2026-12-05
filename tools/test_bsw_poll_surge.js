const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const game = JSON.parse(fs.readFileSync("out/game.json", "utf8"));
const splitScene = game.scenes.bsw_split;
const surgeScene = game.scenes.bsw_poll_surge;
assert.ok(splitScene && surgeScene, "compiled BSW scenes are present");
const electionScene = game.scenes.modern_federal_election;
assert.ok(electionScene, "compiled Federal Election scene is present");
const electionTextExpression = electionScene.content.stateDependencies.find((dependency) =>
  dependency.fn && dependency.fn.$code.includes("Coalition options require")
);
assert.ok(electionTextExpression, "Federal Election coalition explanation is dynamic");
const electionText = new Function("Q", electionTextExpression.fn.$code);
const originalPartiesText = electionText({ parties: ["spd", "cdu", "csu", "fdp", "afd"] });
assert.doesNotMatch(originalPartiesText, /\b(?:BSW|UCD)\b/,
  "Federal Election text omits BSW and UCD before they exist");
const expandedPartiesText = electionText({ parties: ["spd", "ucd", "fdp", "afd", "bsw"] });
assert.match(expandedPartiesText, /\bUCD\b/);
assert.match(expandedPartiesText, /\bBSW\b/);
assert.doesNotMatch(expandedPartiesText, /\b(?:CDU|CSU)\b/,
  "Federal Election text reflects a unified UCD instead of obsolete CDU/CSU entries");
const relationsScene = game.scenes.inter_party_relationships;
const bswRelationsOption = relationsScene.options.find((option) => option.id === "@inter_party_relationships.bsw");
const bswRelationsScene = game.scenes["inter_party_relationships.bsw"];
assert.ok(bswRelationsOption && bswRelationsOption.viewIf && bswRelationsScene,
  "compiled relationship scene has a conditional BSW option");
const relationshipState = { resources: 1, bsw_split_happened: 0 };
assert.equal(new Function("Q", bswRelationsOption.viewIf.$code)(relationshipState), false,
  "BSW relationship option is hidden before the split");
relationshipState.bsw_split_happened = 1;
assert.equal(new Function("Q", bswRelationsOption.viewIf.$code)(relationshipState), true,
  "BSW relationship option appears after the split");
assert.equal(new Function("Q", bswRelationsScene.chooseIf.$code)(relationshipState), true,
  "BSW relationship choice is available when it exists and resources are available");

for (const [partyPath, electionPath] of [
  ["source/template/+parties.js", "source/template/+elections.js"],
  ["out/html/parties.js", "out/html/elections.js"]
]) {
  const context = {
    console,
    window: { modernParliament: { renderProjection() { return ""; } } }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(partyPath, "utf8"), context, { filename: partyPath });
  vm.runInContext(fs.readFileSync(electionPath, "utf8"), context, { filename: electionPath });

  const qualities = {
    modern_scenario: 1,
    historical_mode: 0,
    year: 2023,
    month: 7,
    time: 10,
    voting_age: 16,
    economic_growth: 2,
    inflation: 2,
    unemployed: 5,
    government_active: 1,
    spd_in_government: 1,
    government_parties: ["spd", "greens"],
    government_trust: 60,
    government_approval: 50,
    political_polarization: 25,
    pending_event_queue: ["bsw_split", "bsw_split", "bsw_poll_surge", "bsw_poll_surge", "other", "bsw_poll_surge"]
  };
  context.window.partySystem.initializePartyState(qualities);
  context.window.electionSystem.initializeScenario(qualities);
  qualities.government_active = 1;
  qualities.spd_in_government = 1;
  qualities.government_parties = ["spd", "greens"];

  const deterministicPollOptions = {
    excludeStreet: true,
    excludePollingTransition: true,
    excludeJiggle: true
  };
  const beforeSplit = context.window.electionSystem.voteShares(qualities, deterministicPollOptions);
  assert.equal(beforeSplit.bsw || 0, 0, `${electionPath} BSW is absent before its formation`);

  new Function("Q", "window", splitScene.onArrival[0].$code)(qualities, context.window);
  assert.equal(new Function("Q", splitScene.viewIf.$code)(qualities), false,
    `${electionPath} split cannot immediately reappear after it is completed`);
  assert.ok(!qualities.pending_event_queue.includes("bsw_split"),
    `${electionPath} split arrival drains duplicate queued copies`);
  const afterSplit = context.window.electionSystem.voteShares(qualities, deterministicPollOptions);
  assert.ok(afterSplit.bsw > 0, `${electionPath} split scene establishes initial BSW polling`);
  assert.equal(qualities.bsw_split_polling_seed_pending, 0,
    `${electionPath} split support is seeded once`);
  const splitTransfers = qualities.bsw_split_polling_transfers;
  assert.ok(splitTransfers, `${electionPath} records the split's demographic transfers`);
  const transferFor = (key) => splitTransfers[key] || {};
  for (const key of ["east_urban_age_20_39", "west_rural_age_20_39", "west_urban_age_60_79"]) {
    assert.ok(transferFor(key).bsw > 0, `${electionPath} sources BSW support from ${key}`);
    assert.ok(transferFor(key).die_linke < 0, `${electionPath} takes one-third of Die Linke support in ${key}`);
    assert.ok(transferFor(key).cdu < 0 || transferFor(key).csu < 0,
      `${electionPath} takes conservative support in ${key}`);
  }
  assert.equal(transferFor("west_urban_age_20_39").bsw || 0, 0,
    `${electionPath} does not source BSW polling from young western urban voters`);
  const seededPolling = qualities.demographic_segments.reduce((sum, segment) => {
    return sum + segment.weight * (Number(transferFor(segment.key).bsw) || 0);
  }, 0);
  assert.ok(Math.abs(afterSplit.bsw - seededPolling) < 0.01,
    `${electionPath} initial BSW share matches its zero-sum demographic transfers`);
  assert.ok(Math.abs(Object.values(afterSplit).reduce((sum, share) => sum + share, 0) - 100) < 0.01,
    `${electionPath} split preserves 100% total polling`);

  qualities.month = 8;
  qualities.time++;
  const beforeSurge = context.window.electionSystem.voteShares(qualities, deterministicPollOptions);
  qualities.month = 9;
  qualities.time = qualities.bsw_split_time + 2;
  assert.equal(new Function("Q", surgeScene.viewIf.$code)(qualities), true,
    `${electionPath} surge becomes available after the split`);
  new Function("Q", "window", surgeScene.onArrival[0].$code)(qualities, context.window);

  const afterSurge = context.window.electionSystem.voteShares(qualities, deterministicPollOptions);
  assert.ok(Math.abs((afterSurge.bsw - beforeSurge.bsw) - 7) < 0.01,
    `${electionPath} surge adds seven percentage points to BSW polling`);
  assert.ok(Math.abs(Object.values(afterSurge).reduce((sum, share) => sum + share, 0) - 100) < 0.01,
    `${electionPath} surge preserves 100% total polling`);
  assert.equal(qualities.bsw_polling_rise_done, 1, `${electionPath} arrival marks the surge complete`);
  assert.deepEqual(qualities.pending_event_queue, ["other"],
    `${electionPath} arrival clears every queued copy`);

  const pollTab = context.window.electionSystem.renderPolls(qualities);
  assert.match(pollTab, /data-party-id="bsw"/i, `${electionPath} poll tab includes the BSW row`);
  assert.match(pollTab, new RegExp(`BSW[\\s\\S]{0,100}${afterSurge.bsw.toFixed(1)}%`),
    `${electionPath} poll tab displays the BSW surge share`);

  qualities.month = 10;
  qualities.time++;
  const followingMonth = context.window.electionSystem.voteShares(qualities, deterministicPollOptions);
  assert.ok(Math.abs(followingMonth.bsw - afterSurge.bsw) < 0.01,
    `${electionPath} the seven-point surge does not accumulate again next month`);
}

console.log("BSW split and surge raise polling and appear in the poll tab for template and compiled scripts.");
