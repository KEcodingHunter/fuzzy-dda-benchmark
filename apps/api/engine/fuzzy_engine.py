"""
Core Fuzzy Inference Systems (FIS) Engine for Dynamic Difficulty Adjustment (DDA).
Implements TelemetryFuzzifier, MamdaniFIS, TsukamotoFIS, and SugenoFIS from scratch
without any third-party fuzzy logic libraries.
"""

from __future__ import annotations
import math
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Dict, List, Tuple, Optional
import numpy as np


@dataclass
class RuleEvaluation:
    """Stores the evaluation details of a single fuzzy rule."""
    rule_id: str
    antecedent_x1: str
    antecedent_x2: str
    consequent_label: str
    mu_x1: float
    mu_x2: float
    alpha: float
    consequent_value: Optional[float] = None  # z_i for Tsukamoto or k_i for Sugeno
    weighted_product: Optional[float] = None  # alpha_i * z_i or alpha_i * k_i
    weight_pct: float = 0.0


@dataclass
class InferenceResult:
    """Stores complete inference results and intermediate trace data for a FIS."""
    method_name: str
    x1_hp: float
    x2_accuracy: float
    mu_x1: Dict[str, float]
    mu_x2: Dict[str, float]
    rules: List[RuleEvaluation]
    sum_alpha: float
    numerator: float
    denominator: float
    z_crisp: float
    difficulty_multiplier: float
    enemy_damage: float  # Based on Base Damage = 20 HP
    extra_data: Dict[str, object] = field(default_factory=dict)


