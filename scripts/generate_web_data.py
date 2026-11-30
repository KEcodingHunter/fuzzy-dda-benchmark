#!/usr/bin/env python3
"""
Generates compact static JSON (`apps/web/public/data/surface-100x101.json`)
from the authentic Python fuzzy engine so the 2D Heatmap & 3D Surface Explorer
render all 10,100 points in < 15 ms on mobile and desktop without taxing server CPU.
Also runs self-checks on `apps/api/engine/service.py`.
"""

from __future__ import annotations
import json
import os
import sys
from typing import Any, Dict, List
import numpy as np

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT_DIR, "apps", "api")
sys.path.insert(0, API_DIR)

from engine.fuzzy_engine import MamdaniFIS, SugenoFIS, TelemetryFuzzifier, TsukamotoFIS  # noqa: E402
from engine.service import OnlineDDAService  # noqa: E402

SCENARIOS_15 = [
    ("S01", "Near Defeat", 10.0, 15.0),
    ("S02", "Desperate Survival", 20.0, 28.0),
    ("S03", "Struggling Novice", 28.0, 32.0),
    ("S04", "Pressured Fighter", 35.0, 68.0),
    ("S05", "Glass Cannon", 18.0, 85.0),
    ("S06", "High-Risk Sharpshooter", 32.0, 76.0),
    ("S07", "Cautious Defender", 45.0, 22.0),
    ("S08", "Balanced Flow", 50.0, 50.0),
    ("S09", "Steady Competent", 55.0, 65.0),
    ("S10", "Skilled Aggressor", 48.0, 82.0),
    ("S11", "Tank / Low Aim", 85.0, 18.0),
    ("S12", "Resilient Bruiser", 72.0, 35.0),
    ("S13", "Advancing Veteran", 76.0, 64.0),
    ("S14", "Dominating Veteran", 85.0, 85.0),
    ("S15", "Peak Mastery", 95.0, 96.0),
]


def compute_method_grid_stats(name: str, mat: np.ndarray) -> Dict[str, Any]:
    flat = mat.ravel()
    n_pts = int(flat.size)
    dx1 = np.abs(np.diff(mat, axis=0))
    dx2 = np.abs(np.diff(mat, axis=1))
    all_d = np.concatenate([dx1.ravel(), dx2.ravel()])
    n_tr = int(all_d.size)

    c_easy = int(np.sum(flat < 45.0))
    c_flow = int(np.sum((flat >= 45.0) & (flat <= 55.0)))
    c_hard = int(np.sum(flat > 55.0))
    assert c_easy + c_flow + c_hard == n_pts

    dmg = 20.0 * (0.5 + flat / 100.0)
    smooth_le1 = float(np.sum(all_d <= 1.0) / n_tr * 100.0)
    spike_gt3 = float(np.sum(all_d > 3.0) / n_tr * 100.0)

    return {
        "name": name,
        "mean_z": round(float(np.mean(flat)), 4),
        "median_z": round(float(np.median(flat)), 4),
        "q1_z": round(float(np.percentile(flat, 25)), 4),
        "q3_z": round(float(np.percentile(flat, 75)), 4),
        "min_z": round(float(np.min(flat)), 4),
        "max_z": round(float(np.max(flat)), 4),
        "std_z": round(float(np.std(flat)), 4),
        "mean_dmg": round(float(np.mean(dmg)), 2),
        "zones": {
            "easy_count": c_easy,
            "easy_pct": round(c_easy / n_pts * 100.0, 2),
            "flow_count": c_flow,
            "flow_pct": round(c_flow / n_pts * 100.0, 2),
            "hard_count": c_hard,
            "hard_pct": round(c_hard / n_pts * 100.0, 2),
        },
        "smoothness": {
            "transitions_total": n_tr,
            "transitions_x1": int(dx1.size),
            "transitions_x2": int(dx2.size),
            "mean_grad_x1": round(float(np.mean(dx1)), 4),
            "mean_grad_x2": round(float(np.mean(dx2)), 4),
            "mean_gradient": round(float(np.mean(all_d)), 4),
            "max_step_jump": round(float(np.max(all_d)), 4),
            "std_gradient": round(float(np.std(all_d)), 4),
            "smooth_le1_pct": round(smooth_le1, 2),
            "spike_gt3_pct": round(spike_gt3, 2),
        },
    }


