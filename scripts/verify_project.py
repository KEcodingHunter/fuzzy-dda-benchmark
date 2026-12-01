#!/usr/bin/env python3
"""
End-to-end verification suite (`scripts/verify_project.py`):
1. Validates all JSON configs (`vercel.json`, `package.json`, `tsconfig.json`, `manifest.webmanifest`, `surface-100x101.json`).
2. Tests Python FastAPI engine across boundary & canonical inputs.
3. Statically verifies all TypeScript/TSX relative imports, balanced braces, GSAP usage,
   absence of `any`, absence of `!important`, absence of banned anti-pattern borders/gradient text,
   and WCAG AA (>= 4.5:1) contrast compliance for Dark and Light themes.
"""

from __future__ import annotations
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "apps", "api"))

from engine.service import OnlineDDAService  # noqa: E402


def hex_to_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def rel_lum(rgb: tuple[float, float, float]) -> float:
    def ch(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (ch(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(h1: str, h2: str) -> float:
    l1, l2 = rel_lum(hex_to_rgb(h1)), rel_lum(hex_to_rgb(h2))
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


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

    with open(os.path.join(ROOT, "apps/web/package.json"), "r", encoding="utf-8") as f:
        pkg = json.load(f)
    deps = pkg.get("dependencies", {})
    assert "gsap" in deps, "Expected `gsap` dependency in apps/web/package.json"
    assert "@gsap/react" in deps, "Expected `@gsap/react` dependency in apps/web/package.json"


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


def check_css_tokens_and_contrast(css: str) -> None:
    assert "!important" not in css, "Banned !important found in globals.css"
    assert css.count("{") == css.count("}"), "Unbalanced braces in globals.css"

    dark_block_m = re.search(r"html\[data-theme='dark'\]\s*\{(.*?)\}", css, re.S)
    light_block_m = re.search(r"html\[data-theme='light'\]\s*\{(.*?)\}", css, re.S)
    assert dark_block_m and light_block_m, "Missing dark or light theme blocks in globals.css"

    token_re = re.compile(r"--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;")
    for label, block in (("dark", dark_block_m.group(1)), ("light", light_block_m.group(1))):
        tokens = dict(token_re.findall(block))
        pairs = [
            ("ink-primary", "bg-panel"),
            ("ink-secondary", "bg-panel"),
            ("ink-muted", "bg-panel"),
            ("ink-primary", "bg-recess"),
            ("ink-muted", "bg-recess"),
            ("ink-muted", "bg-elevated"),
            ("accent-ink", "accent-action"),
            ("method-mamdani", "bg-panel"),
            ("method-tsukamoto", "bg-panel"),
            ("method-sugeno", "bg-panel"),
            ("method-mamdani", "bg-recess"),
            ("method-tsukamoto", "bg-recess"),
            ("method-sugeno", "bg-recess"),
            ("zone-easy", "bg-panel"),
            ("zone-flow", "bg-panel"),
            ("zone-hard", "bg-panel"),
        ]
        for fg, bg in pairs:
            assert fg in tokens and bg in tokens, f"Missing token {fg} or {bg} in {label}"
            ratio = contrast_ratio(tokens[fg], tokens[bg])
            assert ratio >= 4.5, f"WCAG AA contrast fail ({label}): {fg} on {bg} = {ratio:.2f}:1"


def check_ts_and_css() -> None:
    web_src = os.path.join(ROOT, "apps", "web", "src")
    ts_files: list[str] = []
    for dirpath, _, filenames in os.walk(web_src):
        for fn in filenames:
            if fn.endswith((".ts", ".tsx")):
                ts_files.append(os.path.join(dirpath, fn))

    assert len(ts_files) >= 12, f"Expected >= 12 TS/TSX files, found {len(ts_files)}"

    import_re = re.compile(r"from\s+['\"](\.[^'\"]+)['\"]|import\s+['\"](\.[^'\"]+)['\"]")
    explicit_any_re = re.compile(r":\s*any\b|<any>")
    banned_patterns = [
        ("border-t-[3px]", "Banned one-sided accent card stripe"),
        ("border-l-4", "Banned one-sided accent card stripe"),
        ("bg-clip-text", "Banned gradient text cliché"),
    ]

    gsap_files = 0
    for fp in ts_files:
        with open(fp, "r", encoding="utf-8") as f:
            src = f.read()

        assert not explicit_any_re.search(src), f"Explicit `any` banned in {fp}"
        for pat, msg in banned_patterns:
            assert pat not in src, f"{msg} found in {fp}"

        if "from 'gsap'" in src:
            gsap_files += 1
            assert src.lstrip().startswith("'use client'"), f"GSAP file must be 'use client': {fp}"
            assert "prefers-reduced-motion" in src, f"Missing prefers-reduced-motion guard in {fp}"

        for m in import_re.finditer(src):
            spec = m.group(1) or m.group(2)
            if spec:
                resolve_ts_import(os.path.dirname(fp), spec)

        assert src.count("{") == src.count("}"), f"Unbalanced braces in {fp}"

    assert gsap_files >= 6, f"Expected >= 6 GSAP-animated client modules, found {gsap_files}"

    css_path = os.path.join(web_src, "app", "globals.css")
    with open(css_path, "r", encoding="utf-8") as f:
        css = f.read()
    check_css_tokens_and_contrast(css)


def check_legacy_archive() -> None:
    legacy_dir = os.path.join(ROOT, "legacy")
    for expected in ("main.py", "BLUEPRINT.md", "output", "src"):
        assert os.path.exists(os.path.join(legacy_dir, expected)), f"Missing {expected} in legacy/"


def main() -> None:
    check_json_files()
    check_python_engine()
    check_ts_and_css()
    check_legacy_archive()
    print("[PASS] All JSON, Python API, GSAP hygiene, WCAG AA contrast, TS imports, and legacy checks succeeded!")


if __name__ == "__main__":
    main()
