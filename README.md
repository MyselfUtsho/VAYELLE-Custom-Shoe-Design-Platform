# 👟 VAYELLE — Match it. Vibe it: Custom Shoe Design & AI-Powered Recommendation Platform

![Python](https://img.shields.io/badge/Python-3.10%E2%80%933.13-blue)
![Flask](https://img.shields.io/badge/Flask-3.x-lightgrey)
![MongoDB](https://img.shields.io/badge/MongoDB-PyMongo-green)
![Three.js](https://img.shields.io/badge/3D-Three.js%20%2B%20GLB%2FDraco-black)
![Course](https://img.shields.io/badge/BRACU-CSE471-orange)
![Semester](https://img.shields.io/badge/Semester-Fall%202026-informational)

---

## 🌐 Live Deployment

> **Latest VAYELLE Deployment:** [https://vayelle-latest-demo.onrender.com](https://vayelle-latest-demo.onrender.com)
>
> Deployed independently from the latest integrated VAYELLE project (branch `vayelle-fresh-deployment`). Configured via `Procfile` and `render.yaml` (`gunicorn run:app`, Python `3.13.0`, MongoDB Atlas).

---

## 1. Project Overview

**VAYELLE** is a full-stack custom footwear design, 3D visualization, and AI-assisted recommendation platform built for **CSE471 — System Analysis and Design** at BRAC University (Group 03, Lab Section 01, Fall 2026).

The platform combines a modular Flask + MongoDB backend with an interactive **Design Studio**, a **Three.js 3D Viewer** with surface-conforming 3D decorations, **Color Studio**, **AI Outfit Analysis & AI Preview**, **Community Design Showcase & Remix**, **Manager Portal**, and **SSLCommerz Sandbox Checkout** (with demo-mode fallback).

---

## 2. Currently Implemented Features (Modules 1, 2 & 3)

All Module 1, Module 2, and Module 3 features are integrated in this repository:

### Module 1 — Foundation, Discovery & Color Systems
- ✅ **Authentication & RBAC:** Registration, login, logout, Werkzeug password hashing, session cookies (`HttpOnly`, `SameSite=Lax`), `@login_required` / `@manager_required`.
- ✅ **Manager Portal (`/manager`):** Dashboard, inventory management, adding/editing shoes, and dual product-image upload (direct file + URL) backed by Cloudinary.
- ✅ **Category-Based Shoe Catalog (`/explore`):** Filter by gender, category, and style with MongoDB + static catalog fallback (`app/static_catalog.py`).
- ✅ **Budget-Based Shoe Search:** Search and filter footwear by budget range (`budget.html`).
- ✅ **Color Exploration & Suggestions (`/colors`):** The Color API integration with built-in offline mathematical color harmony fallbacks, palette saving, and WCAG 2.1 contrast analysis (`app/color_service.py`).
- ✅ **Outfit Image Upload:** Upload outfit photos for styling analysis (`outfit_upload.html`).

### Module 2 — Customization, Sizing & Payments
- ✅ **Material & Sole Selection:** Custom upper materials, finishes, and sole variants in both 2D and 3D pipelines (`app/static/js/vayelle_3d_materials.js`, `app/static/js/vayelle_3d_soles.js`).
- ✅ **Interactive 2D Design Canvas:** Fabric.js canvas editing with layers, text, artwork, drag/scale/rotate, and undo/redo (`app/static/js/canvas_editor.js`).
- ✅ **Estimated Price Calculation:** Dynamic pricing calculation based on base shoe, material, sole, and decorative elements.
- ✅ **Shoe Size Guide & Foot Measure:** Size charts (`app/size_chart.py`, `size_guide.html`) and interactive foot measurement tool (`foot_measure.html`, `app/routes/foot_measure.py`).
- ✅ **Checkout & SSLCommerz Sandbox Payment:** Hosted SSLCommerz Sandbox session & validation (`app/sandbox_gateway.py`, `app/routes/checkout.py`) plus sandbox demo fallback (`payment_demo.html`), order history (`order_history.html`).

### Module 3 — 3D Studio, AI Vision/Preview & Community
- ✅ **3D Shoe Viewer & Surface-Conforming Decorations:** Interactive Three.js GLB/Draco viewer (`viewer.html`, `app/static/js/vayelle_3d_viewer.js`, `app/static/js/vayelle_3d_decos.js`) with exploded/assembly controls (`vayelle_assembly.js`), contact shadows, and environment presets.
- ✅ **Decorative Elements Library & Full Color Palette:** Curated 3D/2D decorative elements (`app/static/models/decorations/manifest.json`) with preset finish swatches **plus** a full-spectrum `<input type="color">` picker and HEX color input directly inside the Design Studio floating decoration control bar (`app/templates/studio.html`, `app/static/css/studio_inline.css`, `app/static/js/studio_page.js`).
- ✅ **Peel-Off & Paint Art Studio:** Dedicated peel-off/paint art customization workspace (`peel_off.html`, `peel_reveal.html`, `app/static/js/vayelle_peel_paint.js`).
- ✅ **Live Design Preview & Layer Simulation:** Synchronized 2D/3D design state and layer list (`app/static/js/vayelle_deco_sync.js`, `app/static/js/vayelle_customizer_state.js`).
- ✅ **Color-Blind-Friendly Palette Mode:** Accessible color contrast and palette support in Color Studio (`app/static/js/colors.js`).
- ✅ **AI Outfit Analysis (Gemini Vision):** Multi-modal outfit photo analysis extracting dominant colors, style traits, and shoe recommendations (`app/gemini_service.py`, `outfit_analysis.html`).
- ✅ **AI On-Foot / Lifestyle Preview:** Cloudflare Workers AI (`@cf/black-forest-labs/flux-2-klein-4b`) with Free Tier safeguards and Gemini image model support (`app/cloudflare_ai_service.py`, `app/static/js/vayelle_ai_preview.js`).
- ✅ **Save Designs & Material Recommendations:** Persistent saved designs per user (`saved_designs.html`, `app/services/design_service.py`).
- ✅ **Smart Shoe Recommendations & Community Showcase/Remix:** Personalized recommendations (`recommendations.html`), public community gallery (`community.html`, `community_detail.html`), likes, and remixing.
- ✅ **AR Try-On & Experimental POCs:** Browser AR try-on (`ar_tryon.py`), AR foot POC (`ar_foot_poc.py`), and optional Snap Camera Kit POC (`snap_ar_poc.py`).

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Python `3.10–3.13` (Render pinned to `3.13.0`), Flask `>=3.0.0`, Gunicorn `>=21.2.0` (Linux/Render), Werkzeug `>=3.0.0`, `python-dotenv>=1.0.0` |
| **Database** | MongoDB (Local or Atlas) via `pymongo>=4.6.0`, `dnspython>=2.6.0`, `certifi>=2023.7.22` |
| **Image / Vision** | `Pillow>=10.0`, `numpy>=1.26.0`, `opencv-python-headless>=4.9.0`, `requests>=2.31.0` |
| **Frontend** | HTML5 (Jinja2 templates), CSS3, ES6+ JavaScript, Fabric.js (2D canvas), Three.js (`GLTFLoader`, `DRACOLoader`, `OrbitControls`, `meshopt_decoder`) |
| **External APIs** | Cloudinary SDK (`cloudinary>=1.40.0`), Google Gemini Vision & Image API, Cloudflare Workers AI, The Color API, SSLCommerz Sandbox |

---

## 4. Latest Project Folder Structure

```text
VAYELLE_AI-Match/
├── run.py                         # Local development entry point (and Gunicorn target: run:app)
├── config.py                      # Environment-driven Flask & external API configuration
├── manage.py                      # CLI utilities: test-db, create-manager, seed-shoes
├── main.py                        # Root-level legacy/supporting app module
├── requirements.txt               # Runtime Python dependencies
├── requirements-test.txt          # Test dependencies
├── Procfile                       # Render process definition (web: gunicorn run:app)
├── render.yaml                    # Render deployment configuration (Python 3.13.0)
├── .env.example                   # Environment variable template (safe, no real secrets)
├── .gitignore                     # Excludes .env, caches, venvs, and app/static/uploads/
├── MODEL_PREVIEW_MANIFEST.json    # Manifest of VTK-rendered PNG model previews
├── IMPORTED_3D_MODELS_REPORT.json # Metadata report for imported GLB models
│
├── app/
│   ├── __init__.py                # Flask app factory (create_app), Blueprint registration, error handlers
│   ├── db.py                      # MongoDB client, ping diagnostic, collection getters & indexes
│   ├── auth_utils.py              # Password hashing & role-based access decorators
│   ├── catalog_utils.py           # Catalog filtering/helper utilities
│   ├── static_catalog.py          # Built-in fallback catalog definitions
│   ├── size_chart.py              # Shoe sizing conversion data
│   ├── on_foot_templates.py       # On-foot preview template configuration
│   ├── cloudinary_service.py      # Cloudinary upload, SSRF guard, and delivery URLs
│   ├── color_service.py           # The Color API client + offline harmony & WCAG contrast
│   ├── gemini_service.py          # Gemini Vision outfit analysis service
│   ├── cloudflare_ai_service.py   # Cloudflare Workers AI image preview service
│   ├── sandbox_gateway.py         # SSLCommerz Sandbox session & validation client
│   │
│   ├── routes/                    # 14 registered Flask Blueprints
│   │   ├── main.py                # Homepage & shared routes
│   │   ├── auth.py                # Register, login, logout
│   │   ├── manager.py             # /manager portal & product management
│   │   ├── account.py             # User profile & account
│   │   ├── catalog.py             # Explore, shoe detail, budget search
│   │   ├── colors.py              # Color Studio & saved palettes
│   │   ├── outfit.py              # Outfit upload & Gemini Vision analysis
│   │   ├── studio.py              # Design Studio, peel-off, studio preview API
│   │   ├── designs.py             # Saved designs, recommendations, community showcase
│   │   ├── checkout.py            # Cart, checkout, SSLCommerz callbacks & IPN
│   │   ├── foot_measure.py        # Foot measurement tool
│   │   ├── ar_tryon.py            # AR try-on routes
│   │   ├── ar_foot_poc.py         # AR foot tracking POC
│   │   └── snap_ar_poc.py         # Optional Snap Camera Kit POC
│   │
│   ├── services/                  # Domain/business-logic service layer
│   │   ├── catalog_service.py
│   │   ├── checkout_service.py
│   │   ├── design_service.py
│   │   ├── foot_measure_service.py
│   │   ├── outfit_service.py
│   │   └── studio_service.py
│   │
│   ├── templates/                 # Jinja2 HTML templates (template_folder='templates')
│   │   ├── base.html, index.html, explore.html, shoe_detail.html, budget.html
│   │   ├── login.html, register.html, profile.html, order_history.html
│   │   ├── studio.html, viewer.html, customize_shoe.html, choose_design.html
│   │   ├── peel_off.html, peel_reveal.html, colors.html, saved_designs.html
│   │   ├── outfit_upload.html, outfit_analysis.html, recommendations.html
│   │   ├── community.html, community_detail.html, size_guide.html, foot_measure.html
│   │   ├── checkout.html, payment_success.html, payment_fail.html
│   │   ├── ar_tryon.html, ar_foot_poc.html, snap_ar_poc.html
│   │   └── (payment_demo.html is present on GitHub main for sandbox demo fallback)
│   │
│   └── static/
│       ├── assets/                # Shared static media assets
│       ├── css/                   # 15 stylesheets (studio_inline.css, vayelle-design-system.css, etc.)
│       ├── js/                    # 37 scripts (studio_page.js, viewer_page.js, vayelle_3d_*.js, etc.)
│       ├── designs/               # 2D decoration artwork & 3D deco preview PNGs
│       ├── draco/                 # Local Draco decoder files for compressed GLBs
│       ├── images/                # Shoe images & model_previews/ (PNG + runtime *_studio_*.jpg)
│       ├── models/                # 3D GLB assets (sneaker, heel, imported, soles, decorations, etc.)
│       ├── peel_off_paint/        # Peel-off & paint art assets
│       └── videos/                # Static showcase videos
│
├── frontend/                      # Standalone static frontend prototype pages, CSS, JS & assets
│   ├── index.html, README.md
│   ├── assets/images/
│   ├── css/                       # components.css, responsive.css, style.css
│   ├── js/                        # colors.js, data.js, main.js, store.js
│   └── pages/                     # Static prototype views (explore, studio, preview, on-foot, viewer, etc.)
│
├── scripts/                       # 25 utility & preview/asset maintenance scripts
├── tests/                         # 58 Python test modules
└── docs/                          # Project documentation (55 files)
```

> **Note on excluded local-only items:** `.env`, `app/static/uploads/` (user-uploaded media), `__pycache__/`, `.pytest_cache/`, `.vscode/`, and virtual environments are intentionally ignored by `.gitignore` and are **not** stored on GitHub.

---

## 5. Backend Architecture & Flask Blueprints

`app/__init__.py` creates the Flask application with `static_folder='static'` and `template_folder='templates'`, injects global helpers (`bdt`, `nav_catalog_shoes`, `nav_catalog_groups`), configures `404`/`403` error handlers, and registers **14 Blueprints**:

1. `main_bp` (`app/routes/main.py`)
2. `auth_bp` (`app/routes/auth.py`)
3. `manager_bp` (`app/routes/manager.py`, `url_prefix='/manager'`)
4. `colors_bp` (`app/routes/colors.py`)
5. `account_bp` (`app/routes/account.py`)
6. `checkout_bp` (`app/routes/checkout.py`)
7. `designs_bp` (`app/routes/designs.py`)
8. `outfit_bp` (`app/routes/outfit.py`)
9. `catalog_bp` (`app/routes/catalog.py`)
10. `studio_bp` (`app/routes/studio.py`)
11. `foot_measure_bp` (`app/routes/foot_measure.py`)
12. `ar_foot_poc_bp` (`app/routes/ar_foot_poc.py`)
13. `ar_tryon_bp` (`app/routes/ar_tryon.py`)
14. `snap_ar_poc_bp` (`app/routes/snap_ar_poc.py`)

Business logic lives under `app/services/` (`catalog_service.py`, `checkout_service.py`, `design_service.py`, `foot_measure_service.py`, `outfit_service.py`, `studio_service.py`), while external integrations sit in dedicated top-level modules under `app/` (`cloudinary_service.py`, `color_service.py`, `gemini_service.py`, `cloudflare_ai_service.py`, `sandbox_gateway.py`).

---

## 6. Frontend Architecture

- **Active Flask UI:** Served via Jinja2 templates in `app/templates/`, styled with `app/static/css/` (including `vayelle-design-system.css`, `studio-redesign.css`, `studio_inline.css`, `full_3d_studio.css`, `ai_preview.css`, `responsive.css`), and powered by modular JS files in `app/static/js/`.
- **Standalone Static Frontend:** `frontend/` contains standalone static HTML/CSS/JS prototype pages (`frontend/pages/`).

---

## 7. Design Studio & 3D Viewer

- **Design Studio (`app/templates/studio.html`, `app/static/js/studio_page.js`, `app/static/css/studio_inline.css`):**
  - Combines the 2D Fabric.js canvas (`canvas_editor.js`), product angle gallery, dynamic runtime preview capture endpoint (`POST /api/products/<product_id>/studio-preview` → `app/static/images/model_previews/{stem}_studio_{view}.jpg`), materials, soles, and 3D decorations.
  - **Decorative Element Color Controls:** Selecting a 3D decoration opens the floating control bar (`#studio3DDecoControls`) with scale, rotate, zone selector, move/reposition, duplicate, hide/show, remove, preset finish swatches (`#studio3DFinishDots`), **plus** a full-spectrum `<input type="color" id="studio3DDecoColorPicker">` and compact HEX input (`#studio3DDecoColorHex`).
- **3D Viewer (`app/templates/viewer.html`, `app/static/js/viewer_page.js`, `app/static/js/vayelle_3d_viewer.js`):**
  - Uses Three.js (`GLTFLoader.js`, `DRACOLoader.js`, `OrbitControls.js`, `meshopt_decoder.js`) and local decoders under `app/static/draco/`.
  - Surface-conforming 3D decorations are managed by `app/static/js/vayelle_3d_decos.js` using `/static/models/decorations/manifest.json` and synchronized via `app/static/js/vayelle_deco_sync.js`.

---

## 8. AI Preview & AI Outfit Analysis

- **AI Outfit Analysis (`app/gemini_service.py`):** Accepts user-uploaded outfit photos, detects MIME type via magic bytes, calls Google Gemini Vision REST API, and extracts dominant colors, style traits, and footwear recommendations.
- **AI On-Foot / Lifestyle Preview (`app/cloudflare_ai_service.py`, `app/static/js/vayelle_ai_preview.js`):** Uses Cloudflare Workers AI (`@cf/black-forest-labs/flux-2-klein-4b`) with Free Tier daily neuron safeguards (`10,000 Neurons/day`). Gemini image preview is also configurable via `GEMINI_IMAGE_MODEL`.

---

## 9. MongoDB Database Setup

`app/db.py` supports both **local MongoDB** (`mongodb://localhost:27017/vayelle_db`) and **MongoDB Atlas** (`mongodb+srv://...`, TLS CA provided via `certifi`).

Collections used by the application (indexes are auto-created on first access where defined):
- `users` (unique index on `email`)
- `shoes` (index on `created_at`)
- `palettes` (index on `created_at`)
- `saved_designs` (indexes on `created_at`, `(user_id, created_at)`)
- `gallery_posts` (indexes on `created_at`, `likes_count`, `is_public`)
- `orders` (unique index on `tran_id`, index on `(user_id, created_at)`)
- `outfit_analyses` (index on `created_at`)
- `materials`, `soles`, `design_assets`

**Management CLI (`manage.py`):**
```powershell
python manage.py test-db          # Ping MongoDB & print user/shoe counts
python manage.py seed-shoes       # Seed 6 standard sample shoes (idempotent; for empty local DBs)
python manage.py create-manager   # Interactively create or elevate a manager account
```

---

## 10. Environment Variables (Names Only — Never Values)

Copy `.env.example` to `.env`. `.env` is ignored by Git and must never be committed.

### Required for Core App
| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Flask session signing key (use a long random string) |
| `MONGO_URI` | MongoDB connection string (local or Atlas) |
| `DB_NAME` | Database name (default: `vayelle_db`) |

### Optional / Feature-Specific
| Variable | Purpose |
|---|---|
| `FLASK_DEBUG` | Set `1` for local development, `0` for production |
| `PORT` | HTTP port (default: `5000`) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Required for Manager Portal image uploads |
| `GEMINI_API_KEY` | Required for Gemini Vision outfit analysis & Gemini AI features |
| `GEMINI_IMAGE_MODEL` | Optional override (default: `gemini-2.5-flash-image`) |
| `GEMINI_VISION_MODEL` | Optional override for Gemini Vision model candidate order |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Required for Cloudflare Workers AI image preview generation |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASS` | Required for live SSLCommerz Sandbox gateway (demo mode used if unset) |
| `PAYMENT_BASE_URL` | Optional public base URL for SSLCommerz callbacks/IPN (defaults to `request.host_url`) |
| `CLOUDINARY_ON_FOOT_BASE_URL`, `ON_FOOT_CLOUDINARY_BASE_URL` | Optional base URL override for on-foot templates |
| `SNAP_CAMERA_KIT_API_TOKEN`, `SNAP_LENS_GROUP_ID`, `SNAP_MULTI_SHOE_LENS_ID` | Optional credentials for isolated Snap Camera Kit AR POC |

---

## 11. Windows Installation Instructions

> **Recommended Python version:** **Python 3.10–3.13** (`render.yaml` uses `3.13.0`). Avoid very new preview/edge Python versions if binary wheels for `opencv-python-headless` or `numpy` are unavailable.

```powershell
# 1. Shallow clone (recommended — app/static/models/ is large)
git clone --depth 1 https://github.com/MyselfUtsho/VAYELLE-Custom-Shoe-Design-Platform.git
cd VAYELLE-Custom-Shoe-Design-Platform

# 2. Create & activate virtual environment (use `py` if `python` opens Microsoft Store)
py -m venv .venv
.\.venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Create local .env from template (PowerShell)
Copy-Item .env.example .env
# (In Command Prompt cmd.exe, use: copy .env.example .env)

# 5. Edit .env with your MongoDB URI and optional API credentials

# 6. Verify MongoDB connectivity
python manage.py test-db
```

---

## 12. Running the Application

Start the local Flask development server on Windows:

```powershell
python run.py
```

Then open **[http://127.0.0.1:5000](http://127.0.0.1:5000)**.

> **Important:** `gunicorn run:app` (in `Procfile` and `render.yaml`) is for **Linux / Render** production deployments only. On Windows, always run `python run.py`.

---

## 13. Manager Account Setup

There are **no hardcoded manager/admin credentials** in the repository. Create or elevate a manager account securely via CLI:

```powershell
python manage.py create-manager
```

You can pass flags (`--name`, `--email`, `--password`) or omit them to be prompted interactively (password input is masked via `getpass`).

---

## 14. SSLCommerz Sandbox Configuration

- Set `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASS` in `.env` to enable hosted SSLCommerz Sandbox payments (`app/sandbox_gateway.py`).
- If credentials are omitted or unavailable, the checkout flow supports **sandbox demo mode** (`payment_demo.html`).
- **Callbacks & IPN:** `app/routes/checkout.py` builds `success_url`, `fail_url`, `cancel_url`, and `ipn_url` from `PAYMENT_BASE_URL` (defaulting to `request.host_url`). External SSLCommerz servers **cannot** reach `http://127.0.0.1:5000` — to test live sandbox redirects/IPN callbacks, set `PAYMENT_BASE_URL` to a public URL (such as a tunnel URL or your deployed Render URL).

---

## 15. External API Configuration

| Service | Module | Credentials Required? | Behavior Without Credentials |
|---|---|---|---|
| **Cloudinary** | `app/cloudinary_service.py` | Yes (`CLOUDINARY_*`) | Existing static/remote images render; manager uploads fail |
| **The Color API** | `app/color_service.py` | **No** | Built-in mathematical color harmony & WCAG contrast fallback |
| **Gemini Vision / AI** | `app/gemini_service.py` | Yes (`GEMINI_API_KEY`) | Live AI outfit analysis unavailable (fallback used) |
| **Cloudflare Workers AI** | `app/cloudflare_ai_service.py` | Yes (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) | Live Flux on-foot image generation unavailable |
| **SSLCommerz Sandbox** | `app/sandbox_gateway.py` | Yes (`SSLCOMMERZ_*`) | Demo payment fallback used |

---

## 16. Troubleshooting

| Issue | Solution |
|---|---|
| `python` opens Microsoft Store on Windows | Use `py` (e.g., `py -m venv .venv`, `py run.py`) or enable Python in Windows App Execution Aliases / PATH. |
| `cp .env.example .env` fails in `cmd.exe` | In PowerShell use `Copy-Item .env.example .env`; in `cmd.exe` use `copy .env.example .env`. |
| `gunicorn` fails to run on Windows | `gunicorn` is Linux-only (used on Render). Run `python run.py` locally. |
| `Could not connect to MongoDB` | Confirm `MONGO_URI` in `.env`, ensure local `mongod` is running (or Atlas IP allowlist permits your IP), and re-run `python manage.py test-db`. |
| `git clone` is slow or times out | Repo contains large 3D GLB assets (`app/static/models/`); use `git clone --depth 1`. |
| Manager uploads fail | Verify `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `.env`. |
| AI outfit analysis / AI preview fails | Verify `GEMINI_API_KEY` and/or `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`, and check API quota. |
| SSLCommerz callbacks never arrive locally | Set `PAYMENT_BASE_URL` to a public tunnel/deployment URL; `127.0.0.1` is unreachable from external servers. |

---

## 17. Team Contributions

| Student ID | Name | Module 1 | Module 2 | Module 3 | Assigned API |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **23101197** | Athoy Roy | Browse Shoes by Category | Material and Sole Selection | Decorative Elements Library & On-Foot Preview; 3D Shoe Viewer | Cloudinary API |
| **24101537** | Miftahul Islam Prangon | Color Exploration and Suggestions | Interactive 2D Design Canvas | Live Design Preview & Layer Simulation; Color-Blind-Friendly Palette Mode | The Color API |
| **22101062** | Diya Zerin | Budget-Based Shoe Search | Estimated Price Calculation | Material Recommendations & Save Designs; Outfit Analysis with Gemini Vision | Gemini API |
| **23101347** | Khairul Islam Bhuiya | Outfit Image Upload | Shoe Size Guide & Sandbox Payment | Smart Shoe Recommendations; Community Design Showcase and Remix | SSLCommerz Sandbox API |

---

## Running Tests

```powershell
# Unit & mock tests
python -m unittest discover -s tests -p "test_phase1.py" -v

# Real MongoDB integration test (requires valid MONGO_URI)
python tests/test_real_db_integration.py
```