def main() -> None:
    svc = OnlineDDAService()

    # Self-check canonical sample (35, 68)
    pt = svc.evaluate_point(35.0, 68.0, 20.0)
    assert pt["methods"]["Mamdani"]["z"] == 55.3636, pt["methods"]["Mamdani"]["z"]
    assert pt["methods"]["Tsukamoto"]["fraction_str"] == "5767/118"
    assert pt["methods"]["Sugeno"]["fraction_str"] == "3175/59"

    sl = svc.evaluate_slice(35.0)
    assert len(sl["slice_x2"]["axis"]) == 101
    assert len(sl["diagonal"]["axis"]) == 100

    wv = svc.simulate_waves(mode="preset_8")
    assert wv["count"] == 8
    rw = svc.simulate_waves(mode="random_walk", seed=42, ticks=80)
    assert rw["count"] == 80

    # Compute 100 x 101 grid (HP: 1..100, Acc: 0..100)
    mamdani = MamdaniFIS(step_dz=0.5)
    tsukamoto = TsukamotoFIS()
    sugeno = SugenoFIS()

    hp_axis = list(range(1, 101))
    acc_axis = list(range(0, 101))
    zm = np.zeros((100, 101), dtype=np.float64)
    zt = np.zeros((100, 101), dtype=np.float64)
    zs = np.zeros((100, 101), dtype=np.float64)

    for i, hp in enumerate(hp_axis):
        fh = float(hp)
        for j, acc in enumerate(acc_axis):
            fa = float(acc)
            zm[i, j] = mamdani.infer(fh, fa)
            zt[i, j] = tsukamoto.infer(fh, fa)
            zs[i, j] = sugeno.infer(fh, fa)

    assert zm.shape == (100, 101) and np.all(np.isfinite(zm))

    scenarios_out: List[Dict[str, Any]] = []
    for sid, label, hp_v, acc_v in SCENARIOS_15:
        vm = mamdani.infer(hp_v, acc_v)
        vt = tsukamoto.infer(hp_v, acc_v)
        vs = sugeno.infer(hp_v, acc_v)
        scenarios_out.append({
            "id": sid,
            "label": label,
            "hp": hp_v,
            "acc": acc_v,
            "z_mamdani": round(vm, 4),
            "z_tsukamoto": round(vt, 4),
            "z_sugeno": round(vs, 4),
            "dmg_mamdani": round(TelemetryFuzzifier.compute_enemy_damage(vm), 2),
            "dmg_tsukamoto": round(TelemetryFuzzifier.compute_enemy_damage(vt), 2),
            "dmg_sugeno": round(TelemetryFuzzifier.compute_enemy_damage(vs), 2),
        })

    payload = {
        "grid": {
            "rows": 100,
            "cols": 101,
            "points": 10100,
            "transitions": 19999,
            "hp_min": 1,
            "hp_max": 100,
            "acc_min": 0,
            "acc_max": 100,
        },
        "stats": {
            "Mamdani": compute_method_grid_stats("Fuzzy Mamdani", zm),
            "Tsukamoto": compute_method_grid_stats("Fuzzy Tsukamoto", zt),
            "Sugeno": compute_method_grid_stats("Fuzzy Sugeno Orde-Nol", zs),
        },
        "surfaces": {
            "Mamdani": [[round(float(val), 2) for val in row] for row in zm],
            "Tsukamoto": [[round(float(val), 2) for val in row] for row in zt],
            "Sugeno": [[round(float(val), 2) for val in row] for row in zs],
        },
        "scenarios": scenarios_out,
    }

    out_path = os.path.join(ROOT_DIR, "apps", "web", "public", "data", "surface-100x101.json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[OK] Generated {out_path} ({size_kb:.1f} KB) | All API service assertions PASSED!")


if __name__ == "__main__":
    main()
