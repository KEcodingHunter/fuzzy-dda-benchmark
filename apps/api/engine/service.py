"""
Stateless Fuzzy DDA Computation Service (`apps/api/engine/service.py`).
Wraps the protected mathematical core in `fuzzy_engine.py` for online HTTP APIs
without filesystem side effects or heavy plotting dependencies.
"""

from __future__ import annotations
import time
from typing import Any, Dict, List, Optional, Tuple
import numpy as np

from .fuzzy_engine import MamdaniFIS, SugenoFIS, TelemetryFuzzifier, TsukamotoFIS


def classify_zone(z: float) -> str:
    if z < 45.0:
        return "Dipermudah"
    if z <= 55.0:
        return "Seimbang"
    return "Dipersulit"


DEFAULT_COMBAT_WAVES: List[Tuple[str, float, float]] = [
    ("Wave 1 · Pembuka", 90.0, 70.0),
    ("Wave 2 · Penyergapan", 42.0, 62.0),
    ("Wave 3 · Tekanan Bos", 35.0, 68.0),
    ("Wave 4 · Kritis", 16.0, 34.0),
    ("Wave 5 · Pemulihan", 55.0, 48.0),
    ("Wave 6 · Ritme Stabil", 64.0, 74.0),
    ("Wave 7 · Serangan Balik", 78.0, 88.0),
    ("Wave 8 · Dominasi Akhir", 88.0, 92.0),
]


