# Fuzzy DDA Lab

Aplikasi web lintas-platform untuk simulasi dan eksplorasi **Dynamic Difficulty Adjustment (DDA)** berbasis tiga metode *Fuzzy Inference System*: **Fuzzy Mamdani**, **Fuzzy Tsukamoto**, dan **Fuzzy Sugeno Orde-Nol**.

## Fitur Utama

- **Kalkulator DDA Real-Time:** Slider sentuh & input presisi untuk Sisa HP (`1–100%`), Akurasi (`0–100%`), dan Base Damage, dilengkapi tautan berbagi otomatis (`?hp=35&acc=68`).
- **Peta Permukaan Ganda (`100×101` · 10.100 Titik):** Mode **3D Permukaan Putar** (dukung sentuhan 1 jari di HP & mouse di desktop) dan **2D Heatmap Interaktif** (klik titik untuk langsung menguji koordinat).
- **Matriks 9 Aturan & Substitusi Eksak:** Visualisasi aturan aktif (`R1`–`R9`), bobot kontribusi (`%`), kalkulus analitis eksak Mamdani, serta pecahan rasional eksak Tsukamoto & Sugeno.
- **Simulasi Pertempuran Beruntun:** Uji 8 gelombang tempur atau lintasan acak terkendali (*seed*) beserta unduhan CSV langsung di browser.

## Arsitektur Proyek (Vercel Services)

```text
fuzzy-dda-benchmark/
├── vercel.json              # Routing multi-service: /api/* -> FastAPI, /* -> Next.js
├── apps/
│   ├── api/                 # Python FastAPI + Pydantic V2 + NumPy (Fluid Compute)
│   └── web/                 # Next.js 15 App Router + Strict TypeScript + Tailwind CSS
└── scripts/
    ├── generate_web_data.py # Generator JSON statis permukaan 100x101 (10.100 titik)
    └── verify_project.py    # Pengujian otomatis backend & integritas kode frontend
```

## Cara Deploy ke GitHub & Vercel

1. Pindahkan atau biarkan folder `legacy/` (sudah diabaikan otomatis di `.gitignore`).
2. Push repositori ini ke GitHub secara manual:
   ```bash
   git init
   git add .
   git commit -m "feat: web app Fuzzy DDA Next.js + FastAPI"
   git branch -M main
   git remote add origin <URL_REPO_GITHUB_ANDA>
   git push -u origin main
   ```
3. Buka [Vercel Dashboard](https://vercel.com/new), impor repositori GitHub tersebut, biarkan **Root Directory** tetap `.` (otomatis membaca `vercel.json`), lalu klik **Deploy**.