class TelemetryFuzzifier:
    """
    Fuzzifies player telemetry inputs X1 (Survival Rate / HP Ratio) and
    X2 (Combat Efficiency / Accuracy) on Universe of Discourse [0, 100],
    and evaluates the 3x3 = 9 MIN-implication rule base.
    """

    RULE_DEFINITIONS: List[Tuple[str, str, str, str]] = [
        ("R1", "Kritis", "Buruk", "Dipermudah"),
        ("R2", "Kritis", "Cukup", "Dipermudah"),
        ("R3", "Kritis", "Tajam", "Seimbang"),
        ("R4", "Normal", "Buruk", "Dipermudah"),
        ("R5", "Normal", "Cukup", "Seimbang"),
        ("R6", "Normal", "Tajam", "Dipersulit"),
        ("R7", "Aman", "Buruk", "Seimbang"),
        ("R8", "Aman", "Cukup", "Dipersulit"),
        ("R9", "Aman", "Tajam", "Dipersulit"),
    ]

    BASE_ENEMY_DAMAGE: float = 20.0

    @staticmethod
    def clamp_domain(x: float) -> float:
        """Clamps input value to the universe of discourse [0.0, 100.0]."""
        if x < 0.0:
            return 0.0
        if x > 100.0:
            return 100.0
        return float(x)

    @staticmethod
    def left_shoulder(x: float) -> float:
        """
        Left Shoulder [0, 40] membership function (Kritis / Buruk / Dipermudah):
        - 1.0 if x <= 20
        - (40 - x) / 20 if 20 < x < 40
        - 0.0 if x >= 40
        """
        if x <= 20.0:
            return 1.0
        if x >= 40.0:
            return 0.0
        return (40.0 - x) / 20.0

    @staticmethod
    def triangular(x: float) -> float:
        """
        Triangular [25, 75] membership function with peak at 50 (Normal / Cukup / Seimbang):
        - (x - 25) / 25 if 25 < x <= 50
        - (75 - x) / 25 if 50 < x < 75
        - 0.0 if x <= 25 or x >= 75
        """
        if x <= 25.0 or x >= 75.0:
            return 0.0
        if x <= 50.0:
            return (x - 25.0) / 25.0
        return (75.0 - x) / 25.0

    @staticmethod
    def right_shoulder(x: float) -> float:
        """
        Right Shoulder [60, 100] membership function (Aman / Tajam / Dipersulit):
        - 0.0 if x <= 60
        - (x - 60) / 20 if 60 < x < 80
        - 1.0 if x >= 80
        """
        if x <= 60.0:
            return 0.0
        if x >= 80.0:
            return 1.0
        return (x - 60.0) / 20.0

    @classmethod
    def fuzzify_hp(cls, x1: float) -> Dict[str, float]:
        """Fuzzifies Input 1 (X1: Rasio Sisa HP Pemain) into Kritis, Normal, Aman."""
        x = cls.clamp_domain(x1)
        return {
            "Kritis": cls.left_shoulder(x),
            "Normal": cls.triangular(x),
            "Aman": cls.right_shoulder(x),
        }

    @classmethod
    def fuzzify_accuracy(cls, x2: float) -> Dict[str, float]:
        """Fuzzifies Input 2 (X2: Akurasi Serangan Pemain) into Buruk, Cukup, Tajam."""
        x = cls.clamp_domain(x2)
        return {
            "Buruk": cls.left_shoulder(x),
            "Cukup": cls.triangular(x),
            "Tajam": cls.right_shoulder(x),
        }

    @classmethod
    def fuzzify_hp_fraction(cls, x1: Fraction) -> Dict[str, Fraction]:
        """Fuzzifies X1 using exact rational Fraction arithmetic."""
        x = min(max(x1, Fraction(0)), Fraction(100))
        if x <= Fraction(20):
            mu_kritis = Fraction(1)
        elif x >= Fraction(40):
            mu_kritis = Fraction(0)
        else:
            mu_kritis = (Fraction(40) - x) / Fraction(20)

        if x <= Fraction(25) or x >= Fraction(75):
            mu_normal = Fraction(0)
        elif x <= Fraction(50):
            mu_normal = (x - Fraction(25)) / Fraction(25)
        else:
            mu_normal = (Fraction(75) - x) / Fraction(25)

        if x <= Fraction(60):
            mu_aman = Fraction(0)
        elif x >= Fraction(80):
            mu_aman = Fraction(1)
        else:
            mu_aman = (x - Fraction(60)) / Fraction(20)

        return {"Kritis": mu_kritis, "Normal": mu_normal, "Aman": mu_aman}

    @classmethod
    def fuzzify_accuracy_fraction(cls, x2: Fraction) -> Dict[str, Fraction]:
        """Fuzzifies X2 using exact rational Fraction arithmetic."""
        x = min(max(x2, Fraction(0)), Fraction(100))
        if x <= Fraction(20):
            mu_buruk = Fraction(1)
        elif x >= Fraction(40):
            mu_buruk = Fraction(0)
        else:
            mu_buruk = (Fraction(40) - x) / Fraction(20)

        if x <= Fraction(25) or x >= Fraction(75):
            mu_cukup = Fraction(0)
        elif x <= Fraction(50):
            mu_cukup = (x - Fraction(25)) / Fraction(25)
        else:
            mu_cukup = (Fraction(75) - x) / Fraction(25)

        if x <= Fraction(60):
            mu_tajam = Fraction(0)
        elif x >= Fraction(80):
            mu_tajam = Fraction(1)
        else:
            mu_tajam = (x - Fraction(60)) / Fraction(20)

        return {"Buruk": mu_buruk, "Cukup": mu_cukup, "Tajam": mu_tajam}

    @classmethod
    def fuzzify_output_z(cls, z: float) -> Dict[str, float]:
        """Evaluates Mamdani output membership functions at point z in [0, 100]."""
        val = cls.clamp_domain(z)
        return {
            "Dipermudah": cls.left_shoulder(val),
            "Seimbang": cls.triangular(val),
            "Dipersulit": cls.right_shoulder(val),
        }

    @classmethod
    def evaluate_rules_fast(
        cls, x1: float, x2: float
    ) -> Tuple[Dict[str, float], Dict[str, float], List[Tuple[str, str, str, str, float]]]:
        """
        Lightweight rule evaluation returning (mu_x1, mu_x2, list of (rule_id, x1_term, x2_term, out_term, alpha)).
        Used in tight benchmark loops.
        """
        mu_x1 = cls.fuzzify_hp(x1)
        mu_x2 = cls.fuzzify_accuracy(x2)
        evaluated: List[Tuple[str, str, str, str, float]] = []
        for rule_id, term_x1, term_x2, out_term in cls.RULE_DEFINITIONS:
            m1 = mu_x1[term_x1]
            m2 = mu_x2[term_x2]
            alpha = m1 if m1 < m2 else m2
            evaluated.append((rule_id, term_x1, term_x2, out_term, alpha))
        return mu_x1, mu_x2, evaluated

    @staticmethod
    def compute_multiplier(z: float) -> float:
        """
        Maps crisp output Z in [0, 100] to game Difficulty Multiplier:
        Multiplier = 0.5 + (Z / 100)  (Range: 0.50x to 1.50x)
        """
        return 0.5 + (z / 100.0)

    @classmethod
    def compute_enemy_damage(cls, z: float, base_damage: float = BASE_ENEMY_DAMAGE) -> float:
        """Computes adjusted enemy damage from crisp Z and base damage (default 20 HP)."""
        return base_damage * cls.compute_multiplier(z)

    @staticmethod
    def classify_dda_zone(z: float) -> str:
        """
        Categorizes crisp output Z into semantic DDA decision zones:
        - z < 40.0: ZONA MERCY / DIPERMUDAH (Bantuan Adaptif)
        - 40.0 <= z <= 60.0: ZONA FLOW / SEIMBANG (Tantangan Ideal)
        - z > 60.0: ZONA CHALLENGE / DIPERSULIT (Penalti Agresif)
        """
        if z < 40.0:
            return "ZONA MERCY / DIPERMUDAH (Bantuan Adaptif)"
        if z <= 60.0:
            return "ZONA FLOW / SEIMBANG (Tantangan Ideal)"
        return "ZONA CHALLENGE / DIPERSULIT (Penalti Agresif)"


