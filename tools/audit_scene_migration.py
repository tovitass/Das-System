#!/usr/bin/env python3
"""Compare the compiled Dendry game with its imported source baseline."""
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
compiled_path = ROOT / "out" / "game.json"
if not compiled_path.exists():
    raise SystemExit("Missing out/game.json; run npm run compile first.")
current = json.loads(compiled_path.read_text(encoding="utf-8"))["scenes"]
baseline_path = ROOT / "docs" / "migration" / "source-baseline-game.json"
if not baseline_path.exists():
    raise SystemExit("Missing docs/migration/source-baseline-game.json.")
baseline = json.loads(baseline_path.read_text(encoding="utf-8"))["scenes"]
reference_path = ROOT / "docs" / "migration" / "reference-scene-ids.json"
if not reference_path.exists():
    raise SystemExit("Missing docs/migration/reference-scene-ids.json.")
reference = set(json.loads(reference_path.read_text(encoding="utf-8"))["reference_scene_ids"])
intentionally_removed = {
    "kellogg_briand", "kellogg_briand.not_enough",
    "kellogg_briand.sign_treaty", "kellogg_briand.step_forward",
    "panzerkreuzer", "panzerkreuzer.abstain", "panzerkreuzer.braun",
    "panzerkreuzer.muller", "panzerkreuzer.vote_no",
    "panzerkreuzer.vote_no_chancellor", "panzerkreuzer.vote_no_pass",
    "panzerkreuzer.vote_yes",
}
missing_reference = reference - current.keys()
unexpected_missing = missing_reference - intentionally_removed
still_present = intentionally_removed & current.keys()

same = sorted(scene_id for scene_id in current.keys() & baseline.keys()
              if current[scene_id] == baseline[scene_id])
changed = sorted(scene_id for scene_id in current.keys() & baseline.keys()
                 if current[scene_id] != baseline[scene_id])
current_only = sorted(current.keys() - baseline.keys())
baseline_only = sorted(baseline.keys() - current.keys())

def grouped(ids):
    groups = defaultdict(list)
    for scene_id in ids:
        groups[scene_id.split(".", 1)[0]].append(scene_id)
    return {key: value for key, value in sorted(groups.items())}

report = {
    "compiled_source_scene_count": len(current),
    "source_baseline_scene_count": len(baseline),
    "reference_scene_count": len(reference),
    "missing_reference_scene_count": len(missing_reference),
    "unexpected_missing_reference_scenes": sorted(unexpected_missing),
    "intentionally_removed_scenes_still_present": sorted(still_present),
    "source_only_scene_count": len(current.keys() - reference),
    "identical_scene_count": len(same),
    "changed_scene_count": len(changed),
    "current_only_scene_count": len(current_only),
    "baseline_only_scene_count": len(baseline_only),
    "identical_scenes": same,
    "changed_scenes": changed,
    "current_only_scenes_by_group": grouped(current_only),
    "baseline_only_scenes_by_group": grouped(baseline_only),
}

destination = ROOT / "docs" / "migration" / "scene-inventory.json"
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                       encoding="utf-8")
print(f"Wrote {destination.relative_to(ROOT)}")
print("Compiled source: {compiled_source_scene_count}; baseline: {source_baseline_scene_count}; "
      "identical: {identical_scene_count}; changed: {changed_scene_count}; "
      "current-only: {current_only_scene_count}; baseline-only: {baseline_only_scene_count}".format(**report))
print("Reference IDs: {reference_scene_count}; missing: {missing_reference_scene_count}; "
      "source-only: {source_only_scene_count}".format(**report))
if unexpected_missing or still_present:
    if unexpected_missing:
        print("Unexpectedly missing reference scenes: " + ", ".join(sorted(unexpected_missing)))
    if still_present:
        print("Intentionally removed scenes still present: " + ", ".join(sorted(still_present)))
    raise SystemExit(1)
