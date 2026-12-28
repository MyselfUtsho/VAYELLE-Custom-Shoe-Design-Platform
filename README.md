# 👟 VAYELLE — Match it. Vibe it: Custom Shoe Design & AI-Powered Recommendation Platform

![Python](https://img.shields.io/badge/Python-3.10%E2%80%933.13-blue)
![Flask](https://img.shields.io/badge/Flask-3.x-lightgrey)
![MongoDB](https://img.shields.io/badge/MongoDB-PyMongo-green)
![Three.js](https://img.shields.io/badge/3D-Three.js%20%2B%20GLB%2FDraco-black)
![Course](https://img.shields.io/badge/BRACU-CSE471-orange)
![Semester](https://img.shields.io/badge/Semester-Fall%202026-informational)

---

## 🌐 Live Deployment

> **Render Deployment:** [https://vayelle-latest-demo.onrender.com](https://vayelle-latest-demo.onrender.com)  
> Configured via `Procfile` and `render.yaml` (`gunicorn run:app`, Python `3.13.0`, MongoDB Atlas).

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

# Team-Wise Feature Ownership and File Modification Guide

This section maps each team member's assigned features to their actual source files, MongoDB collections, external APIs, and practical live-modification hints. All paths reflect the existing repository architecture without moving files. Files used by multiple features are explicitly marked **(Shared)**.

---

### Practical Modification Tips

- **UI changes:** Identify the feature's Jinja2 HTML template in `app/templates/` and its linked CSS/JavaScript files first (check `app/templates/base.html` for globally loaded assets).
- **Feature logic:** Inspect the feature's Flask Blueprint route in `app/routes/` and its matching service helper in `app/services/`.
- **Database behavior:** Check the relevant MongoDB collection and getter/index helpers in `app/db.py` before altering query or document fields.
- **API changes:** Update and verify both the frontend `fetch()` request and the backend Flask JSON response together.
- **Shared files:** Check the **Shared Files and Cross-Feature Dependencies** table below before editing a shared file to avoid breaking another teammate's feature.
- **Pricing ownership:** Remember that **Diya** owns estimated total price calculation; keep `/api/price/calculate` and checkout validation synchronized with MongoDB costs.
- **Payment safety:** Preserve the existing SSLCommerz Sandbox session and server-side `verified_method()` validation flow in `app/sandbox_gateway.py` and `app/services/checkout_service.py`.
- **AI Preview safety:** Preserve the existing Cloudflare Workers AI integration and Free Tier daily quota safeguards in `app/cloudflare_ai_service.py` unless a change is explicitly required.
- **Minimal edits & verification:** Make the smallest relevant change instead of refactoring unrelated code, then re-test the affected route/page and browser console immediately after each edit.

---

## Athoy — Feature File Trees and Modification Guide

### Module 1: Shoe Discovery and Selection

#### Browse Shoes by Category

**Feature Overview:** Users browse footwear by gender-based audiences (`Men`, `Women`, `Kids`, `Unisex`) and shoe categories (`Sneakers`, `Casual`, `Formal`, `Loafers`, `Keds`, `Heels`, `Sandals`, `Boots`, `Oxfords`, `Flats`, `Slides`, `Running`, `Hiking`). Product records come from MongoDB with static catalog fallback, and product images are delivered via Cloudinary URLs (with showroom preview fallbacks).

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Browse Shoes by Category
├── app/
│   ├── routes/
│   │   ├── catalog.py              # (Shared) /explore, /category, /shoe/<shoe_id>, /api/products, /api/products/<product_id>
│   │   └── manager.py              # (Shared) /manager inventory upload & Cloudinary product image management
│   ├── services/
│   │   └── catalog_service.py      # (Shared) _merge_catalog_products, _prepare_catalog_product, _find_db_shoe
│   ├── catalog_utils.py            # (Shared) normalize_gender, gender_matches, normalize_category, category_for_product, product_shoe_type
│   ├── static_catalog.py           # (Shared) Fallback catalog records
│   ├── cloudinary_service.py       # (Shared) Cloudinary SDK config, image validation, SSRF protection, optimized delivery URLs
│   └── db.py                       # (Shared) get_shoes_collection()
├── app/templates/
│   ├── explore.html                # Main category-browsing page
│   ├── shoe_detail.html            # Individual product detail gateway
│   └── base.html                   # (Shared) Global layout & navigation dropdown
└── app/static/
    ├── css/
    │   └── gallery-concrete-theme.css  # (Shared) Gallery grid theme
    ├── js/
    │   └── vayelle_gallery_motion.js   # (Shared) Gallery animations/interactions
    └── images/
        └── showroom_previews/
            └── manifest.json       # Generated showroom preview path map
```

**File Purpose:**
- `app/routes/catalog.py`: Serves `/explore` HTML, legacy `/category` redirects, `/shoe/<shoe_id>` detail view, and JSON APIs (`/api/products`, `/api/products/<product_id>`).
- `app/services/catalog_service.py`: Deduplicates and merges MongoDB `shoes` records with `app/static_catalog.py` fallback records.
- `app/catalog_utils.py`: Normalizes audience/gender aliases and category slugs (e.g., `streetwear` -> `sneakers`, `dress-shoes` -> `formal`).
- `app/cloudinary_service.py`: Uploads direct files (`<= 10 MB`, magic-byte verified) and safe remote URLs to Cloudinary and produces optimized `f_auto, q_auto` HTTPS delivery URLs.
- `app/routes/manager.py`: Manager Portal endpoints for uploading shoe images and models to Cloudinary and storing records in MongoDB.
- `app/templates/explore.html` & `app/templates/shoe_detail.html`: Render filter chips, product cards, showroom previews, and customization entry links.

**Live Modification Hints:**
- **UI & layout:** Check `app/templates/explore.html` first (and `app/static/css/gallery-concrete-theme.css` for grid styling).
- **Filter behavior & category list:** Edit `known_categories` and filter loops in `explore()` / `api_products()` in `app/routes/catalog.py`, or alias rules in `app/catalog_utils.py`.
- **Database retrieval:** Inspect `app_db.get_shoes_collection()` usage in `app/routes/catalog.py` and `app/services/catalog_service.py`.
- **Image delivery:** Inspect `app/cloudinary_service.py` (requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `.env` for uploads).
- **Caution:** Changes to `app/catalog_utils.py` or `app/services/catalog_service.py` affect Budget Search (Diya), Recommendations (Khairul), Studio (Miftahul/Athoy), and Checkout (Khairul).

**Dependencies:** MongoDB `shoes` collection; Cloudinary SDK (`cloudinary>=1.40.0`); `requests`, `Pillow`; `app/static/images/showroom_previews/manifest.json`.

---

### Module 2: Shoe Configuration and Analysis

#### Material and Sole Selection

**Feature Overview:** Users pick upper materials and sole types inside the Design Studio and 3D Viewer. Options, availability flags (`is_active`, `available`, `is_selectable`), and `extra_cost` values are retrieved directly from MongoDB and applied visually to the 3D shoe model.

> **Ownership Note:** Athoy owns material and sole **selection, availability, and option retrieval**. Estimated total price calculation belongs to **Diya**.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Material and Sole Selection
├── app/
│   ├── routes/
│   │   └── studio.py                   # (Shared) /studio, /viewer, /api/studio/options
│   ├── services/
│   │   └── studio_service.py           # (Shared) _normalize_studio_option, _load_studio_options, _find_db_option
│   └── db.py                           # (Shared) get_materials_collection(), get_soles_collection()
├── app/templates/
│   ├── studio.html                     # (Shared) Material & sole selection controls in Design Studio
│   └── viewer.html                     # (Shared) Material & sole controls in 3D Viewer
└── app/static/
    ├── js/
    │   ├── studio_page.js              # (Shared) Studio UI binding for material/sole picks
    │   ├── viewer_page.js              # (Shared) Viewer UI binding for material/sole picks
    │   ├── vayelle_3d_materials.js     # 3D PBR material appearance (leather, suede, mesh, canvas, synthetic)
    │   └── vayelle_3d_soles.js         # 3D sole mesh swapping & profile styling
    └── models/
        └── soles/
            ├── manifest.json           # Sole model catalog metadata
            ├── chunky.glb
            ├── flat.glb
            ├── platform.glb
            ├── runner.glb
            └── wedge.glb
```

**File Purpose:**
- `app/services/studio_service.py`: Loads and normalizes documents from MongoDB `materials` and `soles` (`slug`, `name`, `extra_cost`, `available`, `is_active`, `is_selectable`, `sort_order`).
- `app/routes/studio.py`: Exposes `GET /api/studio/options` and passes `materials`, `soles`, and `options_status` into `studio.html` and `viewer.html`.
- `app/static/js/vayelle_3d_materials.js`: Updates roughness, metalness, and procedural surface feel on Three.js shoe meshes.
- `app/static/js/vayelle_3d_soles.js`: Loads and attaches sole GLBs from `app/static/models/soles/`.
- `app/static/js/studio_page.js` & `app/static/js/viewer_page.js`: Sync user selections with the 3D scene and `designState`.

**Live Modification Hints:**
- **UI changes:** Edit material/sole sections in `app/templates/studio.html` or `app/templates/viewer.html`.
- **JS selection & visual swap:** Inspect `app/static/js/vayelle_3d_materials.js`, `app/static/js/vayelle_3d_soles.js`, and event handlers in `studio_page.js` / `viewer_page.js`.
- **Backend retrieval / availability rules:** Edit `_normalize_studio_option()` and `_load_studio_options()` in `app/services/studio_service.py`.
- **Caution:** Do not rename `_find_db_option()` or `_resolve_material_and_sole_pricing()` in `app/services/studio_service.py` — Diya's price calculation (`/api/price/calculate`) and Khairul's cart/checkout (`/cart/add`, `/payment/initiate`) depend on them.

**Dependencies:** MongoDB `materials` and `soles` collections; Three.js (`r128`); `app/static/models/soles/manifest.json` and `.glb` assets.

---

### Module 3: Design Finalization, Community and Checkout

#### Decorative Elements Library and On-Foot Preview

**Feature Overview:** Users browse predefined 2D/3D decorative elements (stripes, floral brooches, crests, logos, borders, patches) sourced from MongoDB and local manifests, customize their color/finish in the floating control bar, and generate/preview their customized shoe on curated Men's and Women's on-foot lifestyle templates (with optional Cloudinary delivery and Cloudflare Workers AI preview generation).

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Decorative Elements Library and On-Foot Preview
├── app/
│   ├── routes/
│   │   └── studio.py                       # (Shared) /api/decorations, /api/ai-preview/status, /api/ai-preview/on-foot
│   ├── services/
│   │   └── studio_service.py               # (Shared) _load_studio_decorations()
│   ├── on_foot_templates.py                # On-foot background templates, gender/category matching, Cloudinary base URL helper
│   ├── cloudinary_service.py               # (Shared) Cloudinary delivery helpers
│   ├── cloudflare_ai_service.py            # (Shared) Cloudflare Workers AI (@cf/black-forest-labs/flux-2-klein-4b) on-foot preview
│   └── db.py                               # (Shared) get_design_assets_collection()
├── app/templates/
│   ├── studio.html                         # (Shared) Deco drawer, #studio3DDecoControls bar & color picker
│   └── partials/
│       └── ai_preview_modal.html           # On-foot / lifestyle AI preview modal markup
└── app/static/
    ├── css/
    │   ├── studio_inline.css               # (Shared) Decoration control bar & picker styles
    │   └── ai_preview.css                  # On-foot AI preview modal styles
    ├── js/
    │   ├── studio_page.js                  # (Shared) Deco selection, floating controls, color picker binding
    │   ├── vayelle_3d_decos.js             # Surface-conforming 3D GLB decoration placement & color/finish
    │   ├── vayelle_deco_sync.js            # (Shared) 2D <-> 3D decoration state synchronization
    │   └── vayelle_ai_preview.js           # Captures canvas snapshot & calls POST /api/ai-preview/on-foot
    ├── designs/
    │   └── metadata.json                   # Local 2D/3D decoration metadata manifest
    ├── images/
    │   └── on_foot/
    │       ├── mens_courtyard_minimal.jpg
    │       ├── mens_editorial_studio.jpg
    │       ├── mens_urban_street.jpg
    │       ├── womens_city_walkway.jpg
    │       ├── womens_editorial_studio.jpg
    │       └── womens_gallery_lounge.jpg
    └── models/
        └── decorations/
            └── manifest.json               # 3D decoration GLB manifest (32 .glb assets in folder)
```

**File Purpose:**
- `app/services/studio_service.py`: `_load_studio_decorations()` fetches active `design_assets` from MongoDB and additively merges new entries from `app/static/designs/metadata.json`.
- `app/routes/studio.py`: Serves `GET /api/decorations`, `GET /api/ai-preview/status`, and `POST /api/ai-preview/on-foot`.
- `app/on_foot_templates.py`: Defines Men's/Women's lifestyle template anchors, camera angles, and optional `ON_FOOT_CLOUDINARY_BASE_URL` CDN resolution.
- `app/static/js/vayelle_3d_decos.js`: Loads GLBs listed in `app/static/models/decorations/manifest.json` and projects them onto the shoe surface.
- `app/static/js/vayelle_ai_preview.js`: Sends the customized shoe snapshot to `/api/ai-preview/on-foot` without mutating `designState`.

**Live Modification Hints:**
- **Decoration library UI / color bar:** Inspect `app/templates/studio.html` (`#studio3DDecoControls`, `#studio3DDecoColorPicker`, `#studio3DDecoColorHex`) and `app/static/css/studio_inline.css`.
- **Adding/editing 3D decorations:** Update `app/static/models/decorations/manifest.json` and `app/static/designs/metadata.json` (and sync MongoDB `design_assets`).
- **On-foot preview modal & templates:** Inspect `app/templates/partials/ai_preview_modal.html`, `app/static/css/ai_preview.css`, `app/static/js/vayelle_ai_preview.js`, and `app/on_foot_templates.py`.
- **External AI generation:** Check `app/cloudflare_ai_service.py` (enforces a `10,000 Neurons/day` Free Tier safeguard).
- **Caution:** `vayelle_deco_sync.js` and `studio_page.js` are shared with Miftahul's 2D Canvas and Layer Simulation features.

**Dependencies:** MongoDB `design_assets` collection; Cloudinary SDK (optional `ON_FOOT_CLOUDINARY_BASE_URL` / `CLOUDINARY_ON_FOOT_BASE_URL`); Cloudflare Workers AI (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`); Three.js (`r128`).

---

#### 3D Shoe Viewer

**Feature Overview:** Users inspect customized 3D shoe GLB models in an interactive Three.js viewport with OrbitControls (rotate/zoom/pan), Draco/Meshopt decoding, contact shadows, lighting/environment presets, exploded assembly view, undo/redo history, and synchronized 3D decorations.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
3D Shoe Viewer
├── app/
│   ├── routes/
│   │   └── studio.py                       # (Shared) GET /viewer route
│   └── services/
│       └── studio_service.py               # (Shared) _load_studio_options()
├── app/templates/
│   └── viewer.html                         # Dedicated 3D viewer template
└── app/static/
    ├── css/
    │   └── full_3d_studio.css              # 3D viewer layout and control panel styles
    ├── js/
    │   ├── viewer_page.js                  # Page controller wiring UI controls to 3D engine
    │   ├── vayelle_3d_viewer.js            # Core Three.js scene, camera, lighting & render loop
    │   ├── vayelle_3d_decos.js             # (Shared) Surface-conforming 3D decorations
    │   ├── vayelle_3d_materials.js         # (Shared) PBR material application
    │   ├── vayelle_3d_soles.js             # (Shared) Sole variant mesh loader
    │   ├── vayelle_3d_contact_shadow.js    # (Shared) Soft ground contact shadows
    │   ├── vayelle_3d_environments.js      # Lighting & studio environment presets
    │   ├── vayelle_3d_history.js           # Undo/redo history stack for 3D edits
    │   ├── vayelle_assembly.js             # Exploded / assembled view controls
    │   ├── vayelle_gltf_loader.js          # (Shared) GLTF/GLB loader wrapper with decoder setup
    │   ├── vayelle_customizer_state.js     # (Shared) Shared customization state serialization
    │   ├── vayelle_deco_sync.js            # (Shared) 2D <-> 3D decoration sync
    │   ├── shoe_configs.js                 # (Shared) Per-model configuration presets
    │   ├── GLTFLoader.js                   # (Shared) Three.js GLTF loader
    │   ├── DRACOLoader.js                  # (Shared) Three.js Draco decoder loader
    │   ├── OrbitControls.js                # (Shared) Three.js camera orbit/zoom controls
    │   └── meshopt_decoder.js              # (Shared) Meshopt geometry decoder
    ├── draco/
    │   ├── draco_decoder.js
    │   ├── draco_decoder.wasm
    │   └── draco_wasm_wrapper.js
    └── models/
        ├── customizer_shoe.glb
        ├── sneaker.glb
        ├── sneaker/                        # ctar0403_shoe.glb, natali_pp_model.glb, solis_peel_01.glb
        ├── heel/                           # clover_heel.glb, nude_mule_sandal.glb
        ├── heel_realistic/                 # black-high-heel-shoe.glb
        ├── sneaker_realistic/              # MaterialsVariantsShoe.glb
        ├── imported/
        │   └── model_manifest.json         # Imported GLB catalog (19 .glb models)
        ├── soles/
        │   └── manifest.json               # Sole GLBs
        └── decorations/
            └── manifest.json               # 3D decoration GLBs
```

**File Purpose:**
- `app/routes/studio.py` (`viewer()`): Resolves the selected shoe (rejecting `regular` shoes without 3D models), loads materials/soles/decorations, and renders `viewer.html`.
- `app/static/js/vayelle_3d_viewer.js` & `viewer_page.js`: Initialize the Three.js scene, camera, lighting, and UI buttons.
- `app/static/js/vayelle_gltf_loader.js`: Configures `GLTFLoader` with local Draco decoders (`app/static/draco/`) and `meshopt_decoder.js`.
- `app/static/js/vayelle_3d_environments.js`, `vayelle_3d_contact_shadow.js`, `vayelle_assembly.js`, `vayelle_3d_history.js`: Handle studio lighting, shadows, exploded assembly, and undo/redo.

**Live Modification Hints:**
- **Viewer UI / layout:** Edit `app/templates/viewer.html` and `app/static/css/full_3d_studio.css`.
- **Camera, zoom, lighting, or render settings:** Inspect `app/static/js/vayelle_3d_viewer.js` and `app/static/js/vayelle_3d_environments.js`.
- **Model loading or decoder issues:** Check `app/static/js/vayelle_gltf_loader.js`, `app/static/js/shoe_configs.js`, and ensure decoder files remain intact in `app/static/draco/`.
- **Caution:** `vayelle_gltf_loader.js`, `DRACOLoader.js`, `GLTFLoader.js`, `OrbitControls.js`, `meshopt_decoder.js`, `shoe_configs.js`, and `vayelle_3d_decos.js` are also loaded by `app/templates/studio.html`.

**Dependencies:** Three.js `r128` (CDN) + local `GLTFLoader`, `DRACOLoader`, `OrbitControls`, `meshopt_decoder`; Draco WASM decoders in `app/static/draco/`; MongoDB `shoes`, `materials`, `soles`.

---

## Miftahul — Feature File Trees and Modification Guide

### Module 1: Shoe Discovery and Selection

#### Color Exploration and Suggestions

**Feature Overview:** Users explore shoe colors, inspect HEX/RGB/HSL metadata, generate harmony palettes (`complementary`, `analogous`, `triadic`, `monochromatic`, `split-complementary`) via The Color API (with offline mathematical harmony fallback), browse curated footwear combinations, and save palettes to Flask session and MongoDB.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Color Exploration and Suggestions
├── app/
│   ├── routes/
│   │   └── colors.py               # /choose-design, /colors, /customize-shoe, /api/color/*
│   ├── color_service.py            # The Color API client, offline harmony math, curated combinations, WCAG contrast
│   ├── static_catalog.py           # (Shared) Lists customizable shoes in Color Studio
│   └── db.py                       # (Shared) get_palettes_collection()
├── app/templates/
│   ├── choose_design.html          # Gateway choosing Explore vs Create Your Color
│   ├── colors.html                 # Color Studio UI, inline palette JS & Color-Blind Mode UI
│   └── base.html                   # (Shared) Loads global js/colors.js
└── app/static/
    └── js/
        ├── colors.js               # Global client-side color helper functions
        └── vayelle_color_picker.js # Shared color picker component loaded in Studio
```

**File Purpose:**
- `app/routes/colors.py`: Serves `/choose-design`, `/colors`, `/customize-shoe` (redirects palette straight into `/studio`), and JSON endpoints (`/api/color/info`, `/api/color/scheme`, `/api/color/contrast`, `/api/color/save-session`, `/api/color/palettes`).
- `app/color_service.py`: Calls `https://www.thecolorapi.com` with a 3-second timeout and falls back cleanly to mathematical color harmony calculations when offline; also stores `CURATED_SHOE_SUGGESTIONS`.
- `app/templates/colors.html`: Full interactive Color Studio interface and inline scripts for palette generation, saving, and applying to a shoe.
- `app/static/js/colors.js`: Global color utilities included from `base.html`.

**Live Modification Hints:**
- **Color Studio UI:** Edit `app/templates/colors.html` first.
- **Harmony modes, timeouts, or curated combos:** Inspect `app/color_service.py` (`COLOR_API_BASE`, `API_TIMEOUT`, `CURATED_SHOE_SUGGESTIONS`).
- **Saving/loading palettes:** Check `api_save_session_palette()` and `api_get_saved_palettes()` in `app/routes/colors.py`.
- **Bridge to Design Studio:** Inspect `customize_shoe()` in `app/routes/colors.py`, which maps palette colors to `upper`, `sole`, `toe`, `heel`, `laces`, and `stripe` query parameters and stores `session['active_palette']`.

**Dependencies:** MongoDB `palettes` collection; The Color API (`https://www.thecolorapi.com`, no API key required; offline fallback built in); `requests`.

---

### Module 2: Shoe Configuration and Analysis

#### Interactive 2D Design Canvas

**Feature Overview:** Users customize shoes on an interactive 2D Fabric.js canvas inside the Design Studio — adding, dragging, resizing, rotating, reordering, and deleting predefined decorative elements, plus undo/redo and canvas state serialization.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Interactive 2D Design Canvas
├── app/
│   ├── routes/
│   │   └── studio.py                       # (Shared) GET /studio, POST /api/products/<product_id>/studio-preview
│   └── services/
│       └── studio_service.py               # (Shared) _build_studio_context(), _load_studio_decorations()
├── app/templates/
│   └── studio.html                         # (Shared) Loads Fabric.js 5.3.1, canvas element & Studio controls
└── app/static/
    ├── css/
    │   ├── studio-redesign.css             # (Shared) Studio workspace layout & canvas framing
    │   └── studio_inline.css               # (Shared) Toolbar, panels & control styles
    ├── js/
    │   ├── canvas_editor.js                # Fabric.js canvas initialization, object manipulation & deco placement
    │   ├── realistic_shoe_2d.js            # 2D realistic shoe silhouette rendering layer
    │   ├── studio_page.js                  # (Shared) Coordinates 2D canvas, palettes, save/load & pricing calls
    │   ├── vayelle_customizer_state.js     # (Shared) Shared designState structure & serialization
    │   ├── vayelle_deco_sync.js            # (Shared) Synchronizes 2D Fabric objects with 3D decorations
    │   └── vayelle_color_picker.js         # (Shared) Color selection popover/control
    └── designs/
        └── metadata.json                   # (Shared) 2D artwork & decoration metadata
```

**File Purpose:**
- `app/templates/studio.html`: Loads Fabric.js `5.3.1` from CDN and renders the interactive 2D canvas workspace.
- `app/static/js/canvas_editor.js`: Initializes the Fabric.js canvas, handles drag/scale/rotate/layer actions, and exports serialized `fabric_json`.
- `app/static/js/realistic_shoe_2d.js`: Draws the realistic 2D shoe base layers behind/around user artwork.
- `app/static/js/vayelle_deco_sync.js`: Keeps 2D canvas decoration objects synchronized with 3D viewer decals.
- `app/static/js/vayelle_customizer_state.js`: Holds the canonical `designState` shape shared across 2D, 3D, and save endpoints.

**Live Modification Hints:**
- **Canvas UI & toolbar:** Check `app/templates/studio.html`, `app/static/css/studio-redesign.css`, and `app/static/css/studio_inline.css`.
- **Object drag/resize/rotate/add logic:** Edit `app/static/js/canvas_editor.js`.
- **Canvas <-> 3D sync:** Inspect `app/static/js/vayelle_deco_sync.js`.
- **State saving/loading:** Inspect `app/static/js/vayelle_customizer_state.js` and `studio_page.js` (also check `app/routes/designs.py` `api_save_design` if changing saved `design_state` keys).
- **Caution:** `studio_page.js`, `studio.html`, and `vayelle_customizer_state.js` are shared with Athoy (materials/soles/3D decos) and Diya (price calculation/save design).

**Dependencies:** Fabric.js `5.3.1` (CDN); MongoDB `design_assets` & `saved_designs` collections; `app/static/designs/metadata.json`.

---

### Module 3: Design Finalization, Community and Checkout

#### Live Design Preview and Layer Simulation

**Feature Overview:** The Design Studio keeps a live shoe preview synchronized with color, material, sole, and decoration edits, supports resetting designs, manages layer visibility/swapping, captures studio view thumbnails (`POST /api/products/<product_id>/studio-preview`), and also includes the Peel-off / Paint Art layer-reveal studio for 4 compatible sneakers.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Live Design Preview and Layer Simulation
├── app/
│   ├── routes/
│   │   └── studio.py                       # (Shared) /studio, /peel-off, /peel-off/<shoe_id>, /peel-reveal, POST /api/products/<product_id>/studio-preview
│   └── services/
│       └── studio_service.py               # (Shared) PEEL_OFF_COMPATIBLE_SNEAKERS, _build_studio_context()
├── app/templates/
│   ├── studio.html                         # (Shared) Live preview canvas, layer controls & reset button
│   ├── peel_off.html                       # Peel-off & Paint Art sneaker gallery
│   └── peel_reveal.html                    # Multi-stage layered peel-reveal showcase (0% -> 100%)
└── app/static/
    ├── css/
    │   ├── studio-redesign.css             # (Shared) Live preview layout
    │   ├── studio_inline.css               # (Shared) Layer toggles & preview controls
    │   └── peel-reveal.css                 # Peel-reveal stage styles
    ├── js/
    │   ├── studio_page.js                  # (Shared) Live preview updates, reset & thumbnail capture
    │   ├── vayelle_customizer_state.js     # (Shared) State synchronization across preview views
    │   ├── vayelle_deco_sync.js            # (Shared) Keeps decoration layers synced
    │   ├── vayelle_peel_paint.js           # Peel-off & paint layer interaction logic
    │   └── peel-reveal.js                  # Interactive layered stage swapper (0/25/50/75/100%)
    ├── images/
    │   ├── model_previews/                 # Runtime *_studio_{view}.jpg & static model previews
    │   └── peel_reveal/                    # Layered peel stage WebP/JPG assets & logo SVGs
    └── peel_off_paint/                     # Peel-off & paint art static assets
```

**File Purpose:**
- `app/static/js/studio_page.js`: Triggers live preview updates whenever colors, materials, soles, or decorations change, handles design reset, and uploads view snapshots to `/api/products/<product_id>/studio-preview`.
- `app/static/js/vayelle_customizer_state.js` & `vayelle_deco_sync.js`: Synchronize active design state and layer visibility between 2D and 3D views.
- `app/static/js/vayelle_peel_paint.js` & `peel-reveal.js`: Power layer peeling/painting and staged layer comparisons (`0%`, `25%`, `50%`, `75%`, `100%`).
- `app/routes/studio.py`: Serves `/peel-off`, `/peel-off/<shoe_id>`, `/peel-reveal`, and saves live JPEG captures via `save_product_studio_preview()`.

**Live Modification Hints:**
- **Live preview updates & reset button:** Inspect `app/static/js/studio_page.js` and `app/templates/studio.html`.
- **Layer synchronization:** Check `app/static/js/vayelle_deco_sync.js` and `app/static/js/vayelle_customizer_state.js`.
- **Peel-off layer swapping:** Inspect `app/static/js/vayelle_peel_paint.js`, `app/static/js/peel-reveal.js`, `app/templates/peel_reveal.html`, and `PEEL_OFF_COMPATIBLE_SNEAKERS` in `app/services/studio_service.py`.
- **Preview thumbnail capture:** Check `save_product_studio_preview()` in `app/routes/studio.py`.

**Dependencies:** Fabric.js `5.3.1`, Three.js `r128`; `app/static/images/model_previews/`, `app/static/images/peel_reveal/`, `app/static/peel_off_paint/`.

---

#### Color-Blind-Friendly Palette Mode

**Feature Overview:** Color Studio includes an Accessible Mode toggle providing color-blind-safe palettes for `deuteranopia`, `protanopia`, `tritanopia`, and `achromatopsia`, paired with non-color pattern overlays, labels, and icons plus WCAG 2.1 AA/AAA contrast checking.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Color-Blind-Friendly Palette Mode
├── app/
│   ├── routes/
│   │   └── colors.py           # (Shared) GET /api/color/accessible-palette, GET /api/color/contrast
│   └── color_service.py        # (Shared) get_accessible_palette(), calculate_contrast_ratio()
├── app/templates/
│   └── colors.html             # (Shared) Accessible Mode toggle, profile chips, CSS pattern overlays & inline JS
└── app/static/
    └── js/
        └── colors.js           # (Shared) Global client-side color helper functions
```

**File Purpose:**
- `app/color_service.py`: Computes accessible color sets with labels, icons, and patterns (`get_accessible_palette`) and WCAG 2.1 contrast ratios (`calculate_contrast_ratio`).
- `app/routes/colors.py`: Exposes `GET /api/color/accessible-palette?hex=...&profile=...` and `GET /api/color/contrast?c1=...&c2=...`.
- `app/templates/colors.html`: Contains the Accessible Mode UI switch (`#cb-mode-toggle-btn`), profile selector chips (`deuteranopia`, `protanopia`, `tritanopia`, `achromatopsia`), non-color pattern overlay CSS, and JS handlers (`toggleColorBlindMode()`, `loadAccessiblePalette()`, `applyAccessiblePaletteToActive()`).

**Live Modification Hints:**
- **Toggle UI, labels, icons, or CSS patterns:** Edit the Accessible Mode CSS and markup sections in `app/templates/colors.html`.
- **Client-side mode behavior:** Inspect `toggleColorBlindMode()` and `loadAccessiblePalette()` inside `app/templates/colors.html`.
- **Palette colors or WCAG contrast formulas:** Edit `get_accessible_palette()` and `calculate_contrast_ratio()` in `app/color_service.py`.

**Dependencies:** The Color API (`https://www.thecolorapi.com`, with offline fallback); built-in `math` module for luminance/contrast calculations.

---

## Diya — Feature File Trees and Modification Guide

### Module 1: Shoe Discovery and Selection

#### Budget-Based Shoe Search

**Feature Overview:** Users filter shoes within a minimum and maximum BDT price range. The backend validates numeric inputs and queries MongoDB `shoes` using `$gte` / `$lte` filters on the `base_price` field, sorted ascending by price.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Budget-Based Shoe Search
├── app/
│   ├── routes/
│   │   └── catalog.py              # (Shared) GET /budget route with min_price/max_price filtering
│   ├── services/
│   │   └── catalog_service.py      # (Shared) _prepare_catalog_product()
│   └── db.py                       # (Shared) get_shoes_collection()
└── app/templates/
    ├── budget.html                 # Budget search form (min/max inputs) & matching shoe cards
    └── base.html                   # (Shared) Global layout & bdt() currency formatter
```

**File Purpose:**
- `app/routes/catalog.py` (`budget()`): Validates `min_price` and `max_price` query params (rejects negative numbers, non-numeric input, and `min > max`), builds `query['base_price'] = {'$gte': ..., '$lte': ...}`, and queries MongoDB sorted by `base_price`.
- `app/templates/budget.html`: Displays minimum/maximum budget inputs, validation error messages, and filtered footwear cards with `base_price`.

**Live Modification Hints:**
- **Search inputs & card layout:** Edit `app/templates/budget.html`.
- **Validation & MongoDB query logic:** Edit `budget()` in `app/routes/catalog.py`.
- **Currency display (`৳`):** Check the `bdt()` context processor helper in `app/__init__.py`.
- **Note:** Unlike `/explore`, `/budget` currently queries MongoDB `shoes` directly (no static fallback when DB is offline).

**Dependencies:** MongoDB `shoes` collection (`base_price` field); Flask/Jinja2.

---

### Module 2: Shoe Configuration and Analysis

#### Estimated Price Calculation

**Feature Overview:** Dynamically calculates and server-side verifies the estimated shoe price using `base_price + material_cost + sole_cost + (deco_count * 150.0)` (with a minimum floor of `৳1,000` in `/api/price/calculate`). Material and sole extra costs are always re-read authoritatively from MongoDB to prevent client-side price spoofing.

> **Ownership Note:** Estimated total price calculation belongs to **Diya**. Athoy owns material/sole option selection and retrieval.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Estimated Price Calculation
├── app/
│   ├── routes/
│   │   ├── studio.py                   # (Shared) POST /api/price/calculate
│   │   └── checkout.py                 # (Shared) /cart/add & /payment/initiate price re-validation
│   ├── services/
│   │   ├── studio_service.py           # (Shared) _resolve_material_and_sole_pricing(), initial_estimated_price
│   │   ├── catalog_service.py          # (Shared) _find_db_shoe() for authoritative base_price lookup
│   │   └── checkout_service.py         # (Shared) _resolve_authoritative_cart_base_price()
│   ├── static_catalog.py               # (Shared) Fallback base_price lookup
│   └── db.py                           # (Shared) get_shoes_collection(), get_materials_collection(), get_soles_collection()
├── app/templates/
│   ├── studio.html                     # (Shared) Live estimated price display
│   └── checkout.html                   # (Shared) Checkout summary & delivery fee display
└── app/static/
    └── js/
        └── studio_page.js              # (Shared) Calls POST /api/price/calculate & updates designState.estimated_price
```

**File Purpose:**
- `app/routes/studio.py` (`api_calculate_price()`): Authoritative server-side pricing endpoint resolving `base_price` from MongoDB/static catalog, validating material/sole costs via `_resolve_material_and_sole_pricing()`, and adding `deco_count * 150.0`.
- `app/services/studio_service.py`: Computes `initial_estimated_price` on page load inside `_build_studio_context()` and validates material/sole pricing against MongoDB.
- `app/static/js/studio_page.js`: Sends `POST /api/price/calculate` and updates the live UI price and `designState.estimated_price`.
- `app/routes/checkout.py` & `app/services/checkout_service.py`: Re-verify authoritative `base_price`, `material_cost`, `sole_cost`, and `decoration_cost` before adding to cart or starting payment.

**Live Modification Hints:**
- **Pricing formula / decoration unit cost:** Edit `api_calculate_price()` in `app/routes/studio.py` **and** keep `cart_add()` / `payment_initiate()` in `app/routes/checkout.py` and `_build_studio_context()` in `app/services/studio_service.py` in sync (currently `deco_unit_cost = 150.0` in all three places).
- **Frontend display & fetch call:** Inspect `studio_page.js` around `fetch('/api/price/calculate', ...)` and `app/templates/studio.html`.
- **Caution:** Do not trust client-supplied prices; always keep MongoDB re-validation active in both `/api/price/calculate` and checkout routes.

**Dependencies:** MongoDB `shoes`, `materials`, `soles` collections; `app/static_catalog.py`.

---

### Module 3: Design Finalization, Community and Checkout

#### Material Recommendations and Save Designs

**Feature Overview:** Recommends affordable materials within the user's budget (both rule-based budget filtering and Gemini-powered contextual suggestions using selectable MongoDB materials). Users can also save, update, reload, and delete their customized shoe designs (including shoe, colors, material, sole, decorations, thumbnail, and estimated price) in MongoDB.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Material Recommendations and Save Designs
├── app/
│   ├── routes/
│   │   ├── studio.py                   # (Shared) POST /api/materials/recommend, POST /api/studio/suggest-materials
│   │   └── designs.py                  # (Shared) /my-designs, POST /api/designs/save, GET/DELETE /api/designs/<design_id>
│   ├── services/
│   │   ├── studio_service.py           # (Shared) _load_studio_options() for selectable MongoDB materials
│   │   └── design_service.py           # (Shared) _store_design_thumbnail() (Cloudinary first, local fallback)
│   ├── gemini_service.py               # (Shared) suggest_studio_materials() Gemini API advisor
│   ├── cloudinary_service.py           # (Shared) upload_design_thumbnail()
│   ├── auth_utils.py                   # (Shared) @login_required, get_current_user()
│   └── db.py                           # (Shared) get_saved_designs_collection(), get_materials_collection()
├── app/templates/
│   ├── studio.html                     # (Shared) Budget material advisor & Save Design button
│   └── saved_designs.html              # User's private saved designs dashboard
└── app/static/
    ├── css/
    │   └── gallery-concrete-theme.css  # (Shared) Saved designs card grid theme
    ├── js/
    │   ├── studio_page.js              # (Shared) Sends save & material-suggestion requests
    │   └── vayelle_gallery_motion.js   # (Shared) Card interactions
    └── images/
        └── custom_design_previews/
            └── manifest.json           # Reconstructed side-profile WebP previews
```

**File Purpose:**
- `app/routes/studio.py`:
  - `POST /api/materials/recommend`: Budget margin check (`max_budget - base_price`) against a static material list.
  - `POST /api/studio/suggest-materials`: Queries selectable MongoDB materials and sends user preferences, budget, and design context to `gemini_service.suggest_studio_materials()`.
- `app/routes/designs.py`: Handles `/my-designs` page, saving/updating designs (`POST /api/designs/save`), loading designs (`GET /api/designs/<design_id>`), and deleting owned designs (`DELETE /api/designs/<design_id>`).
- `app/services/design_service.py`: Validates base64 thumbnails (<= 5 MB, magic bytes) and uploads to Cloudinary (falling back to `app/static/uploads/design_thumbnails/`).

**Live Modification Hints:**
- **Material advisor logic (Gemini):** Edit `suggest_studio_materials()` in `app/gemini_service.py` and `api_studio_suggest_materials()` in `app/routes/studio.py`.
- **Rule-based budget material filter:** Edit `api_recommend_materials()` in `app/routes/studio.py`. *(Note: this endpoint currently uses an inline `MATERIALS` list rather than MongoDB `materials`.)*
- **Saved design schema / CRUD:** Edit `api_save_design()`, `api_get_design()`, and `api_delete_design()` in `app/routes/designs.py`.
- **Saved designs UI:** Edit `app/templates/saved_designs.html`.

**Dependencies:** MongoDB `saved_designs` and `materials` collections; Google Gemini API (`GEMINI_API_KEY`); Cloudinary SDK (optional for thumbnails); `app/static/images/custom_design_previews/manifest.json`.

---

#### Outfit Analysis with Gemini Vision

**Feature Overview:** Analyzes an uploaded outfit photo via Google Gemini Vision REST API, identifying dominant colors, target gender, and broad style characteristics. Structured JSON results are cached in the Flask session and persisted in MongoDB `outfit_analyses` for downstream shoe recommendations.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Outfit Analysis with Gemini Vision
├── app/
│   ├── routes/
│   │   └── outfit.py               # (Shared) GET /outfit-analysis, POST /api/outfit/analyze, POST /api/outfit/occasion
│   ├── services/
│   │   └── outfit_service.py       # (Shared) _is_complete_outfit_analysis(), _ensure_fresh_outfit_analysis(), _UPLOAD_FOLDER
│   ├── gemini_service.py           # (Shared) analyze_outfit_image(), model candidates, MIME detection, JSON parser
│   ├── auth_utils.py               # (Shared) get_current_user()
│   └── db.py                       # (Shared) get_outfit_analyses_collection()
└── app/templates/
    └── outfit_analysis.html        # Analysis trigger, dominant colors, style traits & AI concept triggers
```

**File Purpose:**
- `app/gemini_service.py`: Detects image MIME type via magic bytes, sends base64 image + prompt to Gemini Vision REST API (candidate fallback list configurable via `GEMINI_VISION_MODEL`), strips code fences, and parses structured JSON.
- `app/routes/outfit.py`: Serves `/outfit-analysis`, triggers `analyze_outfit_image()` on `POST /api/outfit/analyze`, caches the result in `session['outfit_analysis']`, and inserts a document into MongoDB `outfit_analyses`.
- `app/services/outfit_service.py`: Validates completeness of cached analysis (`target_gender` present) and refreshes legacy entries when the uploaded file is still on disk.

**Live Modification Hints:**
- **Analysis results UI:** Edit `app/templates/outfit_analysis.html`.
- **Gemini prompt, response schema, or model order:** Edit `DEFAULT_GEMINI_VISION_MODELS` and `analyze_outfit_image()` in `app/gemini_service.py`.
- **Session caching & DB persistence:** Edit `api_analyze_outfit()` in `app/routes/outfit.py`.
- **Caution:** Do not remove `target_gender` or color fields from the analysis output — Khairul's `/recommendations` ranking depends on them.

**Dependencies:** MongoDB `outfit_analyses` collection; Google Gemini Vision API (`GEMINI_API_KEY`, optional `GEMINI_VISION_MODEL`); `requests`.

---

## Khairul — Feature File Trees and Modification Guide

### Module 1: Shoe Discovery and Selection

#### Outfit Image Upload

**Feature Overview:** Users upload an outfit image (`JPG`, `JPEG`, or `PNG`) for styling analysis. The backend enforces extension, magic-byte, Pillow decode/verify, 32-megapixel, and 5 MB file-size checks before saving the image with a UUID filename under `app/static/uploads/outfits/` (gitignored) and storing metadata in session.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Outfit Image Upload
├── app/
│   ├── routes/
│   │   └── outfit.py               # (Shared) GET/POST /outfit-upload, POST /outfit-upload/clear
│   ├── services/
│   │   └── outfit_service.py       # (Shared) _UPLOAD_FOLDER, _MAX_SIZE (5 MB), _ALLOWED_EXT, _magic_type(), _fmt_size()
│   └── auth_utils.py               # (Shared) get_current_user()
└── app/templates/
    └── outfit_upload.html          # Drag-and-drop/file upload UI, occasion/style selectors & preview
```

**File Purpose:**
- `app/routes/outfit.py` (`outfit_upload()`, `outfit_upload_clear()`): Handles multipart file upload (`outfit_image`), rejects invalid extensions/MIME magic bytes/corrupt images/oversized files (`400`/`413`/`415`), saves UUID-named file, sets session keys, and supports deleting/clearing the uploaded photo.
- `app/services/outfit_service.py`: Defines `_ALLOWED_EXT = {'jpg', 'jpeg', 'png'}`, `_MAX_SIZE = 5 * 1024 * 1024`, `_magic_type()`, and `_UPLOAD_FOLDER`.
- `app/templates/outfit_upload.html`: Provides the upload form, occasion/women's shoe style preferences, and live image preview before proceeding to `/outfit-analysis`.

**Live Modification Hints:**
- **Upload UI & preview:** Edit `app/templates/outfit_upload.html`.
- **File size limit or allowed extensions:** Edit `_MAX_SIZE`, `_ALLOWED_EXT`, and `_magic_type()` in `app/services/outfit_service.py`.
- **Image validation & security checks:** Edit `outfit_upload()` in `app/routes/outfit.py` (includes Pillow `verify()` + `load()` and 32 MP cap).
- **Note:** `app/static/uploads/outfits/` is intentionally ignored by `.gitignore` and must never be committed.

**Dependencies:** `Pillow>=10.0` (image integrity & pixel cap); Flask session; `app/static/uploads/outfits/` (local runtime directory).

---

### Module 2: Shoe Configuration and Analysis

#### Shoe Size Guide

**Feature Overview:** Users enter their foot length in centimeters (`18–34 cm`) to find the closest EU/UK/US (Men/Women)/CM shoe size from a standardized size chart. The selected size is saved in Flask session, and logged-in users can also persist their preferred EU size in their MongoDB profile.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Shoe Size Guide
├── app/
│   ├── routes/
│   │   ├── catalog.py              # (Shared) GET /size-guide, POST /size-guide/find
│   │   └── account.py              # (Shared) GET /profile, POST /profile/update (persists preferred_size)
│   ├── services/
│   │   └── catalog_service.py      # (Shared) _find_size(cm)
│   ├── size_chart.py               # (Shared) SIZE_CHART (EU 35–47) & size_row()
│   └── db.py                       # (Shared) get_users_collection()
└── app/templates/
    ├── size_guide.html             # Interactive calculator calling /size-guide/find & chart table
    └── profile.html                # User profile form for saving usual preferred EU size
```

**File Purpose:**
- `app/size_chart.py`: Single source of truth for `SIZE_CHART` rows (`eu`, `uk`, `us_m`, `us_w`, `cm`) from EU 35 to EU 47.
- `app/services/catalog_service.py` (`_find_size(cm)`): Finds the closest `SIZE_CHART` row by minimum absolute difference in cm.
- `app/routes/catalog.py`: Renders `/size-guide` and handles AJAX `POST /size-guide/find`, storing `shoe_size_eu`, `shoe_size_uk`, `shoe_size_us_m`, `shoe_size_us_w`, and `shoe_size_cm` in session.
- `app/routes/account.py`: Validates `preferred_size` against `SIZE_CHART` and persists it to MongoDB `users.preferred_size` and `session['shoe_size_eu']`.

**Live Modification Hints:**
- **Calculator UI & size table:** Edit `app/templates/size_guide.html`.
- **Size chart values:** Edit `SIZE_CHART` in `app/size_chart.py`.
- **Matching formula:** Edit `_find_size()` in `app/services/catalog_service.py`.
- **Profile persistence:** Edit `profile_update()` in `app/routes/account.py` and `app/templates/profile.html`.
- **Caution:** `SIZE_CHART` is also used to validate checkout sizes in `app/routes/checkout.py`.

**Dependencies:** MongoDB `users` collection (`preferred_size`); Flask session.

---

#### SSLCommerz Sandbox Payment

**Feature Overview:** Attaches the chosen EU shoe size and authoritative pricing to the order, creates a `PENDING` order in MongoDB, opens a hosted **SSLCommerz Sandbox** payment session (dummy money only), handles success/fail/cancel/IPN callbacks with server-side transaction validation, and updates order status to `PAID` / `CONFIRMED` or `FAILED` / `CANCELLED`.

**Implementation Status:** Found *(Note: `payment_demo.html` exists at repository root, while active routes in `app/routes/checkout.py` use the live SSLCommerz Sandbox flow and render `payment_fail.html` with a `503` setup message if credentials are unset.)*

**Feature-Wise File Tree:**

```text
SSLCommerz Sandbox Payment
├── app/
│   ├── routes/
│   │   ├── checkout.py             # /checkout, POST /cart/add, POST /payment/initiate, /payment/success, /payment/fail, /payment/cancel, POST /payment/ipn
│   │   └── account.py              # (Shared) GET /order-history
│   ├── services/
│   │   ├── checkout_service.py     # _resolve_authoritative_cart_base_price, _verify_and_confirm_order, _sync_paid_session, _end_payment
│   │   └── studio_service.py       # (Shared) _resolve_material_and_sole_pricing()
│   ├── sandbox_gateway.py          # SSLCommerz Sandbox REST session & validation API client + IPN hash verification
│   ├── size_chart.py               # (Shared) Validates selected EU size
│   └── db.py                       # (Shared) get_orders_collection()
└── app/templates/
    ├── checkout.html               # Order summary, size selector, shipping form & delivery options
    ├── payment_success.html        # Verified payment receipt
    ├── payment_fail.html           # Failed / cancelled / misconfigured payment view
    └── order_history.html          # Logged-in customer order history
```

**File Purpose:**
- `app/sandbox_gateway.py`: Calls `https://sandbox.sslcommerz.com/gwprocess/v4/api.php` (`start_session`) and `validationserverAPI.php` (`verified_method`) with strict host allowlist validation and `verify_ipn_hash()`.
- `app/routes/checkout.py`: Manages session cart (`/cart/add`), order creation & gateway redirect (`/payment/initiate`), PRG-safe `/payment/success`, `/payment/fail`, `/payment/cancel`, and webhook `POST /payment/ipn`.
- `app/services/checkout_service.py`: Verifies transactions server-side and atomically transitions MongoDB `orders` from `PENDING` to `PAID` / `CONFIRMED` (preventing double confirmation or tampering).

**Live Modification Hints:**
- **Checkout form & summary UI:** Edit `app/templates/checkout.html`.
- **Success/failure receipt pages:** Edit `app/templates/payment_success.html` and `app/templates/payment_fail.html`.
- **Cart, initiation, or callback flow:** Edit `app/routes/checkout.py`.
- **Transaction verification & order updates:** Edit `_verify_and_confirm_order()` in `app/services/checkout_service.py` and `verified_method()` in `app/sandbox_gateway.py`.
- **Testing callbacks locally:** External SSLCommerz servers cannot reach `http://127.0.0.1:5000`; set `PAYMENT_BASE_URL` in `.env` to a public tunnel/deployment URL.
- **Caution:** Never skip server-side `verified_method()` validation or authoritative pricing checks.

**Dependencies:** MongoDB `orders` collection (unique index on `tran_id`); SSLCommerz Sandbox API (`SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASS`, optional `PAYMENT_BASE_URL`); `requests`.

---

### Module 3: Design Finalization, Community and Checkout

#### Smart Shoe Recommendations

**Feature Overview:** Recommends footwear from the MongoDB/static catalog by matching outfit analysis results (target gender, dominant colors, style traits) plus user-selected occasion and women's shoe style preferences. Also supports generating and iteratively modifying AI shoe concept images via Cloudflare Workers AI linked back into Design Studio.

**Implementation Status:** Found *(Note: Outfit-analysis matching with occasion/style/gender ranking and AI concepts is fully implemented. Saved user profile preferences such as `style_pref` are stored in `users`, though `/recommendations` currently ranks primarily from outfit analysis + URL/session overrides rather than reading `users.style_pref` directly.)*

**Feature-Wise File Tree:**

```text
Smart Shoe Recommendations
├── app/
│   ├── routes/
│   │   ├── outfit.py               # (Shared) GET /recommendations, POST /api/outfit/occasion, POST /api/outfit/generate-shoe-concepts, POST /api/outfit/modify-concept
│   │   └── account.py              # (Shared) /profile (stores user style_pref)
│   ├── services/
│   │   ├── outfit_service.py       # (Shared) _filter_and_rank_recommendations(), _ensure_fresh_outfit_analysis(), _find_ai_concept()
│   │   └── catalog_service.py      # (Shared) _merge_catalog_products(), get_studio_catalog_shoes()
│   ├── cloudflare_ai_service.py    # (Shared) generate_outfit_shoe_concepts(), modify_outfit_shoe_concept()
│   └── db.py                       # (Shared) get_shoes_collection(), get_outfit_analyses_collection()
├── app/templates/
│   └── recommendations.html        # Matched shoes grid, filters/sorting & AI concept cards
└── app/static/
    ├── css/
    │   └── gallery-concrete-theme.css  # (Shared) Recommendations grid styling
    └── js/
        └── vayelle_gallery_motion.js   # (Shared) Card interactions
```

**File Purpose:**
- `app/routes/outfit.py` (`recommendations()`): Merges catalog shoes, runs `_filter_and_rank_recommendations()`, supports sorting (`best_match`, `price_asc`, `price_desc`, `name_asc`), and passes matching AI concepts to the template.
- `app/services/outfit_service.py`: Filters and scores shoes against target gender, occasion, women's shoe style, and outfit style.
- `app/cloudflare_ai_service.py`: Generates and edits outfit-matched shoe concept previews saved under `app/static/uploads/ai_concepts/`.

**Live Modification Hints:**
- **Recommendations UI & filter chips:** Edit `app/templates/recommendations.html`.
- **Scoring & matching algorithm:** Edit `_filter_and_rank_recommendations()` in `app/services/outfit_service.py`.
- **Sorting or query params:** Edit `recommendations()` in `app/routes/outfit.py`.
- **AI shoe concept generation/editing:** Inspect `app/cloudflare_ai_service.py` (`generate_outfit_shoe_concepts`, `modify_outfit_shoe_concept`).

**Dependencies:** MongoDB `shoes` and `outfit_analyses` collections; Cloudflare Workers AI (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`); `app/static/images/showroom_previews/manifest.json`.

---

#### Community Design Showcase and Remix

**Feature Overview:** Users publish saved designs (with explicit consent and optional anonymous attribution) to a public gallery. Others can browse, sort (`popular`, `remix`, newest), like, bookmark favorites to their profile, and remix any design into their own private copy while preserving the original post and crediting its creator.

**Implementation Status:** Found

**Feature-Wise File Tree:**

```text
Community Design Showcase and Remix
├── app/
│   ├── routes/
│   │   └── designs.py                  # (Shared) /community, /community/design/<gallery_id>, /api/community/{publish,like,favorite,remix}
│   ├── services/
│   │   └── design_service.py           # (Shared) _store_design_thumbnail()
│   ├── auth_utils.py                   # (Shared) @login_required, get_current_user()
│   └── db.py                           # (Shared) get_gallery_collection(), get_saved_designs_collection(), get_users_collection()
├── app/templates/
│   ├── community.html                  # Public gallery showcase with sorting, like, favorite & remix buttons
│   └── community_detail.html           # Individual community design detail view
└── app/static/
    ├── css/
    │   └── gallery-concrete-theme.css  # (Shared) Gallery grid theme
    ├── js/
    │   └── vayelle_gallery_motion.js   # (Shared) Card hover/motion effects
    └── images/
        └── custom_design_previews/
            └── manifest.json           # (Shared) Reconstructed side-profile WebP previews
```

**File Purpose:**
- `app/routes/designs.py`:
  - `GET /community` & `GET /community/design/<gallery_id>`: Render public gallery posts (`is_public: True`).
  - `POST /api/community/publish`: Enforces `publish_consent=True`, respects `display_profile` (`Anonymous Designer` when false), never exposes email/phone.
  - `POST /api/community/like/<gallery_id>`: Atomic like/unlike toggle using `$addToSet` / `$pull` on `liked_by` and updated `likes_count`.
  - `POST /api/community/favorite/<gallery_id>`: Toggles bookmarked IDs in `users.favorites`.
  - `POST /api/community/remix/<gallery_id>`: Inserts a brand-new copy in `saved_designs` with `remix_of` and `remix_attribution`, increments `remix_count` on the original without modifying it.

**Live Modification Hints:**
- **Gallery grid & detail UI:** Edit `app/templates/community.html` and `app/templates/community_detail.html`.
- **Sorting, likes, favorites, or remix logic:** Edit the corresponding endpoint in `app/routes/designs.py`.
- **Privacy controls:** Inspect `api_publish_design()` in `app/routes/designs.py` before altering fields stored in `gallery_posts`.

**Dependencies:** MongoDB `gallery_posts`, `saved_designs`, and `users` collections; Cloudinary SDK (optional for thumbnails); `app/static/images/custom_design_previews/manifest.json`.

---

# Shared Files and Cross-Feature Dependencies

Modifying these shared files can affect multiple team members at once. Verify all listed dependents after making changes.

| Shared File | Dependent Members / Features | Controls | Potential Side Effects | What to Verify After Editing |
|---|---|---|---|---|
| `app/__init__.py` | **All Members** (all 14 Blueprints) | Flask app factory, Blueprint registration, `bdt()` helper, global nav catalog, `404`/`403` handlers | Breaking an import or context processor breaks the entire app | Run `python run.py`, load `/`, `/explore`, `/studio`, `/colors`, `/checkout` |
| `app/db.py` | **All Members** | MongoDB client singleton, TLS CA (`certifi`), `check_db_connection()`, collection getters & indexes | Changing connection or collection helper names crashes DB-backed routes | Run `python manage.py test-db` and check affected pages |
| `app/auth_utils.py` | **Diya** (save designs), **Khairul** (community, profile, orders), **Manager** | Password hashing, `get_current_user()`, `@login_required`, `@manager_required` | Auth regressions can lock out users or expose private actions | Test login, `/my-designs`, `/community` like/remix, `/profile` |
| `app/catalog_utils.py` | **Athoy** (category browse), **Diya** (budget), **Khairul** (recommendations, checkout) | Gender/category normalization, `product_shoe_type()`, `enrich_product()` | Misclassifying shoes hides products or disables 3D Studio access | Check `/explore`, `/api/products`, and `/studio` |
| `app/services/catalog_service.py` | **Athoy** (category browse), **Diya** (budget, price calc), **Khairul** (size guide, recommendations, checkout) | Catalog merging/deduplication, `_find_db_shoe()`, `_find_size()` | Altered deduplication or lookup keys break product pages and pricing | Check `/explore`, `/shoe/<id>`, `/size-guide`, `/checkout` |
| `app/services/studio_service.py` | **Athoy** (materials, soles, decos), **Miftahul** (2D canvas, preview), **Diya** (price calc, material advisor), **Khairul** (checkout price validation) | `_load_studio_options()`, `_load_studio_decorations()`, `_resolve_material_and_sole_pricing()`, `_build_studio_context()` | Changing option normalization or pricing breaks Studio, price calc, and checkout | Test `/studio`, `/viewer`, `/api/studio/options`, `/api/price/calculate`, `/cart/add` |
| `app/routes/studio.py` | **Athoy** (materials, soles, decos, 3D viewer, on-foot preview), **Miftahul** (2D canvas, preview, peel-off), **Diya** (price calc, material advisor) | `/studio`, `/viewer`, `/peel-off`, `/api/studio/*`, `/api/decorations`, `/api/price/calculate`, `/api/ai-preview/*` | Endpoint or payload changes break Studio UI, 3D Viewer, or pricing | Open `/studio`, `/viewer`, and test price + decoration APIs |
| `app/routes/designs.py` | **Diya** (save designs), **Khairul** (community showcase & remix) | `/my-designs`, `/community`, `/api/designs/*`, `/api/community/*` | Changing `saved_designs` fields breaks remixing or thumbnail display | Test saving a design, publishing, liking, and remixing |
| `app/routes/outfit.py` & `app/services/outfit_service.py` | **Diya** (Gemini outfit analysis), **Khairul** (outfit upload, smart recommendations) | `/outfit-upload`, `/outfit-analysis`, `/recommendations`, `/api/outfit/*` | Altering session keys (`outfit_filename`, `outfit_analysis`) breaks the pipeline | Test upload -> analyze -> recommendations end-to-end |
| `app/cloudinary_service.py` | **Athoy** (catalog images, on-foot), **Diya** (design thumbnails), **Manager** | Cloudinary SDK upload, magic-byte validation, SSRF guard, delivery URLs | Breaks image uploads and product/thumbnail rendering | Verify uploads with Cloudinary keys and safe fallback without keys |
| `app/gemini_service.py` | **Diya** (outfit analysis, material suggestions) | Gemini Vision REST calls, JSON parsing, material advisor | Prompt/schema edits break `/outfit-analysis` and `/recommendations` | Test `POST /api/outfit/analyze` and `POST /api/studio/suggest-materials` |
| `app/cloudflare_ai_service.py` | **Athoy** (on-foot AI preview), **Khairul** (outfit shoe concepts) | Cloudflare Workers AI Flux model calls & 10,000 Neurons/day cap | Exceeding free-tier guard or breaking payloads halts AI previews | Check `GET /api/ai-preview/status` and quota flags |
| `app/size_chart.py` | **Khairul** (size guide, profile, checkout) | `SIZE_CHART` (EU 35–47) & `size_row()` | Invalidating rows breaks size validation in profile & checkout | Test `/size-guide`, `/profile/update`, `/cart/add` |
| `app/templates/base.html` | **All Members** | Navbar, footer, flash messages, global CSS/JS (`colors.js`, `main.js`, `data.js`, `store.js`) | Broken tags or script errors affect every rendered page | Spot-check `/`, `/explore`, `/studio`, `/colors`, `/checkout` |
| `app/templates/studio.html` & `app/static/js/studio_page.js` | **Athoy** (materials, soles, decos, on-foot), **Miftahul** (2D canvas, live preview), **Diya** (price calc, material advisor, save design) | Entire Design Studio workspace & client-side orchestration | JS syntax errors break 2D canvas, 3D preview, pricing, and save together | Open browser DevTools console on `/studio` and verify zero errors |
| `app/static/js/vayelle_customizer_state.js` & `vayelle_deco_sync.js` | **Athoy** (3D viewer/decos), **Miftahul** (2D canvas, live preview) | Shared `designState` schema & 2D <-> 3D decoration sync | Breaking key names causes desync or lost decorations on reload | Test adding a deco in 2D, switching to 3D, saving, and reloading |
| `app/static/css/gallery-concrete-theme.css` & `js/vayelle_gallery_motion.js` | **Athoy** (`/explore`), **Diya** (`/my-designs`), **Khairul** (`/recommendations`, `/community`) | Shared gallery card grid layout and motion | CSS tweaks affect all four gallery pages | Check `/explore`, `/my-designs`, `/recommendations`, `/community` |

---

# Live Modification Quick Reference

> **Warning:** Modifying **shared files** (such as `app/routes/studio.py`, `app/services/studio_service.py`, `app/static/js/studio_page.js`, `app/db.py`, or `app/templates/base.html`) can affect features owned by other team members. Always check the shared dependencies table above before editing.

| Modification Task | First File(s) to Inspect | Related Files | Important Caution |
|---|---|---|---|
| Change page layout or frontend design | Target template in `app/templates/` & `app/templates/base.html` | `app/static/css/vayelle-design-system.css`, `gallery-concrete-theme.css`, `studio-redesign.css` | Shared CSS/base changes affect all pages |
| Change button behavior or JavaScript interactions | Feature script (`studio_page.js`, `viewer_page.js`, `canvas_editor.js`, or inline `<script>` in template) | `app/static/js/main.js`, `app/static/js/vayelle_gallery_motion.js` | Check browser console for errors after edits |
| Change shoe category filtering | `app/routes/catalog.py` (`explore`, `api_products`) | `app/catalog_utils.py`, `app/services/catalog_service.py`, `app/templates/explore.html` | Keep alias rules consistent across routes |
| Change budget search | `app/routes/catalog.py` (`budget`) | `app/templates/budget.html`, `app/db.py` | Validate `min_price <= max_price` and non-negative inputs |
| Change material or sole selection | `app/services/studio_service.py` (`_load_studio_options`) | `app/routes/studio.py`, `app/static/js/vayelle_3d_materials.js`, `vayelle_3d_soles.js` | Preserves MongoDB `extra_cost` & `is_selectable` used by pricing & checkout |
| Change estimated price calculation | `app/routes/studio.py` (`api_calculate_price`) | `app/services/studio_service.py`, `app/routes/checkout.py`, `app/static/js/studio_page.js` | Keep `deco_unit_cost` & MongoDB re-validation in sync everywhere |
| Change Fabric.js canvas behavior | `app/static/js/canvas_editor.js` | `app/static/js/realistic_shoe_2d.js`, `vayelle_deco_sync.js`, `app/templates/studio.html` | Keep `fabric_json` schema compatible with saved designs |
| Change color suggestions or accessible palettes | `app/color_service.py` | `app/routes/colors.py`, `app/templates/colors.html`, `app/static/js/colors.js` | Keep offline mathematical fallback working when API times out |
| Change 3D viewer or decoration behavior | `app/static/js/vayelle_3d_viewer.js`, `vayelle_3d_decos.js` | `app/static/js/viewer_page.js`, `vayelle_gltf_loader.js`, `app/static/models/decorations/manifest.json` | Do not break Draco paths in `app/static/draco/` |
| Change Gemini outfit analysis | `app/gemini_service.py` (`analyze_outfit_image`) | `app/routes/outfit.py`, `app/services/outfit_service.py`, `app/templates/outfit_analysis.html` | Preserve `target_gender` and color fields needed by recommendations |
| Change material recommendations | `app/routes/studio.py` (`api_recommend_materials`, `api_studio_suggest_materials`) | `app/gemini_service.py` (`suggest_studio_materials`), `app/services/studio_service.py` | `api_recommend_materials` uses an inline list; Gemini advisor uses MongoDB |
| Change shoe recommendations | `app/services/outfit_service.py` (`_filter_and_rank_recommendations`) | `app/routes/outfit.py`, `app/templates/recommendations.html`, `app/cloudflare_ai_service.py` | Depends on `session['outfit_analysis']` format |
| Change community and remix functionality | `app/routes/designs.py` | `app/templates/community.html`, `community_detail.html`, `app/services/design_service.py` | Never mutate original post on remix; preserve consent & anonymity rules |
| Change shoe size calculation | `app/size_chart.py` & `app/services/catalog_service.py` (`_find_size`) | `app/routes/catalog.py`, `app/routes/account.py`, `app/templates/size_guide.html` | `SIZE_CHART` also validates checkout & profile sizes |
| Change payment success/failure handling | `app/routes/checkout.py` (`payment_success`, `payment_fail`, `payment_cancel`, `payment_ipn`) | `app/services/checkout_service.py`, `app/sandbox_gateway.py`, `app/templates/payment_*.html` | Never bypass server-side `verified_method()` validation |
| Change MongoDB retrieval or updates | `app/db.py` & feature route/service file | `config.py`, `manage.py` | Keep index creation and error handling safe when DB is unreachable |
| Change Cloudinary image handling | `app/cloudinary_service.py` | `app/routes/manager.py`, `app/services/design_service.py`, `app/on_foot_templates.py` | Preserve SSRF protection, magic-byte check, and `10 MB` limit |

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
