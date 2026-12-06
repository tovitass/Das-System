const assert = require("node:assert/strict");
const fs = require("node:fs");

const game = JSON.parse(fs.readFileSync("out/game.json", "utf8"));
const eventIds = [
  "pragmatists_resignation",
  "reformists_resignation",
  "demsocs_defection"
];

for (const eventId of eventIds) {
  const scene = game.scenes[eventId];
  assert.ok(scene, `compiled ${eventId} scene is present`);
  const qualities = {
    pending_event_queue: [eventId, "another_event", eventId],
    pragmatists_dissent: 100,
    reformists_dissent: 100,
    demsocs_dissent: 100,
    pragmatists_strength: 34,
    reformists_strength: 33,
    demsocs_strength: 33
  };
  const window = {
    partySystem: {
      removeFactionStrength() {},
      dismissFactionAdvisors() {},
      refreshFactionDissent() {}
    },
    electionSystem: {
      voteShares() {
        return { spd: 40 };
      },
      scheduleEarlyElection() {}
    }
  };

  new Function("Q", "window", scene.onArrival[0].$code)(qualities, window);

  assert.deepEqual(qualities.pending_event_queue, ["another_event"],
    `${eventId} removes all copies of itself while preserving other queued events`);
  assert.equal(new Function("Q", scene.viewIf.$code)(qualities), false,
    `${eventId} is no longer eligible after arrival`);
}

console.log("Faction resignation and defection events drain their queue entries.");
