import express, { type Request, type Response, type NextFunction } from 'express';
import {
  discoverVideosForTemple,
  ensurePhase7Seeded,
  getCountryDetail,
  getPhase7Counts,
  getTempleOrSacredDetail,
  listCountriesFiltered,
  listIndiaStatesWithCounts,
  listSacredPlaces,
  searchTemples,
  unifiedGlobalSearch,
} from '../services/templeAndCountryService.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { TEMPLE_VIDEO_CATEGORIES } from '../../../src/data/templeVideoCategories.ts';
import { HERITAGE_TYPE_LABELS } from '../../../src/data/indiaTemplesTypes.ts';
import { env, getVimeoAccessToken, getYouTubeApiKey } from '../config/env.ts';

export const phase7Router = express.Router();

function wrap(fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

// GET /api/india/states — all 28 states & 8 UTs with live temple & sacred place counts
phase7Router.get(
  '/india/states',
  wrap(async (_req, res) => {
    const items = await listIndiaStatesWithCounts();
    res.json({
      statesCount: items.filter((i) => !i.isUnionTerritory).length,
      unionTerritoriesCount: items.filter((i) => i.isUnionTerritory).length,
      items,
    });
  })
);

// GET /api/india/temples — list & filter verified Hindu temples
phase7Router.get(
  '/india/temples',
  wrap(async (req, res) => {
    const data = await searchTemples({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      stateCode: typeof req.query.state === 'string' ? req.query.state : undefined,
      deity: typeof req.query.deity === 'string' ? req.query.deity : undefined,
      circuit: typeof req.query.circuit === 'string' ? req.query.circuit : undefined,
      famous: typeof req.query.famous === 'string' ? req.query.famous : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 80,
    });
    res.json(data);
  })
);

// GET /api/india/temples/search — alias for filtered search
phase7Router.get(
  '/india/temples/search',
  wrap(async (req, res) => {
    const data = await searchTemples({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      stateCode: typeof req.query.state === 'string' ? req.query.state : undefined,
      deity: typeof req.query.deity === 'string' ? req.query.deity : undefined,
      circuit: typeof req.query.circuit === 'string' ? req.query.circuit : undefined,
      famous: typeof req.query.famous === 'string' ? req.query.famous : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 80,
    });
    res.json(data);
  })
);

// GET /api/india/sacred-places — accurately classified non-Hindu sacred heritage sites
phase7Router.get(
  '/india/sacred-places',
  wrap(async (req, res) => {
    const items = await listSacredPlaces({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      stateCode: typeof req.query.state === 'string' ? req.query.state : undefined,
      heritageType: typeof req.query.type === 'string' ? req.query.type : undefined,
    });
    res.json({
      total: items.length,
      typeLabels: HERITAGE_TYPE_LABELS,
      items,
    });
  })
);

// GET /api/india/temples/:idOrSlug — detail view for temple or sacred site
phase7Router.get(
  '/india/temples/:idOrSlug',
  wrap(async (req, res) => {
    const slug = String(req.params.idOrSlug ?? '');
    const detail = await getTempleOrSacredDetail(slug);
    if (!detail) {
      res.status(404).json({ error: 'Temple or sacred heritage site not found.' });
      return;
    }
    res.json(detail);
  })
);

// GET /api/countries — complete ISO 3166-1 countries list
phase7Router.get(
  '/countries',
  wrap(async (req, res) => {
    const data = await listCountriesFiltered({
      continent: typeof req.query.continent === 'string' ? req.query.continent : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      popularOnly: req.query.popular === 'true',
    });
    res.json(data);
  })
);

// GET /api/countries/:code — country detail with curated verified attractions
phase7Router.get(
  '/countries/:code',
  wrap(async (req, res) => {
    const code = String(req.params.code ?? '');
    const data = await getCountryDetail(code);
    if (!data) {
      res.status(404).json({ error: 'Country not found.' });
      return;
    }
    res.json(data);
  })
);

// GET /api/countries/:code/attractions — verified attractions for a country
phase7Router.get(
  '/countries/:code/attractions',
  wrap(async (req, res) => {
    const code = String(req.params.code ?? '');
    const data = await getCountryDetail(code);
    if (!data) {
      res.status(404).json({ error: 'Country not found.' });
      return;
    }
    res.json({
      isoCode: data.country.isoCode,
      countryName: data.country.name,
      hasCuratedAttractions: data.hasCuratedAttractions,
      dynamicPlacesFallbackQuery: data.dynamicPlacesFallbackQuery,
      attractions: data.attractions,
    });
  })
);

// GET /api/destinations/search — unified global search across temples, sacred places, countries, attractions
phase7Router.get(
  '/destinations/search',
  wrap(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const data = await unifiedGlobalSearch(q);
    res.json(data);
  })
);

// GET /api/videos/temple/:idOrSlug — automatic temple video discovery (YouTube API -> live oEmbed curated -> fallback)
phase7Router.get(
  '/videos/temple/:idOrSlug',
  wrap(async (req, res) => {
    const slug = String(req.params.idOrSlug ?? '');
    const data = await discoverVideosForTemple({
      slug,
      category: typeof req.query.category === 'string' ? req.query.category : 'temple-overview',
      language: typeof req.query.language === 'string' ? req.query.language : 'en',
      forceRefresh: req.query.refresh === 'true',
    });
    if (!data) {
      res.status(404).json({ error: 'Temple or sacred heritage site not found.' });
      return;
    }
    res.json(data);
  })
);

// POST /api/videos/discover — admin-triggered refresh/discovery for a temple slug
phase7Router.post(
  '/videos/discover',
  requireAuth,
  requirePermission('content:manage'),
  wrap(async (req, res) => {
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
    if (!slug) {
      res.status(400).json({ error: 'A temple slug is required.' });
      return;
    }
    const data = await discoverVideosForTemple({
      slug,
      category: typeof req.body?.category === 'string' ? req.body.category : 'temple-overview',
      language: typeof req.body?.language === 'string' ? req.body.language : 'en',
      forceRefresh: true,
    });
    if (!data) {
      res.status(404).json({ error: 'Temple not found.' });
      return;
    }
    res.json(data);
  })
);

// GET /api/audit/phase7-status — live DB counts + honest credential configuration state
phase7Router.get(
  '/audit/phase7-status',
  wrap(async (_req, res) => {
    await ensurePhase7Seeded();
    const counts = await getPhase7Counts();
    res.json({
      counts,
      templeVideoCategoriesCount: TEMPLE_VIDEO_CATEGORIES.length,
      providers: {
        youtubeDataApi: getYouTubeApiKey() ? 'CONFIGURED' : 'MISSING_CREDENTIALS',
        googleMapsServerApi: env.providers.googleMapsApiKey ? 'CONFIGURED' : 'MISSING_CREDENTIALS',
        googleMapsBrowserSdk: env.providers.googleMapsBrowserKey ? 'CONFIGURED' : 'MISSING_CREDENTIALS',
        vimeoApi: getVimeoAccessToken() ? 'CONFIGURED' : 'MISSING_CREDENTIALS',
        geminiApi: env.geminiApiKey ? 'CONFIGURED' : 'MISSING_CREDENTIALS',
      },
      currencyPolicy: {
        defaultDisplayCurrency: 'INR',
        currencyDropdownRemoved: true,
      },
    });
  })
);
