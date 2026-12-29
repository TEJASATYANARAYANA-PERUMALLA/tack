# TripMate AI — Global Video Explorer & Interactive Maps Setup

This guide explains how to configure real API keys for **YouTube Data API v3**, **Vimeo API**, and **Google Maps Platform** inside AI Studio Build or any Node.js deployment.

> **Important Security Notice**
> - Never commit API keys to git or paste secret keys into frontend code.
> - Server keys (`YOUTUBE_API_KEY`, `VIMEO_ACCESS_TOKEN`, `GOOGLE_MAPS_SERVER_KEY`) are read **only** on the Express backend.
> - Only the HTTP-referrer-restricted browser key (`VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_BROWSER_KEY`) is exposed to the client SDK.

---

## 1. Google Cloud Project Setup

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project for TripMate AI.
3. Enable **Billing** (required by Google Maps Platform; free monthly credits apply).
4. Navigate to **APIs & Services → Library** and enable:
   - **YouTube Data API v3**
   - **Maps JavaScript API**
   - **Places API (New)**
   - **Routes API**
   - **Geocoding API**
   - **Maps Embed API**

---

## 2. Create Properly Restricted API Keys

Create **two separate API keys** under **APIs & Services → Credentials**:

### A. Browser Key (`VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_BROWSER_KEY`)
- **Application restriction**: *Websites (HTTP referrers)*
  - Add `https://*.run.app/*`
  - Add `http://localhost:3000/*`
  - Add your production domain
- **API restriction**: *Restrict key* to:
  - Maps JavaScript API
  - Maps Embed API

### B. Server Key (`GOOGLE_MAPS_SERVER_KEY` / `GOOGLE_MAPS_SERVER_API_KEY`)
- **Application restriction**: *IP addresses* (or None during local dev, restricted in production)
- **API restriction**: *Restrict key* to:
  - Places API (New)
  - Routes API
  - Geocoding API

### C. YouTube Key (`YOUTUBE_API_KEY`)
- **API restriction**: *Restrict key* to:
  - **YouTube Data API v3** only.
- Used exclusively by the backend route `GET /api/videos/search`.

---

## 3. Environment Variables

Configure these in **AI Studio Secrets** (or your server environment):

```env
# Video Explorer (server-side only)
YOUTUBE_API_KEY=""
VIMEO_ACCESS_TOKEN=""
VIDEO_CACHE_TTL_HOURS="24"

# Google Maps Platform
GOOGLE_MAPS_BROWSER_KEY=""
VITE_GOOGLE_MAPS_API_KEY=""
GOOGLE_MAPS_SERVER_KEY=""
GOOGLE_MAPS_SERVER_API_KEY=""
```

### Zero-Key Secondary Source (Active by Default)
- **Wikimedia Commons Open Media API** (`https://commons.wikimedia.org/w/api.php`) requires no API key and is used automatically as an honest, Creative Commons-licensed secondary video source.

---

## 4. Quotas, Caching & Monitoring

- **YouTube Data API v3** default quota is **10,000 units/day** (`search.list` costs 100 units; `videos.list` costs 1 unit).
- TripMate AI caches every search inside PostgreSQL (`video_search_cache` and `destination_videos`) for `VIDEO_CACHE_TTL_HOURS` (default **24 hours**, configurable in **Admin → Video & Map Settings**).
- If the daily quota is exceeded, the backend returns status `QUOTA_EXCEEDED` and serves cached verified results when available.
- Per-user rate limiting prevents accidental request loops.

---

## 5. Provider Status Labels

TripMate AI reports one of six explicit states (never fabricating results):

| Status | Meaning |
| --- | --- |
| `CONNECTED_AND_TESTED` | Credentials valid and live API call succeeded. |
| `CONFIGURED_NOT_TESTED` | Environment variable present, live test pending. |
| `MISSING_CREDENTIALS` | Required API key is not set on the server/browser. |
| `QUOTA_EXCEEDED` | Rate limit or daily API quota reached. |
| `PROVIDER_UNAVAILABLE` | Network timeout or upstream HTTP error. |
| `NO_VERIFIED_RESULTS` | Provider responded cleanly with zero matching embeddable items. |
