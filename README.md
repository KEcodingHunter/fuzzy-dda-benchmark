# Fuzzy DDA Lab

![Next.js](https://img.shields.io/badge/Next.js-15.2-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3.12-88CE02?logo=greensock&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12%2B-009688?logo=fastapi&logoColor=white)
![NumPy](https://img.shields.io/badge/NumPy-Scientific_Core-013243?logo=numpy&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Services-000000?logo=vercel)

Aplikasi web untuk mensimulasikan dan membandingkan tiga metode logika fuzzy (**Fuzzy Mamdani**, **Fuzzy Tsukamoto**, dan **Fuzzy Sugeno Orde-Nol**) pada sistem *Dynamic Difficulty Adjustment* (DDA) video game berbasis telemetri pemain. Seluruh proses fuzzifikasi, inferensi aturan, hingga defuzzifikasi ditulis langsung menggunakan Python dan NumPy tanpa library logika fuzzy pihak ketiga.

Antarmuka web dibangun dengan Next.js (App Router), TypeScript, Tailwind CSS, dan GSAP 3, sedangkan mesin perhitungannya berjalan di atas FastAPI. Pengunjung dapat mengubah nilai HP dan akurasi serangan secara langsung, mengamati perubahan kurva dan matriks 9 aturan dalam satu layar, memutar topografi 3D beserta kontur 2D, serta memutar simulasi gelombang pertempuran dan mengunduh datanya ke berkas CSV.

## Fitur

- Studio kalibrasi terpadu untuk menguji sisa HP pemain (`1%` sampai `100%`), akurasi serangan (`0%` sampai `100%`), dan *base damage* musuh. Panel kontrol dilengkapi skala titik balik fuzzy, grafik osiloskop empat mode (irisan HP aktif, area agregasi Mamdani, fungsi keanggotaan input, dan irisan diagonal), serta matriks 9 aturan dan rincian substitusi defuzzifikasi langsung di halaman yang sama. Nilai input tersimpan otomatis di query URL (`?hp=35&acc=68&dmg=20`) sehingga tautan pengujian bisa langsung dibagikan.
- Penjelajah permukaan kontrol `100x101` (`10.100` titik kombinasi) dalam dua mode: permukaan topografi 3D dengan pencahayaan normal permukaan yang dapat diputar lewat mouse atau sentuhan jari lengkap dengan transisi *morphing* GSAP antar-metode, serta peta 2D heatmap bilinear dengan garis kontur batas zona *Seimbang* (`Z = 45` dan `Z = 55`).
- Verifikasi presisi matematis untuk setiap input, meliputi bobot kontribusi aturan berimplikasi `MIN`, perbandingan centroid diskrit 201 titik dengan integral kalkulus eksak pada Mamdani, serta representasi pecahan rasional (`fractions.Fraction`) pada Tsukamoto dan Sugeno.
- Simulator gelombang pertempuran dengan tombol putar ulang interaktif untuk mengamati respons kesulitan dan selisih antar-tahap (`|ΔZ|`) pada skenario 8 gelombang maupun lintasan acak terkendali (*seeded random walk*), dilengkapi ekspor CSV langsung dari browser.
- Tata letak responsif lintas perangkat (ponsel, tablet, dan desktop) dengan tema gelap serta terang berstandar kontras WCAG AA, dukungan `prefers-reduced-motion`, dan instalasi Progressive Web App (PWA).

## Model matematika

### Variabel input dan domain evaluasi

Ketiga metode memakai fungsi keanggotaan yang sama pada rentang `[0, 100]`:
- **Kritis ($X_1$) / Buruk ($X_2$)** menggunakan kurva bahu kiri pada `[0, 40]` (bernilai `1` saat $x \le 20$, turun linier $\frac{40 - x}{20}$ pada $20 < x < 40$, dan `0` saat $x \ge 40$).
- **Normal ($X_1$) / Cukup ($X_2$)** menggunakan kurva segitiga pada `[25, 75]` dengan puncak `1` di $x = 50$.
- **Aman ($X_1$) / Tajam ($X_2$)** menggunakan kurva bahu kanan pada `[60, 100]` (bernilai `0` saat $x \le 60$, naik linier $\frac{x - 60}{20}$ pada $60 < x < 80$, dan `1` saat $x \ge 80$).

Pada permainan aktif, nilai `HP = 0%` berarti pemain sudah kalah (*game over*) sehingga penyesuaian kesulitan tidak lagi berjalan, sementara akurasi `0%` tetap bisa terjadi selama pemain masih hidup. Karena itu, evaluasi populasi penuh menggunakan domain $X_1 \in \{1..100\}\%$ dan $X_2 \in \{0..100\}\%$ yang menghasilkan **10.100 titik evaluasi** serta **19.999 transisi langkah 1%** (`9.999` transisi arah $X_1$ dan `10.000` transisi arah $X_2$).

### Basis aturan fuzzy

Setiap aturan dievaluasi menggunakan operator implikasi `MIN` ($\alpha_i = \min(\mu_{X_1}, \mu_{X_2})$):

| Akurasi \ HP | Kritis | Normal | Aman |
| :--- | :---: | :---: | :---: |
| **Buruk** | R1: Dipermudah | R4: Dipermudah | R7: Seimbang |
| **Cukup** | R2: Dipermudah | R5: Seimbang | R8: Dipersulit |
| **Tajam** | R3: Seimbang | R6: Dipersulit | R9: Dipersulit |

### Metode defuzzifikasi dan pemetaan kesulitan

Indeks kesulitan tegas $Z \in [0, 100]$ dikonversi menjadi pengali kesulitan melalui rumus $\text{Multiplier} = 0.5 + \frac{Z}{100}$ (rentang `0.50x` sampai `1.50x`) dan dibagi ke tiga zona: **Dipermudah** ($Z < 45$), **Seimbang** ($45 \le Z \le 55$), serta **Dipersulit** ($Z > 55$).

| Metode | Konsekuen aturan | Rumus defuzzifikasi | Presisi tambahan |
| :--- | :--- | :--- | :--- |
| **Fuzzy Mamdani** | Himpunan *Dipermudah* `[0, 40]`, *Seimbang* `[25, 75]`, *Dipersulit* `[60, 100]` dengan agregasi `MAX` | $Z = \dfrac{\sum_{k=0}^{200} z_k \cdot \mu_{\text{agg}}(z_k)}{\sum_{k=0}^{200} \mu_{\text{agg}}(z_k)}$ ($\Delta z = 0.5$) | Integral kalkulus *piecewise-linear* eksak ($Z_{\text{eksak}}$) dan `math.fsum` |
| **Fuzzy Tsukamoto** | Fungsi monoton linier: $50 - 50\alpha_i$, $25 + 50\alpha_i$, $50 + 50\alpha_i$ | $Z = \dfrac{\sum_{i=1}^{9} \alpha_i \cdot z_i}{\sum_{i=1}^{9} \alpha_i}$ | Pecahan rasional eksak `Fraction` ($p/q$) dan `math.fsum` |
| **Fuzzy Sugeno Orde-Nol** | Konstanta *singleton*: $k \in \{20, 50, 80\}$ | $Z = \dfrac{\sum_{i=1}^{9} \alpha_i \cdot k_i}{\sum_{i=1}^{9} \alpha_i}$ | Pecahan rasional eksak `Fraction` ($p/q$) dan `math.fsum` |

## Arsitektur dan struktur proyek

Frontend melayani antarmuka interaktif serta memuat matriks statis `100x101` dari berkas JSON agar visualisasi permukaan terbuka cepat, sedangkan perhitungan titik, irisan kurva, dan simulasi gelombang diproses oleh backend Python.

```mermaid
flowchart LR
    Client["Browser / PWA"] --> Router["Vercel Router (vercel.json)"]
    Router -->|"/*"| Web["apps/web (Next.js + TypeScript + GSAP)"]
    Router -->|"/api/*"| Api["apps/api (FastAPI + Pydantic V2)"]
    Web --> StaticGrid["public/data/surface-100x101.json"]
    Api --> Core["engine/fuzzy_engine.py (Python + NumPy)"]
```

```text
fuzzy-dda-benchmark/
├── vercel.json                        # Routing layanan web dan API di Vercel
├── README.md
├── apps/
│   ├── api/                           # Backend FastAPI (Python)
│   │   ├── main.py                    # Entrypoint aplikasi (main:app)
│   │   ├── schemas.py                 # Skema validasi request Pydantic V2
│   │   ├── requirements.txt           # fastapi, pydantic, numpy
│   │   └── engine/
│   │       ├── fuzzy_engine.py        # Implementasi Mamdani, Tsukamoto, dan Sugeno
│   │       └── service.py             # Layanan evaluasi titik, irisan 2D, dan gelombang
│   └── web/                           # Frontend Next.js (TypeScript + Tailwind CSS + GSAP)
│       ├── package.json
│       ├── tsconfig.json
│       ├── tailwind.config.ts
│       ├── public/
│       │   ├── icon.svg
│       │   ├── manifest.webmanifest
│       │   └── data/
│       │       └── surface-100x101.json
│       └── src/
│           ├── app/                   # App Router layout, halaman utama, loading & error
│           ├── components/            # Studio kalkulator, permukaan 2D/3D, aturan, simulator
│           ├── lib/                   # Klien API, kalkulasi pratinjau instan, dan ekspor CSV
│           ├── constants.ts
│           └── types.ts
└── scripts/
    ├── generate_web_data.py           # Skrip pembangkit data surface-100x101.json
    └── verify_project.py              # Skrip pengujian otomatis backend, kontras, dan frontend
```

## Endpoint API

| Metode | Path | Fungsi | Contoh body JSON |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health` | Mengecek status server dan batas domain input | Tidak ada |
| `POST` | `/api/infer` | Menghitung output ketiga metode, 9 aturan, kurva agregasi, dan nilai eksak | `{"hp": 35.0, "acc": 68.0, "base_damage": 20.0}` |
| `POST` | `/api/slice` | Mengambil data kurva transisi 2D pada HP tertentu beserta irisan diagonal | `{"hp": 35.0}` |
| `POST` | `/api/simulate` | Menjalankan simulasi 8 gelombang tempur atau lintasan *random walk* | `{"mode": "preset_8", "seed": 42, "ticks": 64, "base_damage": 20.0}` |

Contoh pemanggilan `POST /api/infer`:

```bash
curl -X POST http://localhost:8000/api/infer \
  -H "Content-Type: application/json" \
  -d '{"hp": 35.0, "acc": 68.0, "base_damage": 20.0}'
```

## Menjalankan di lokal

Prasyarat: **Python 3.12+** dan **Node.js 22+**.

Jalankan backend FastAPI di terminal pertama:

```bash
cd apps/api
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt uvicorn
uvicorn main:app --reload --port 8000
```

Jalankan frontend Next.js di terminal kedua:

```bash
cd apps/web
npm install
npm run dev
```

Untuk membangkitkan ulang data permukaan statis atau menjalankan pengecekan otomatis dari root repositori:

```bash
python3 scripts/generate_web_data.py
python3 scripts/verify_project.py
```

## Deployment

Proyek ini dikonfigurasi menggunakan *Vercel Services* melalui berkas `vercel.json` di root repositori untuk menggabungkan frontend Next.js (`apps/web`) dan backend Python FastAPI (`apps/api`) dalam satu deployment. Saat mengimpor repositori ke Vercel, gunakan `.` sebagai *Root Directory* dan preset *Services* tanpa variabel lingkungan tambahan.