class MamdaniFIS:
    """
    Method 1: Fuzzy Mamdani Inference System.
    - Implication: MIN
    - Aggregation: MAX across all 9 rules over discrete universe z in [0, 100]
    - Defuzzification: Discrete Centroid (Center of Area) with step dz = 0.5 (201 points)
    """

    def __init__(self, step_dz: float = 0.5) -> None:
        self.step_dz: float = step_dz
        self.num_points: int = int(round(100.0 / step_dz)) + 1
        self.z_grid: np.ndarray = np.linspace(0.0, 100.0, self.num_points, dtype=np.float64)

    def compute_exact_analytical_centroid(
        self, max_alpha_by_consequent: Dict[str, float]
    ) -> Tuple[float, float, float]:
        """
        Computes the exact closed-form analytical integral of mu_agg(z) over [0, 100]
        using piecewise-linear integration without discretization grid errors.
        Returns: (z_exact, exact_moment, exact_area)
        """
        a_d = max_alpha_by_consequent.get("Dipermudah", 0.0)
        a_s = max_alpha_by_consequent.get("Seimbang", 0.0)
        a_p = max_alpha_by_consequent.get("Dipersulit", 0.0)

        raw_breakpoints = [
            0.0, 20.0, 25.0, 40.0, 50.0, 60.0, 75.0, 80.0, 100.0,
            100.0 / 3.0, 200.0 / 3.0,
            40.0 - 20.0 * a_d,
            40.0 - 20.0 * a_s,
            25.0 + 25.0 * a_s,
            25.0 + 25.0 * a_d,
            75.0 - 25.0 * a_s,
            75.0 - 25.0 * a_p,
            60.0 + 20.0 * a_p,
            60.0 + 20.0 * a_s,
        ]

        pts = sorted(list({round(float(p), 9) for p in raw_breakpoints if 0.0 <= p <= 100.0}))

        def eval_mu_agg_scalar(z: float) -> float:
            md = TelemetryFuzzifier.left_shoulder(z)
            ms = TelemetryFuzzifier.triangular(z)
            mp = TelemetryFuzzifier.right_shoulder(z)
            cd = a_d if a_d < md else md
            cs = a_s if a_s < ms else ms
            cp = a_p if a_p < mp else mp
            return max(cd, cs, cp)

        areas: List[float] = []
        moments: List[float] = []

        for i in range(len(pts) - 1):
            z0 = pts[i]
            z1 = pts[i + 1]
            zm = 0.5 * (z0 + z1)
            for za, zb in [(z0, zm), (zm, z1)]:
                d = zb - za
                if d <= 1e-12:
                    continue
                ya = eval_mu_agg_scalar(za)
                yb = eval_mu_agg_scalar(zb)
                area_seg = d * (ya + yb) / 2.0
                moment_seg = d * (ya * (2.0 * za + zb) + yb * (za + 2.0 * zb)) / 6.0
                areas.append(area_seg)
                moments.append(moment_seg)

        exact_area = float(math.fsum(areas))
        exact_moment = float(math.fsum(moments))
        z_exact = exact_moment / exact_area if exact_area > 0.0 else 50.0

        return z_exact, exact_moment, exact_area

    def infer(self, x1: float, x2: float) -> float:
        """
        Executes pure Mamdani inference (Fuzzification -> 9 Rules MIN ->
        201-point MAX Aggregation -> Discrete Centroid Defuzzification).
        Authentic per-inference computation without caching output curves so
        computational latency measurements accurately reflect O(R * N_z) complexity.
        Uses compensated summation (math.fsum) for numerical precision.
        """
        _, _, rules = TelemetryFuzzifier.evaluate_rules_fast(x1, x2)

        num_terms: List[float] = []
        den_terms: List[float] = []
        step = self.step_dz
        n_pts = self.num_points

        for idx in range(n_pts):
            z = idx * step
            # Output membership degrees at sample point z
            mu_dipermudah = TelemetryFuzzifier.left_shoulder(z)
            mu_seimbang = TelemetryFuzzifier.triangular(z)
            mu_dipersulit = TelemetryFuzzifier.right_shoulder(z)

            # MAX-MIN aggregation across the 9 rules at sample point z
            mu_agg_z = 0.0
            for _, _, _, out_term, alpha in rules:
                if alpha <= 0.0:
                    continue
                if out_term == "Dipermudah":
                    clipped = alpha if alpha < mu_dipermudah else mu_dipermudah
                elif out_term == "Seimbang":
                    clipped = alpha if alpha < mu_seimbang else mu_seimbang
                else:
                    clipped = alpha if alpha < mu_dipersulit else mu_dipersulit

                if clipped > mu_agg_z:
                    mu_agg_z = clipped

            if mu_agg_z > 0.0:
                num_terms.append(z * mu_agg_z)
                den_terms.append(mu_agg_z)

        if not den_terms:
            return 50.0
        den = math.fsum(den_terms)
        if den == 0.0:
            return 50.0
        num = math.fsum(num_terms)
        return num / den

    def infer_detailed(self, x1: float, x2: float) -> InferenceResult:
        """
        Executes Mamdani inference and returns full intermediate mathematical trace,
        including compensated floating-point summation (math.fsum) and an ultrafine
        10,001-point reference centroid with discretization error metrics.
        """
        mu_x1 = TelemetryFuzzifier.fuzzify_hp(x1)
        mu_x2 = TelemetryFuzzifier.fuzzify_accuracy(x2)

        rule_evals: List[RuleEvaluation] = []
        max_alpha_by_consequent: Dict[str, float] = {
            "Dipermudah": 0.0,
            "Seimbang": 0.0,
            "Dipersulit": 0.0,
        }

        alpha_terms: List[float] = []
        for rule_id, term_x1, term_x2, out_term in TelemetryFuzzifier.RULE_DEFINITIONS:
            m1 = mu_x1[term_x1]
            m2 = mu_x2[term_x2]
            alpha = min(m1, m2)
            alpha_terms.append(alpha)
            if alpha > max_alpha_by_consequent[out_term]:
                max_alpha_by_consequent[out_term] = alpha

            rule_evals.append(
                RuleEvaluation(
                    rule_id=rule_id,
                    antecedent_x1=term_x1,
                    antecedent_x2=term_x2,
                    consequent_label=out_term,
                    mu_x1=m1,
                    mu_x2=m2,
                    alpha=alpha,
                    consequent_value=None,
                    weighted_product=None,
                )
            )

        sum_alpha = float(math.fsum(alpha_terms))
        for r in rule_evals:
            r.weight_pct = (r.alpha / sum_alpha * 100.0) if sum_alpha > 0.0 else 0.0

        mu_agg_array = np.zeros(self.num_points, dtype=np.float64)
        mu_dipermudah_arr = np.zeros(self.num_points, dtype=np.float64)
        mu_seimbang_arr = np.zeros(self.num_points, dtype=np.float64)
        mu_dipersulit_arr = np.zeros(self.num_points, dtype=np.float64)

        for idx, z in enumerate(self.z_grid):
            zf = float(z)
            md = TelemetryFuzzifier.left_shoulder(zf)
            ms = TelemetryFuzzifier.triangular(zf)
            mp = TelemetryFuzzifier.right_shoulder(zf)

            mu_dipermudah_arr[idx] = md
            mu_seimbang_arr[idx] = ms
            mu_dipersulit_arr[idx] = mp

            c_d = min(max_alpha_by_consequent["Dipermudah"], md)
            c_s = min(max_alpha_by_consequent["Seimbang"], ms)
            c_p = min(max_alpha_by_consequent["Dipersulit"], mp)
            mu_agg_array[idx] = max(c_d, c_s, c_p)

        num_terms = [float(z * m) for z, m in zip(self.z_grid, mu_agg_array)]
        den_terms = [float(m) for m in mu_agg_array]
        numerator = float(math.fsum(num_terms))
        denominator = float(math.fsum(den_terms))
        z_crisp = numerator / denominator if denominator > 0.0 else 50.0
        multiplier = TelemetryFuzzifier.compute_multiplier(z_crisp)
        damage = TelemetryFuzzifier.compute_enemy_damage(z_crisp)

        # Ultra-fine reference centroid calculation over 10,001 points (dz = 0.01)
        z_fine = np.linspace(0.0, 100.0, 10001, dtype=np.float64)
        mu_d_fine = np.clip((40.0 - z_fine) / 20.0, 0.0, 1.0)
        mu_s_fine = np.maximum(0.0, np.minimum((z_fine - 25.0) / 25.0, (75.0 - z_fine) / 25.0))
        mu_p_fine = np.clip((z_fine - 60.0) / 20.0, 0.0, 1.0)

        c_d_fine = np.minimum(max_alpha_by_consequent["Dipermudah"], mu_d_fine)
        c_s_fine = np.minimum(max_alpha_by_consequent["Seimbang"], mu_s_fine)
        c_p_fine = np.minimum(max_alpha_by_consequent["Dipersulit"], mu_p_fine)
        mu_agg_fine = np.maximum(c_d_fine, np.maximum(c_s_fine, c_p_fine))

        trapz_fn = getattr(np, "trapezoid", getattr(np, "trapz", None))
        if trapz_fn is not None:
            num_fine = float(trapz_fn(z_fine * mu_agg_fine, z_fine))
            den_fine = float(trapz_fn(mu_agg_fine, z_fine))
        else:
            dz = 0.01
            num_fine = float(0.5 * dz * (z_fine[0] * mu_agg_fine[0] + 2.0 * np.sum(z_fine[1:-1] * mu_agg_fine[1:-1]) + z_fine[-1] * mu_agg_fine[-1]))
            den_fine = float(0.5 * dz * (mu_agg_fine[0] + 2.0 * np.sum(mu_agg_fine[1:-1]) + mu_agg_fine[-1]))

        z_crisp_ultrafine = num_fine / den_fine if den_fine > 0.0 else 50.0
        discretization_error_abs = abs(z_crisp - z_crisp_ultrafine)
        discretization_error_pct = (discretization_error_abs / z_crisp_ultrafine * 100.0) if z_crisp_ultrafine > 0.0 else 0.0

        z_exact, exact_moment, exact_area = self.compute_exact_analytical_centroid(max_alpha_by_consequent)
        exact_discretization_err = abs(z_crisp - z_exact)

        return InferenceResult(
            method_name="Mamdani",
            x1_hp=x1,
            x2_accuracy=x2,
            mu_x1=mu_x1,
            mu_x2=mu_x2,
            rules=rule_evals,
            sum_alpha=sum_alpha,
            numerator=numerator,
            denominator=denominator,
            z_crisp=z_crisp,
            difficulty_multiplier=multiplier,
            enemy_damage=damage,
            extra_data={
                "z_grid": self.z_grid,
                "mu_agg": mu_agg_array,
                "mu_dipermudah": mu_dipermudah_arr,
                "mu_seimbang": mu_seimbang_arr,
                "mu_dipersulit": mu_dipersulit_arr,
                "max_alpha_by_consequent": max_alpha_by_consequent,
                "z_crisp_ultrafine": z_crisp_ultrafine,
                "discretization_error_abs": discretization_error_abs,
                "discretization_error_pct": discretization_error_pct,
                "z_crisp_exact_calculus": z_exact,
                "exact_moment": exact_moment,
                "exact_area": exact_area,
                "exact_discretization_err": exact_discretization_err,
            },
        )