class OnlineDDAService:
    """Stateless service reused across warm Fluid Compute function invocations."""

    def __init__(self) -> None:
        self.mamdani = MamdaniFIS(step_dz=0.5)
        self.tsukamoto = TsukamotoFIS()
        self.sugeno = SugenoFIS()

        # Precompute static diagonal [1..100] once per warm worker
        diag_x = np.arange(1, 101, 1, dtype=np.float64)
        self._diag_axis: List[int] = [int(v) for v in diag_x]
        self._diag_mamdani: List[float] = [round(self.mamdani.infer(float(v), float(v)), 4) for v in diag_x]
        self._diag_tsukamoto: List[float] = [round(self.tsukamoto.infer(float(v), float(v)), 4) for v in diag_x]
        self._diag_sugeno: List[float] = [round(self.sugeno.infer(float(v), float(v)), 4) for v in diag_x]

    def evaluate_point(
        self,
        hp: float,
        acc: float,
        base_damage: float = 20.0,
    ) -> Dict[str, Any]:
        hp_clamped = float(min(max(hp, 1.0), 100.0))
        acc_clamped = float(min(max(acc, 0.0), 100.0))
        dmg_base = float(min(max(base_damage, 1.0), 500.0))

        t0 = time.perf_counter_ns()
        res_m = self.mamdani.infer_detailed(hp_clamped, acc_clamped)
        t1 = time.perf_counter_ns()
        res_t = self.tsukamoto.infer_detailed(hp_clamped, acc_clamped)
        t2 = time.perf_counter_ns()
        res_s = self.sugeno.infer_detailed(hp_clamped, acc_clamped)
        t3 = time.perf_counter_ns()

        lat_m_us = round(max(1, t1 - t0) / 1000.0, 2)
        lat_t_us = round(max(1, t2 - t1) / 1000.0, 2)
        lat_s_us = round(max(1, t3 - t2) / 1000.0, 2)

        rules_payload: List[Dict[str, Any]] = []
        for idx, rm in enumerate(res_m.rules):
            rt = res_t.rules[idx]
            rs = res_s.rules[idx]
            rules_payload.append({
                "id": rm.rule_id,
                "if_hp": rm.antecedent_x1,
                "and_acc": rm.antecedent_x2,
                "then_z": rm.consequent_label,
                "mu_hp": round(rm.mu_x1, 4),
                "mu_acc": round(rm.mu_x2, 4),
                "alpha": round(rm.alpha, 4),
                "weight_pct": round(rm.weight_pct, 2),
                "active": rm.alpha > 0.0,
                "tsukamoto_z": round(float(rt.consequent_value or 0.0), 4),
                "tsukamoto_prod": round(float(rt.weighted_product or 0.0), 4),
                "sugeno_k": round(float(rs.consequent_value or 0.0), 1),
                "sugeno_prod": round(float(rs.weighted_product or 0.0), 4),
            })

        max_clip = res_m.extra_data.get("max_alpha_by_consequent", {})
        z_grid_arr = res_m.extra_data["z_grid"]
        mu_agg_arr = res_m.extra_data["mu_agg"]
        # Sample every 2 points (101 points, step=1.0) for crisp compact JSON curve
        curve_z = [round(float(v), 1) for v in z_grid_arr[::2]]
        curve_mu = [round(float(v), 4) for v in mu_agg_arr[::2]]

        mult_m = TelemetryFuzzifier.compute_multiplier(res_m.z_crisp)
        mult_t = TelemetryFuzzifier.compute_multiplier(res_t.z_crisp)
        mult_s = TelemetryFuzzifier.compute_multiplier(res_s.z_crisp)

        return {
            "inputs": {
                "hp": round(hp_clamped, 2),
                "acc": round(acc_clamped, 2),
                "base_damage": round(dmg_base, 2),
            },
            "fuzzification": {
                "hp": {k: round(v, 4) for k, v in res_m.mu_x1.items()},
                "acc": {k: round(v, 4) for k, v in res_m.mu_x2.items()},
            },
            "rules": rules_payload,
            "active_rule_count": sum(1 for r in rules_payload if r["active"]),
            "sum_alpha": round(res_m.sum_alpha, 4),
            "methods": {
                "Mamdani": {
                    "name": "Fuzzy Mamdani",
                    "z": round(res_m.z_crisp, 4),
                    "multiplier": round(mult_m, 4),
                    "enemy_damage": round(dmg_base * mult_m, 2),
                    "zone": classify_zone(res_m.z_crisp),
                    "numerator": round(res_m.numerator, 4),
                    "denominator": round(res_m.denominator, 4),
                    "z_exact": round(float(res_m.extra_data.get("z_crisp_exact_calculus", res_m.z_crisp)), 4),
                    "exact_area": round(float(res_m.extra_data.get("exact_area", 0.0)), 4),
                    "exact_moment": round(float(res_m.extra_data.get("exact_moment", 0.0)), 4),
                    "discretization_error": round(float(res_m.extra_data.get("exact_discretization_err", 0.0)), 4),
                    "max_clipping": {
                        "Dipermudah": round(float(max_clip.get("Dipermudah", 0.0)), 4),
                        "Seimbang": round(float(max_clip.get("Seimbang", 0.0)), 4),
                        "Dipersulit": round(float(max_clip.get("Dipersulit", 0.0)), 4),
                    },
                    "curve_z": curve_z,
                    "curve_mu": curve_mu,
                    "latency_us": lat_m_us,
                },
                "Tsukamoto": {
                    "name": "Fuzzy Tsukamoto",
                    "z": round(res_t.z_crisp, 4),
                    "multiplier": round(mult_t, 4),
                    "enemy_damage": round(dmg_base * mult_t, 2),
                    "zone": classify_zone(res_t.z_crisp),
                    "numerator": round(res_t.numerator, 4),
                    "denominator": round(res_t.denominator, 4),
                    "fraction_str": str(res_t.extra_data.get("z_fraction_str", "")),
                    "latency_us": lat_t_us,
                },
                "Sugeno": {
                    "name": "Fuzzy Sugeno Orde-Nol",
                    "z": round(res_s.z_crisp, 4),
                    "multiplier": round(mult_s, 4),
                    "enemy_damage": round(dmg_base * mult_s, 2),
                    "zone": classify_zone(res_s.z_crisp),
                    "numerator": round(res_s.numerator, 4),
                    "denominator": round(res_s.denominator, 4),
                    "fraction_str": str(res_s.extra_data.get("z_fraction_str", "")),
                    "latency_us": lat_s_us,
                },
            },
        }

    def evaluate_slice(self, hp: float) -> Dict[str, Any]:
        hp_clamped = float(min(max(hp, 1.0), 100.0))
        x2_axis = list(range(0, 101))
        slice_m = [round(self.mamdani.infer(hp_clamped, float(x2)), 4) for x2 in x2_axis]
        slice_t = [round(self.tsukamoto.infer(hp_clamped, float(x2)), 4) for x2 in x2_axis]
        slice_s = [round(self.sugeno.infer(hp_clamped, float(x2)), 4) for x2 in x2_axis]

        return {
            "hp_fixed": round(hp_clamped, 2),
            "slice_x2": {
                "axis": x2_axis,
                "Mamdani": slice_m,
                "Tsukamoto": slice_t,
                "Sugeno": slice_s,
            },
            "diagonal": {
                "axis": self._diag_axis,
                "Mamdani": self._diag_mamdani,
                "Tsukamoto": self._diag_tsukamoto,
                "Sugeno": self._diag_sugeno,
            },
        }

    def simulate_waves(
        self,
        mode: str = "preset_8",
        seed: int = 42,
        ticks: int = 80,
        base_damage: float = 20.0,
        custom_steps: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        dmg_base = float(min(max(base_damage, 1.0), 500.0))
        raw_steps: List[Tuple[str, float, float]] = []

        if mode == "custom" and custom_steps:
            for idx, item in enumerate(custom_steps[:200]):
                lbl = str(item.get("label") or f"Step {idx + 1}")[:40]
                h_val = float(min(max(float(item.get("hp", 50.0)), 1.0), 100.0))
                a_val = float(min(max(float(item.get("acc", 50.0)), 0.0), 100.0))
                raw_steps.append((lbl, h_val, a_val))
        elif mode == "random_walk":
            n_ticks = min(max(int(ticks), 16), 240)
            rng = np.random.default_rng(seed=max(0, int(seed)))
            q = max(4, n_ticks // 4)
            phases = [
                (0, q, "Adaptasi", (12.0, 55.0), (15.0, 55.0)),
                (q, 2 * q, "Flow", (40.0, 72.0), (42.0, 72.0)),
                (2 * q, 3 * q, "Boss Fight", (6.0, 40.0), (32.0, 86.0)),
                (3 * q, n_ticks, "Dominasi", (65.0, 100.0), (65.0, 100.0)),
            ]
            curr_h, curr_a = 28.0, 24.0
            for s_idx, e_idx, p_name, (h_lo, h_hi), (a_lo, a_hi) in phases:
                span = max(1, e_idx - s_idx)
                for local_i in range(span):
                    prog = local_i / float(max(1, span - 1))
                    g_h = 0.5 * (h_lo + h_hi) + 0.38 * (h_hi - h_lo) * float(np.sin(2.0 * np.pi * prog))
                    g_a = 0.5 * (a_lo + a_hi) + 0.38 * (a_hi - a_lo) * float(np.cos(2.0 * np.pi * prog))
                    dh = float(np.clip(0.32 * (g_h - curr_h) + rng.uniform(-4.2, 4.2), -5.0, 5.0))
                    da = float(np.clip(0.32 * (g_a - curr_a) + rng.uniform(-4.2, 4.2), -5.0, 5.0))
                    curr_h = round(float(np.clip(curr_h + dh, h_lo, h_hi)), 2)
                    curr_a = round(float(np.clip(curr_a + da, a_lo, a_hi)), 2)
                    step_no = s_idx + local_i + 1
                    raw_steps.append((f"T{step_no} · {p_name}", curr_h, curr_a))
        else:
            raw_steps = list(DEFAULT_COMBAT_WAVES)

        records: List[Dict[str, Any]] = []
        zm_seq: List[float] = []
        zt_seq: List[float] = []
        zs_seq: List[float] = []

        for idx, (lbl, h_val, a_val) in enumerate(raw_steps):
            zm = self.mamdani.infer(h_val, a_val)
            zt = self.tsukamoto.infer(h_val, a_val)
            zs = self.sugeno.infer(h_val, a_val)

            dm = round(zm - zm_seq[-1], 4) if zm_seq else 0.0
            dt = round(zt - zt_seq[-1], 4) if zt_seq else 0.0
            ds = round(zs - zs_seq[-1], 4) if zs_seq else 0.0

            zm_seq.append(zm)
            zt_seq.append(zt)
            zs_seq.append(zs)

            mm = TelemetryFuzzifier.compute_multiplier(zm)
            mt = TelemetryFuzzifier.compute_multiplier(zt)
            ms = TelemetryFuzzifier.compute_multiplier(zs)

            records.append({
                "step": idx + 1,
                "label": lbl,
                "hp": round(h_val, 2),
                "acc": round(a_val, 2),
                "z_mamdani": round(zm, 4),
                "z_tsukamoto": round(zt, 4),
                "z_sugeno": round(zs, 4),
                "dz_mamdani": dm,
                "dz_tsukamoto": dt,
                "dz_sugeno": ds,
                "dmg_mamdani": round(dmg_base * mm, 2),
                "dmg_tsukamoto": round(dmg_base * mt, 2),
                "dmg_sugeno": round(dmg_base * ms, 2),
            })

        def seq_summary(arr: List[float]) -> Dict[str, float]:
            a = np.array(arr, dtype=np.float64)
            diffs = np.abs(np.diff(a)) if len(a) > 1 else np.zeros(1, dtype=np.float64)
            return {
                "mean_z": round(float(np.mean(a)), 4),
                "min_z": round(float(np.min(a)), 4),
                "max_z": round(float(np.max(a)), 4),
                "mean_abs_dz": round(float(np.mean(diffs)), 4),
                "max_abs_dz": round(float(np.max(diffs)), 4),
            }

        return {
            "mode": mode,
            "count": len(records),
            "base_damage": round(dmg_base, 2),
            "steps": records,
            "summary": {
                "Mamdani": seq_summary(zm_seq),
                "Tsukamoto": seq_summary(zt_seq),
                "Sugeno": seq_summary(zs_seq),
            },
        }
