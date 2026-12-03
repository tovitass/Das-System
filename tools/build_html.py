#!/usr/bin/env python3
"""Build the Dendry HTML project, then copy the game's runtime assets."""
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out" / "html"
SCENES = ROOT / "source" / "scenes"


def write_scene_source_paths():
    paths = {}
    for path in sorted(SCENES.rglob("*.scene.dry")):
        scene_id = path.name[:-len(".scene.dry")]
        if scene_id in paths:
            raise ValueError(f"Duplicate scene source ID {scene_id!r}: {path}")
        paths[scene_id] = path.relative_to(ROOT).as_posix()
    (OUT / "scene-source-paths.js").write_text(
        "window.sceneSourcePaths = " + json.dumps(paths, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )


def main():
    subprocess.run(["python3", "tools/update_last_update.py"], cwd=ROOT, check=True)
    subprocess.run(
        ["node", "./node_modules/dendrynexus/lib/cli/main.js", "make-html", "--pretty", "--template", "./source/template", "--overwrite"],
        cwd=ROOT,
        check=True,
    )
    bundle = OUT / "core.js"
    bundle.write_text(
        "\n".join(line.rstrip() for line in bundle.read_text(encoding="utf-8").splitlines()) + "\n",
        encoding="utf-8",
    )
    for filename in (
        "d3.v7.min.js", "d3-linegraph.js", "parties.js", "elections.js", "parliament.js"
    ):
        shutil.copy2(ROOT / filename, OUT / filename)
    for dirname in ("img", "music"):
        shutil.copytree(ROOT / dirname, OUT / dirname, dirs_exist_ok=True)
    write_scene_source_paths()

    # Keep the project root as the normal entry point, but serve the exact
    # DendryNexus build generated under out/html.
    for item in OUT.iterdir():
        destination = ROOT / item.name
        if item.is_dir():
            shutil.copytree(item, destination, dirs_exist_ok=True)
        else:
            shutil.copy2(item, destination)


if __name__ == "__main__":
    main()
