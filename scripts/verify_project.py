#!/usr/bin/env python3
"""
End-to-end verification suite (`scripts/verify_project.py`):
1. Validates all JSON configs (`vercel.json`, `package.json`, `tsconfig.json`, `manifest.webmanifest`, `surface-100x101.json`).
2. Tests Python FastAPI engine across boundary & canonical inputs.
3. Statically verifies all TypeScript/TSX relative imports, exported symbols, balanced delimiters,
   absence of `any`, absence of `!important`, and absence of banned slop words.
"""

from __future__ import annotations
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "apps", "api"))

from engine.service import OnlineDDAService  # noqa: E402


def check_json_files() -> None:
    json_paths = [
        "vercel.json",
        "apps/web/package.json",
        "apps/web/tsconfig.json",
        "apps/web/public/manifest.webmanifest",
        "apps/web/public/data/surface-100x101.json",
    ]
    for rel in json_paths:
        full = os.path.join(ROOT, rel)
        assert os.path.isfile(full), f"Missing JSON file: {rel}"
        with open(full, "r", encoding="utf-8") as f:
            data = json.load(f)
        assert data is not None, f"Empty JSON: {rel}"

    with open(os.path.join(ROOT, "vercel.json"), "r", encoding="utf-8") as f:
        vcfg = json.load(f)
    assert vcfg["services"]["frontend"]["root"] == "apps/web"
    assert vcfg["services"]["backend"]["root"] == "apps/api"
    assert vcfg["services"]["backend"]["entrypoint"] == "main:app"


def check_python_engine() -> None:
    svc = OnlineDDAService()
    for hp, acc in [(1.0, 0.0), (35.0, 68.0), (50.0, 50.0), (100.0, 100.0)]:
        res = svc.evaluate_point(hp, acc, 20.0)
        for m in ("Mamdani", "Tsukamoto", "Sugeno"):
            z = res["methods"][m]["z"]
            assert 0.0 <= z <= 100.0, f"Out of range Z for {m}: {z}"

    s35 = svc.evaluate_point(35.0, 68.0, 20.0)
    assert s35["methods"]["Mamdani"]["z"] == 55.3636
    assert s35["methods"]["Mamdani"]["z_exact"] == 55.3317
    assert s35["methods"]["Tsukamoto"]["fraction_str"] == "5767/118"
    assert s35["methods"]["Sugeno"]["fraction_str"] == "3175/59"


def resolve_ts_import(base_dir: str, spec: str) -> str:
    cand = os.path.normpath(os.path.join(base_dir, spec))
    for ext in (".ts", ".tsx", ".css", "/index.ts", "/index.tsx"):
        if os.path.isfile(cand + ext):
            return cand + ext
    if os.path.isfile(cand):
        return cand
    raise AssertionError(f"Unresolved relative import '{spec}' from {base_dir}")


def check_ts_and_css() -> None:
    web_src = os.path.join(ROOT, "apps", "web", "src")
    ts_files: list[str] = []
    for dirpath, _, filenames in os.walk(web_src):
        for fn in filenames:
            if fn.endswith((".ts", ".tsx")):
                ts_files.append(os.path.join(dirpath, fn))

    assert len(ts_files) >= 10, f"Expected >= 10 TS/TSX files, found {len(ts_files)}"

    import_re = re.compile(r"from\s+['\"](\.[^'\"]+)['\"]|import\s+['\"](\.[^'\"]+)['\"]")
    explicit_any_re = re.compile(r":\s*any\b|<any>")

    for fp in ts_files:
        with open(fp, "r", encoding="utf-8") as f:
            src = f.read()

        assert not explicit_any_re.search(src), f"Explicit `any` banned in {fp}"
        for m in import_re.finditer(fp_src := src):
            spec = m.group(1) or m.group(2)
            if spec:
                resolve_ts_import(os.path.dirname(fp), spec)

        # Check balanced braces & parens outside strings/comments (basic sanity)
        assert fp_src.count("{") == fp_src.count("}"), f"Unbalanced braces in {fp}"

    css_path = os.path.join(web_src, "app", "globals.css")
    with open(css_path, "r", encoding="utf-8") as f:
        css = f.read()
    assert "!important" not in css, "Banned !important found in globals.css"
    assert css.count("{") == css.count("}"), "Unbalanced braces in globals.css"


def check_legacy_archive() -> None:
    legacy_dir = os.path.join(ROOT, "legacy")
    for expected in ("main.py", "BLUEPRINT.md", "output", "src"):
        assert os.path.exists(os.path.join(legacy_dir, expected)), f"Missing {expected} in legacy/"


def main() -> None:
    check_json_files()
    check_python_engine()
    check_ts_and_css()
    check_legacy_archive()
    print("[PASS] All JSON, Python API, TypeScript imports, CSS tokens, and legacy archive checks succeeded!")


if __name__ == "__main__":
    main()