class TsukamotoFIS:
    """
    Method 2: Fuzzy Tsukamoto Inference System.
    - Implication: MIN
    - Consequent Monotonic Linear Functions:
      * Dipermudah (Decreasing on [0, 50]): z_i = 50 - 50 * alpha_i
      * Seimbang (Increasing on [25, 75]):  z_i = 25 + 50 * alpha_i
      * Dipersulit (Increasing on [50, 100]): z_i = 50 + 50 * alpha_i
    - Defuzzification: Weighted Average Z = sum(alpha_i * z_i) / sum(alpha_i)
    """

    @staticmethod
    def compute_consequent_z(consequent_label: str, alpha: float) -> float:
        """Computes crisp rule consequent z_i from monotonic membership function."""
        if consequent_label == "Dipermudah":
            return 50.0 - 50.0 * alpha
        if consequent_label == "Seimbang":
            return 25.0 + 50.0 * alpha
        if consequent_label == "Dipersulit":
            return 50.0 + 50.0 * alpha
        raise ValueError(f"Unknown consequent label: {consequent_label}")

    def infer(self, x1: float, x2: float) -> float:
        """Executes pure Tsukamoto inference and returns crisp output Z with math.fsum accumulation."""
        _, _, rules = TelemetryFuzzifier.evaluate_rules_fast(x1, x2)
        num_terms: List[float] = []
        den_terms: List[float] = []
        for _, _, _, out_term, alpha in rules:
            if alpha <= 0.0:
                continue
            if out_term == "Dipermudah":
                z_i = 50.0 - 50.0 * alpha
            elif out_term == "Seimbang":
                z_i = 25.0 + 50.0 * alpha
            else:
                z_i = 50.0 + 50.0 * alpha
            num_terms.append(alpha * z_i)
            den_terms.append(alpha)

        if not den_terms:
            return 50.0
        den = math.fsum(den_terms)
        if den == 0.0:
            return 50.0
        num = math.fsum(num_terms)
        return num / den

    def infer_detailed(self, x1: float, x2: float) -> InferenceResult:
        """Executes Tsukamoto inference and returns full intermediate mathematical trace with math.fsum."""
        mu_x1 = TelemetryFuzzifier.fuzzify_hp(x1)
        mu_x2 = TelemetryFuzzifier.fuzzify_accuracy(x2)

        rule_evals: List[RuleEvaluation] = []
        num_terms: List[float] = []
        den_terms: List[float] = []

        for rule_id, term_x1, term_x2, out_term in TelemetryFuzzifier.RULE_DEFINITIONS:
            m1 = mu_x1[term_x1]
            m2 = mu_x2[term_x2]
            alpha = min(m1, m2)
            z_i = self.compute_consequent_z(out_term, alpha)
            prod = alpha * z_i

            num_terms.append(prod)
            den_terms.append(alpha)

            rule_evals.append(
                RuleEvaluation(
                    rule_id=rule_id,
                    antecedent_x1=term_x1,
                    antecedent_x2=term_x2,
                    consequent_label=out_term,
                    mu_x1=m1,
                    mu_x2=m2,
                    alpha=alpha,
                    consequent_value=z_i,
                    weighted_product=prod,
                )
            )

        numerator = float(math.fsum(num_terms))
        denominator = float(math.fsum(den_terms))
        z_crisp = numerator / denominator if denominator > 0.0 else 50.0
        multiplier = TelemetryFuzzifier.compute_multiplier(z_crisp)
        damage = TelemetryFuzzifier.compute_enemy_damage(z_crisp)

        for r in rule_evals:
            r.weight_pct = (r.alpha / denominator * 100.0) if denominator > 0.0 else 0.0

        # Exact rational Fraction representation
        fx1 = Fraction(str(round(x1, 4)))
        fx2 = Fraction(str(round(x2, 4)))
        f_mu1 = TelemetryFuzzifier.fuzzify_hp_fraction(fx1)
        f_mu2 = TelemetryFuzzifier.fuzzify_accuracy_fraction(fx2)

        f_num = Fraction(0)
        f_den = Fraction(0)
        for _, term_x1, term_x2, out_term in TelemetryFuzzifier.RULE_DEFINITIONS:
            a_frac = min(f_mu1[term_x1], f_mu2[term_x2])
            if a_frac > 0:
                if out_term == "Dipermudah":
                    z_frac_i = Fraction(50) - Fraction(50) * a_frac
                elif out_term == "Seimbang":
                    z_frac_i = Fraction(25) + Fraction(50) * a_frac
                else:
                    z_frac_i = Fraction(50) + Fraction(50) * a_frac
                f_num += a_frac * z_frac_i
                f_den += a_frac

        z_frac = f_num / f_den if f_den > 0 else Fraction(50)
        z_fraction_str = f"{z_frac.numerator}/{z_frac.denominator}"

        return InferenceResult(
            method_name="Tsukamoto",
            x1_hp=x1,
            x2_accuracy=x2,
            mu_x1=mu_x1,
            mu_x2=mu_x2,
            rules=rule_evals,
            sum_alpha=denominator,
            numerator=numerator,
            denominator=denominator,
            z_crisp=z_crisp,
            difficulty_multiplier=multiplier,
            enemy_damage=damage,
            extra_data={"z_fraction_str": z_fraction_str},
        )


