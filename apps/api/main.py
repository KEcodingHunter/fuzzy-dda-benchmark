"""
FastAPI Backend Service (`apps/api/main.py`) for Vercel Fluid Compute.
Exposes stateless Fuzzy DDA endpoints backed by `engine/fuzzy_engine.py`.
"""

from __future__ import annotations
from typing import Any, Dict
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine.service import OnlineDDAService
from schemas import InferRequest, SimulateRequest, SliceRequest

app = FastAPI(
    title="Fuzzy DDA Telemetry API",
    version="2.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

service = OnlineDDAService()


@app.get("/api/health")
@app.get("/health")
def health_check() -> Dict[str, Any]:
    return {
        "ok": True,
        "engine": "python-fuzzy-dda-v2",
        "domain": {"hp": [1, 100], "acc": [0, 100], "grid_points": 10100},
    }


@app.post("/api/infer")
@app.post("/infer")
def infer_point(payload: InferRequest) -> Dict[str, Any]:
    return service.evaluate_point(
        hp=payload.hp,
        acc=payload.acc,
        base_damage=payload.base_damage,
    )


@app.post("/api/slice")
@app.post("/slice")
def infer_slice(payload: SliceRequest) -> Dict[str, Any]:
    return service.evaluate_slice(hp=payload.hp)


@app.post("/api/simulate")
@app.post("/simulate")
def simulate_combat(payload: SimulateRequest) -> Dict[str, Any]:
    steps_raw = (
        [item.model_dump() for item in payload.custom_steps]
        if payload.custom_steps
        else None
    )
    return service.simulate_waves(
        mode=payload.mode,
        seed=payload.seed,
        ticks=payload.ticks,
        base_damage=payload.base_damage,
        custom_steps=steps_raw,
    )
