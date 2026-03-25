# Changelog

All notable changes to this project are recorded here with dates (YYYY-MM-DD).

---

## 2026-03-25

### Platform UX, reliability, and observability

- **Frontend:** Central `createAppQueryClient()` — longer cache `gcTime`, **retry with backoff** for transient failures (not 401/403/404/422), **refetch on reconnect**, window-focus refetch only when the query is **stale**, **mutations do not auto-retry**.
- **Frontend:** **Scroll to top** on route change (main scroll pane + window); **offline banner** in the app shell when the browser reports offline.
- **Frontend:** **Error boundary** — clearer copy, **Try again** (remount with key), reload, link to Dashboard.
- **Frontend:** Dashboard and All Bids list queries use **`placeholderData`** so lists stay visible during background refetch.
- **Frontend:** API client sends **`X-Request-ID`** per request and **`X-Client`**; **401** no longer triggers global logout/redirect on **`/auth/login`** (and other auth endpoints), so failed login stays on the form.
- **Frontend:** **`prefers-reduced-motion`** disables smooth document scrolling; **429** handled in shared error helper.
- **Frontend:** **Route page transitions** — `framer-motion` + `AnimatedOutlet`: light fade and vertical slide **in/out** between pages (`AnimatePresence` `mode="wait"`), on both **auth routes** and **Layout** child routes; disabled when **reduced motion** is preferred.
- **Frontend:** **Lenis** smooth scroll (“anti-gravity” inertia) on **public routes** (`root`) and **app main column**; `ScrollToTop` uses `lenis.scrollTo(0, { immediate: true })` when Lenis is active; **reduced motion** falls back to native overflow scrolling. Tuning in `frontend/src/lib/lenisOptions.js`.
- **Backend:** **`HTTP_CLIENT_VERIFY_SSL`** and **`HTTP_CLIENT_CA_BUNDLE`** for outbound **httpx** (GeM POST, PDF / linked downloads). Set `HTTP_CLIENT_VERIFY_SSL=False` only for dev when TLS fails on self-signed / corporate chains; optional PEM path for internal CA.
- **Backend:** **`X-Request-ID` middleware** — echoes or assigns UUID, sets response header; **404** and **500** JSON may include **`request_id`**; 500 logs include `request_id`.

### Performance and production

- **Backend (bid PDFs):** Linked annexures now come from **PDF link annotations plus http(s) URLs found in the extracted PDF text** (deduped, allow-listed domains including e-procure / CPPP). Fetches run **in parallel** (`GEM_PDF_LINK_FETCH_CONCURRENCY`). Each linked file stores **title, content type, char count, ok/error** for the UI. Tunables: `GEM_PDF_MAX_LINKED_DOCS`, `GEM_PDF_MAX_LINKED_TEXT_TOTAL`, `GEM_PDF_PER_LINK_SNIPPET_CHARS`.
- **Frontend (All Bids → Documents tab):** Explains primary PDF vs annexures, shows **stats** (chars, annexure count), **expandable** full tender text and combined annexure text, and **per-annexure** cards with preview, type badge, and open-on-GeM actions.
- **Backend (GeM agents / fetch):** `fetch_all_bids_paginated` uses **one** Playwright session for cookies/CSRF, then **httpx POST per page** (no browser per page). Optional single browser fallback if page 1 POST returns no rows.
- **Backend (ingest):** `store_raw_bids` runs PDF download+enrich **in parallel** (semaphore `GEM_FETCH_PDF_CONCURRENCY`). `GEM_FETCH_DOWNLOAD_PDFS=False` skips PDFs for fastest fetch. After store, Qdrant upserts run **in parallel** (`GEM_VECTOR_INDEX_CONCURRENCY`). Cookie wait uses `GEM_SCRAPER_COOKIE_WAIT_SEC`.
- **Backend:** `GET /bids` list uses MongoDB aggregation to omit large fields (`pdf_extracted_text`, `linked_document_text`, `linked_documents`); preserves “PDF Extracted” status via `_has_pdf_text`.
- **Backend:** Same lean pipeline for top recommended bids; indexes on `raw_bids` (`scraped_at`, `keyword_searched`, compound) created at startup.
- **Backend:** Optional Redis cache for `GET /analytics/dashboard` (`DASHBOARD_CACHE_TTL_SECONDS`, default 60s; `0` disables). Invalidated after GeM search and bid analyze.
- **Backend:** Narrower Mongo projections for recent activity and dashboard “due” trend queries.
- **Frontend:** TanStack React Query for Dashboard and All Bids; shared cache, invalidation on analyze/fetch/refresh.
- **Frontend:** Route-level code splitting (`React.lazy` + `Suspense`); smaller initial JS bundle.
- **Frontend:** Loading skeletons (`PageSkeleton`, `TableSkeleton`); Dashboard empty state with CTA to All Bids; clearer All Bids empty/filter messages.
- **Nginx:** Gzip, long-lived cache for `/assets/`, 180s proxy timeouts for `/api/`.
- **Tests:** Analytics dashboard test updated for `get_dashboard_combined`.

### Earlier same-day / recent (UI, config, hardening)

- Bids table: pill-shaped soft badges, fixed widths, equal column spacing; secondary text under badges removed; Analyze + View on one row.
- Sidebar: Keywords and Profile nav items removed (routes may still exist for direct URLs).
- **Frontend:** Centralized config in `frontend/src/config/constants.js` (API URL, timeouts, `AUTH_PATHS`, `STORAGE_KEYS`).
- **Frontend:** `safeStorage` helper for localStorage; global `unhandledrejection` handler in production builds.
- **Backend:** `GEM_BIDPLUS_URL` and `ALLOWED_EMAIL_DOMAIN` in settings; password-reset domain rules driven by env.
- **README / `.env.example`:** Production checklist and new variables documented.

---

## How to update this file

When you ship a change:

1. Add a new dated section at the top (under the title block).
2. Use bullet points under **Added** / **Changed** / **Fixed** / **Removed** if you prefer more structure.
3. Reference issues/PRs when applicable.
