"""Pydantic V2 request validation schemas for the Fuzzy DDA FastAPI service."""

from __future__ import annotations
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class InferRequest(BaseModel):
    hp: float = Field(default=35.0, ge=1.0, le=100.0, description="Rasio sisa HP pemain aktif (1–100%)")
    acc: float = Field(default=68.0, ge=0.0, le=100.0, description="Akurasi serangan pemain (0–100%)")
    base_damage: float = Field(default=20.0, ge=1.0, le=500.0, description="Base damage musuh (HP)")


class SliceRequest(BaseModel):
    hp: float = Field(default=35.0, ge=1.0, le=100.0, description="Nilai tetap HP X1 untuk irisan 2D")


class CustomStepItem(BaseModel):
    label: Optional[str] = Field(default=None, max_length=40)
    hp: float = Field(..., ge=1.0, le=100.0)
    acc: float = Field(..., ge=0.0, le=100.0)


class SimulateRequest(BaseModel):
    mode: Literal["preset_8", "random_walk", "custom"] = Field(default="preset_8")
    seed: int = Field(default=42, ge=0, le=999999)
    ticks: int = Field(default=80, ge=16, le=240)
    base_damage: float = Field(default=20.0, ge=1.0, le=500.0)
    custom_steps: Optional[List[CustomStepItem]] = Field(default=None, max_length=200)