class SugenoFIS:
    """
    Method 3: Fuzzy Sugeno Zero-Order Inference System.
    - Implication: MIN
    - Constant Singleton Consequents:
      * Dipermudah: k = 20
      * Seimbang:   k = 50
      * Dipersulit: k = 80
    - Defuzzification: Weighted Average Z = sum(alpha_i * k_i) / sum(alpha_i)
    """

    SINGLETON_CONSTANTS: Dict[str, float] = {
        "Dipermudah": 20.0,
        "Seimbang": 50.0,
        "Dipersulit": 80.0,
    }

    @classmethod
    def get_singleton_k(cls, consequent_label: str) -> float:
        """Returns singleton constant k_i for the given consequent label."""
        return cls.SINGLETON_CONSTANTS[consequent_label]

    def infer(self, x1: float, x2: float) -> float:
        """Executes pure Zero-Order Sugeno inference and returns crisp output Z with math.fsum accumulation."""
        _, _, rules = TelemetryFuzzifier.evaluate_rules_fast(x1, x2)
        num_terms: List[float] = []
        den_terms: List[float] = []
        for _, _, _, out_term, alpha in rules:
            if alpha <= 0.0:
                continue
            if out_term == "Dipermudah":
                k_i = 20.0
            elif out_term == "Seimbang":
                k_i = 50.0
            else:
                k_i = 80.0
            num_terms.append(alpha * k_i)
            den_terms.append(alpha)

        if not den_terms:
            return 50.0
        den = math.fsum(den_terms)
        if den == 0.0:
            return 50.0
        num = math.fsum(num_terms)
        return num / den

    def infer_detailed(self, x1: float, x2: float) -> InferenceResult:
        """Executes Zero-Order Sugeno inference and returns full intermediate mathematical trace with math.fsum."""
        mu_x1 = TelemetryFuzzifier.fuzzify_hp(x1)
        mu_x2 = TelemetryFuzzifier.fuzzify_accuracy(x2)

        rule_evals: List[RuleEvaluation] = []
        num_terms: List[float] = []
        den_terms: List[float] = []

        for rule_id, term_x1, term_x2, out_term in TelemetryFuzzifier.RULE_DEFINITIONS:
            m1 = mu_x1[term_x1]
            m2 = mu_x2[term_x2]
            alpha = min(m1, m2)
            k_i = self.get_singleton_k(out_term)
            prod = alpha * k_i

            num_terms.append(prod)
            den_terms.append(alpha)

            rule_evals.append(
                RuleEvaluation(
                    rule_id=rule_id,
                    antecedent_x1=term_x1,
                    antecedent_x2=term_x2,
                    consequent_label=out_term,
                    mu_x1=m1,
                    mu_x2=m2,
                    alpha=alpha,
                    consequent_value=k_i,
                    weighted_product=prod,
                )
            )

        numerator = float(math.fsum(num_terms))
        denominator = float(math.fsum(den_terms))
        z_crisp = numerator / denominator if denominator > 0.0 else 50.0
        multiplier = TelemetryFuzzifier.compute_multiplier(z_crisp)
        damage = TelemetryFuzzifier.compute_enemy_damage(z_crisp)

        for r in rule_evals:
            r.weight_pct = (r.alpha / denominator * 100.0) if denominator > 0.0 else 0.0

        # Exact rational Fraction representation
        fx1 = Fraction(str(round(x1, 4)))
        fx2 = Fraction(str(round(x2, 4)))
        f_mu1 = TelemetryFuzzifier.fuzzify_hp_fraction(fx1)
        f_mu2 = TelemetryFuzzifier.fuzzify_accuracy_fraction(fx2)

        f_num = Fraction(0)
        f_den = Fraction(0)
        for _, term_x1, term_x2, out_term in TelemetryFuzzifier.RULE_DEFINITIONS:
            a_frac = min(f_mu1[term_x1], f_mu2[term_x2])
            if a_frac > 0:
                if out_term == "Dipermudah":
                    k_frac_i = Fraction(20)
                elif out_term == "Seimbang":
                    k_frac_i = Fraction(50)
                else:
                    k_frac_i = Fraction(80)
                f_num += a_frac * k_frac_i
                f_den += a_frac

        z_frac = f_num / f_den if f_den > 0 else Fraction(50)
        z_fraction_str = f"{z_frac.numerator}/{z_frac.denominator}"

        return InferenceResult(
            method_name="Sugeno Orde-Nol",
            x1_hp=x1,
            x2_accuracy=x2,
            mu_x1=mu_x1,
            mu_x2=mu_x2,
            rules=rule_evals,
            sum_alpha=denominator,
            numerator=numerator,
            denominator=denominator,
            z_crisp=z_crisp,
            difficulty_multiplier=multiplier,
            enemy_damage=damage,
            extra_data={"z_fraction_str": z_fraction_str},
        )
