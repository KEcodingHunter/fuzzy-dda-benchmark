# Fuzzy DDA Lab — Mamdani, Tsukamoto & Sugeno Benchmark Engine

![Next.js](https://img.shields.io/badge/Next.js-15.2-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7_Strict-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12%2B-009688?logo=fastapi&logoColor=white)
![NumPy](https://img.shields.io/badge/NumPy-Scientific_Core-013243?logo=numpy&logoColor=white)
![Vercel](https://img.shields.io/badge/Deploy-Vercel_Services-000000?logo=vercel)

**Fuzzy DDA Lab** adalah laboratorium web interaktif dan mesin *benchmark* komparatif untuk sistem **Dynamic Difficulty Adjustment (DDA)** pada gim berbasis telemetri pemain. Proyek ini mengimplementasikan tiga metode *Fuzzy Inference System* (**Fuzzy Mamdani**, **Fuzzy Tsukamoto**, dan **Fuzzy Sugeno Orde-Nol**) sepenuhnya dari nol (*from scratch*, tanpa pustaka logika fuzzy pihak ketiga) untuk menjamin transparansi matematis dan akurasi presisi numerik.

---

## Daftar Isi

1. [Fitur Utama](#1-fitur-utama)
2. [Spesifikasi Matematis & Domain Telemetri](#2-spesifikasi-matematis--domain-telemetri)
3. [Arsitektur Sistem & Struktur Direktori](#3-arsitektur-sistem--struktur-direktori)
4. [Referensi Endpoint REST API](#4-referensi-endpoint-rest-api)
5. [Instalasi Lokal & Verifikasi Otomatis](#5-instalasi-lokal--verifikasi-otomatis)
6. [Panduan Deployment ke Vercel](#6-panduan-deployment-ke-vercel)

---

## 1. Fitur Utama

- **Kalkulator DDA Real-Time & Tautan Berbagi (*Permalink State*):**
  Kontrol slider dan input numerik untuk **Sisa HP Pemain ($X_1 \in [1, 100]\%$)**, **Akurasi Serangan ($X_2 \in [0, 100]\%$)**, serta **Damage Dasar Musuh**. Perubahan parameter langsung tersinkronisasi ke URL (`?hp=35&acc=68&dmg=20`) sehingga skenario pengujian dapat dibagikan melalui satu klik.
- **Eksplorasi Permukaan Kontrol Ganda (`100×101` · 10.100 Titik):**
  - **Mode 3D Permukaan Putar:** Proyeksi *surface mesh* interaktif dengan pewarnaan seragam perseptual (*Cividis*), mendukung rotasi sentuhan satu jari di perangkat seluler maupun *mouse drag* di desktop.
  - **Mode 2D Heatmap:** Peta kontur penuh `100×101` dengan inspeksi koordinat langsung dan fitur *klik-untuk-uji* ke kalkulator utama.
- **Matriks 9 Aturan ($3 \times 3$) & Pembuktian Defuzzifikasi Eksak:**
  Menampilkan derajat keanggotaan ($\mu$), *firing strength* ($\alpha_i$), persentase bobot kontribusi tiap aturan, perbandingan **Centroid Diskrit 201 Titik vs Kalkulus Analitis Eksak** pada Mamdani, serta **pecahan rasional tak tereduksi (`fractions.Fraction`)** pada Tsukamoto dan Sugeno.
- **Simulator Gelombang Pertempuran & Unduhan CSV:**
  Menguji respons adaptasi kesulitan dan kemulusan transisi antar-tahap ($|\Delta Z|$) pada skenario **8 Gelombang Tempur** maupun **Lintasan Kontinu Terkendali (*Seeded Random Walk*)**, dilengkapi fitur ekspor CSV langsung dari browser.
- **Antarmuka Lintas Platform (*PWA-Ready*):**
  Tata letak adaptif dari layar ponsel (`375px` dengan *bottom navigation bar* ramah ibu jari), tablet, hingga monitor desktop lebar, mendukung tema **Dark / Light** berasio kontras WCAG AA+ dan instalasi aplikasi mandiri melalui `manifest.webmanifest`.

---

## 2. Spesifikasi Matematis & Domain Telemetri

### 2.1 Variabel Input & Domain Permainan Aktif (`100×101`)

Fungsi keanggotaan didefinisikan pada semesta pembicaraan standar $[0, 100]$ menggunakan tiga himpunan simetris:
- **Kritis ($X_1$) / Buruk ($X_2$) — *Left Shoulder* $[0, 40]$:** bernilai $1$ untuk $x \le 20$, turun linier $\frac{40 - x}{20}$ pada $20 < x < 40$, dan $0$ untuk $x \ge 40$.
- **Normal ($X_1$) / Cukup ($X_2$) — *Triangular* $[25, 75]$:** puncak $1$ di $x = 50$ dengan kemiringan $\frac{x - 25}{25}$ dan $\frac{75 - x}{25}$.
- **Aman ($X_1$) / Tajam ($X_2$) — *Right Shoulder* $[60, 100]$:** bernilai $0$ untuk $x \le 60$, naik linier $\frac{x - 60}{20}$ pada $60 < x < 80$, dan $1$ untuk $x \ge 80$.

> **Rasionalitas Domain Evaluasi `100×101` (10.100 Titik):** Dalam mekanik gim aktif, $\text{HP} = 0\%$ menandakan kondisi *Game Over* sehingga DDA tidak lagi beroperasi, sedangkan akurasi $0\%$ tetap valid terjadi saat pemain masih hidup. Oleh sebab itu, evaluasi populasi penuh mencakup $X_1 \in \{1..100\}\% \times X_2 \in \{0..100\}\% = \mathbf{10.100}$ titik aktif dan **19.999 transisi langkah 1%** (`9.999` arah $X_1$ + `10.000` arah $X_2$).

### 2.2 Basis 9 Aturan Fuzzy (Operator Implikasi MIN)

| Akurasi \ HP | **Kritis** | **Normal** | **Aman** |
| :--- | :---: | :---: | :---: |
| **Buruk** | **R1:** Dipermudah | **R4:** Dipermudah | **R7:** Seimbang |
| **Cukup** | **R2:** Dipermudah | **R5:** Seimbang | **R8:** Dipersulit |
| **Tajam** | **R3:** Seimbang | **R6:** Dipersulit | **R9:** Dipersulit |

### 2.3 Perbandingan Tiga Metode Defuzzifikasi & Pemetaan Output

Nilai indeks kesulitan tegas $Z \in [0, 100]$ dipetakan ke pengali kesulitan permainan melalui $\text{Multiplier} = 0.5 + \frac{Z}{100} \in [0.50\times, 1.50\times]$ dengan tiga klasifikasi zona: **Dipermudah** ($Z < 45$), **Seimbang** ($45 \le Z \le 55$), dan **Dipersulit** ($Z > 55$).

| Metode Inferensi | Representasi Konsekuen | Rumus Defuzzifikasi Utama | Verifikasi Presisi Tambahan |
| :--- | :--- | :--- | :--- |
| **Fuzzy Mamdani** | Himpunan *Dipermudah* $[0,40]$, *Seimbang* $[25,75]$, *Dipersulit* $[60,100]$ (Agregasi `MAX`) | $Z = \dfrac{\sum_{k=0}^{200} z_k \cdot \mu_{\text{agg}}(z_k)}{\sum_{k=0}^{200} \mu_{\text{agg}}(z_k)}$ ($\Delta z = 0.5$) | Integral kalkulus analitis eksak *piecewise-linear* ($Z_{\text{eksak}}$) & `math.fsum` |
| **Fuzzy Tsukamoto** | Kurva monoton linier: $50 - 50\alpha_i$, $25 + 50\alpha_i$, $50 + 50\alpha_i$ | $Z = \dfrac{\sum_{i=1}^{9} \alpha_i \cdot z_i}{\sum_{i=1}^{9} \alpha_i}$ | Aritmetika rasional eksak `Fraction` ($p/q$) & `math.fsum` |
| **Fuzzy Sugeno Orde-Nol** | Konstanta *singleton*: $k \in \{20, 50, 80\}$ | $Z = \dfrac{\sum_{i=1}^{9} \alpha_i \cdot k_i}{\sum_{i=1}^{9} \alpha_i}$ | Aritmetika rasional eksak `Fraction` ($p/q$) & `math.fsum` |

---

## 3. Arsitektur Sistem & Struktur Direktori

```mermaid
flowchart LR
    Client["Browser / Mobile PWA"] --> Router["Vercel Router (vercel.json)"]
    Router -->|"/*"| Web["apps/web (Next.js 15 + TypeScript)"]
    Router -->|"/api/*"| Api["apps/api (FastAPI + Pydantic V2)"]
    Web --> StaticGrid["public/data/surface-100x101.json"]
    Api --> Core["engine/fuzzy_engine.py (Pure Python + NumPy)"]
```

```text
fuzzy-dda-benchmark/
├── vercel.json                        # Konfigurasi multi-service Vercel (Next.js + FastAPI)
├── README.md                          # Dokumentasi utama repositori
├── apps/
│   ├── api/                           # Layanan Backend Python (Vercel Fluid Compute)
│   │   ├── main.py                    # Entrypoint FastAPI (main:app)
│   │   ├── schemas.py                 # Validasi input ketat berbasis Pydantic V2
│   │   ├── requirements.txt           # Dependensi minimal: fastapi, pydantic, numpy
│   │   └── engine/
│   │       ├── fuzzy_engine.py        # Mesin OOP Mamdani, Tsukamoto, Sugeno, Kalkulus & Fraction
│   │       └── service.py             # Orkestrasi inferensi titik, irisan 2D, & simulasi gelombang
│   └── web/                           # Layanan Frontend Web (Next.js 15 App Router)
│       ├── package.json
│       ├── tsconfig.json              # Konfigurasi TypeScript ketat (strict: true, tanpa any)
│       ├── tailwind.config.ts         # Sistem token desain semantik (Dark & Light)
│       ├── public/
│       │   ├── icon.svg               # Ikon vektor aplikasi
│       │   ├── manifest.webmanifest   # Konfigurasi instalasi PWA lintas perangkat
│       │   └── data/
│       │       └── surface-100x101.json # Matriks Z 10.100 titik & statistik 19.999 transisi
│       └── src/
│           ├── app/                   # Layout, metadata OpenGraph, halaman utama, error/loading boundary
│           ├── components/            # Komponen UI modular (Controls, 2D/3D Surface, RuleMatrix, Waves)
│           ├── lib/                   # Mesin isomorfik pratinjau 0 ms, sinkronisasi URL, & ekspor CSV
│           ├── constants.ts           # Preset skenario & metadata visual metode
│           └── types.ts               # Kontrak tipe data TypeScript eksplisit
└── scripts/
    ├── generate_web_data.py           # Pembangkit data JSON permukaan 100x101 dari mesin Python
    └── verify_project.py              # Pengujian otomatis backend, JSON, dan integritas kode frontend
```

---

## 4. Referensi Endpoint REST API

Seluruh endpoint bersifat *stateless* dan divalidasi menggunakan **Pydantic V2**:

| Metode | Endpoint | Deskripsi | Parameter Body Utama |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health` | Pemeriksaan status layanan dan batas domain aktif | — |
| `POST` | `/api/infer` | Evaluasi 1 titik telemetri lengkap (9 aturan, kurva agregasi, pecahan & kalkulus eksak) | `{"hp": 35.0, "acc": 68.0, "base_damage": 20.0}` |
| `POST` | `/api/slice` | Menghitung kurva irisan transisi 2D ($X_2 \in [0..100]\%$) pada nilai HP tetap & diagonal $[1..100]\%$ | `{"hp": 35.0}` |
| `POST` | `/api/simulate` | Menjalankan simulasi 8 gelombang tempur, *seeded random walk*, atau sekuens kustom | `{"mode": "preset_8", "seed": 42, "ticks": 64, "base_damage": 20.0}` |

Contoh pemanggilan `POST /api/infer`:
```bash
curl -X POST http://localhost:8000/api/infer \
  -H "Content-Type: application/json" \
  -d '{"hp": 35.0, "acc": 68.0, "base_damage": 20.0}'
```

---

## 5. Instalasi Lokal & Verifikasi Otomatis

### Prasyarat
- **Python** `>= 3.12`
- **Node.js** `>= 22` (untuk server pengembangan frontend Next.js)

### Menjalankan Pengujian Integritas & Regenerasi Data Statis
```bash
# Membangkitkan ulang matriks permukaan 100x101 (10.100 titik)
python3 scripts/generate_web_data.py

# Menjalankan suite verifikasi otomatis (engine matematika, JSON, & struktur TS/CSS)
python3 scripts/verify_project.py
```

### Menjalankan Layanan Secara Lokal
```bash
# 1. Jalankan Backend FastAPI (Terminal 1)
cd apps/api
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pip install uvicorn
uvicorn main:app --reload --port 8000

# 2. Jalankan Frontend Next.js (Terminal 2)
cd apps/web
npm install
npm run dev
```

*(Atau jalankan keduanya sekaligus melalui Vercel CLI dari akar repositori menggunakan perintah `vercel dev --local`.)*

---

## 6. Panduan Deployment ke Vercel

Repositori ini menggunakan arsitektur **Vercel Services** yang didefinisikan pada berkas `vercel.json` di akar proyek:

1. Buka [Vercel Dashboard — New Project](https://vercel.com/new) dan impor repositori GitHub **`KEcodingHunter/fuzzy-dda-benchmark`**.
2. Pastikan **Root Directory** dibiarkan tetap pada akar proyek (**`.`**), bukan `apps/web`, agar Vercel membaca konfigurasi multi-service di `vercel.json`.
3. Pastikan **Framework Preset** terdeteksi sebagai **Services**, lalu klik **Deploy** (tidak memerlukan konfigurasi *Environment Variables* tambahan).
