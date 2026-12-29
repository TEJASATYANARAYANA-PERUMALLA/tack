import {
  DESTINATIONS,
  HOTELS,
  IMAGES,
} from '../../../src/data/demoData.ts';
import {
  findIndiaCatalogEntry,
  getCatalogImage,
} from '../../../src/data/indiaCatalog.ts';
import { findNearestHubsFromCoords } from './transportDiscoveryService.ts';
import { findTravelInfoByQuery } from '../../../src/data/travelInfo.ts';
import type {
  TripPlanRequest,
  Trip,
  TransportOption,
  Hotel,
  ItineraryDay,
  Destination,
} from '../../../src/types/travel.ts';
import { calculateTripBudget } from '../../../src/utils/calculations.ts';

export interface GeneratedPlanEnvelope {
  trip: Trip;
  priceSource: 'estimated' | 'live' | 'mixed';
  providerNotice: string;
}

function buildSynthesizedDestinationFromQuery(rawName: string, stateOrCountry?: string): Destination {
  const cleanName = rawName.trim() || 'Custom Destination';
  const slug = `custom-${cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)}`;
  return {
    id: slug,
    name: cleanName,
    stateOrCountry: stateOrCountry?.trim() || 'India',
    region: 'Domestic',
    tagline: `Custom itinerary crafted for ${cleanName}.`,
    description: `Personalized multi-day travel plan for ${cleanName} with estimated budget pacing and flexible local exploration.`,
    image: IMAGES.hero,
    avgDailyBudgetINR: 3800,
    bestTimeToVisit: 'October – March',
    idealDurationDays: 3,
    rating: 4.5,
    reviewCount: 0,
    highlights: [
      `Local orientation in ${cleanName}`,
      'Scenic viewpoints & neighborhood walk',
      'Regional food & cultural discovery',
      'Flexible leisure & return transit',
    ],
    attractions: [
      { name: `${cleanName} Town Centre & Heritage Walk`, type: 'Cultural', duration: '2 hrs', entryFeeINR: 0, lat: 0, lng: 0 },
      { name: `${cleanName} Scenic Viewpoint`, type: 'Nature', duration: '2 hrs', entryFeeINR: 50, lat: 0, lng: 0 },
      { name: `${cleanName} Local Market & Crafts`, type: 'Shopping', duration: '1.5 hrs', entryFeeINR: 0, lat: 0, lng: 0 },
      { name: `${cleanName} Surrounding Nature Excursion`, type: 'Nature', duration: '3 hrs', entryFeeINR: 150, lat: 0, lng: 0 },
    ],
    restaurants: [
      { name: `${cleanName} Regional Kitchen`, cuisine: 'Local Specialty', avgCostINR: 550, specialty: 'Seasonal regional thali' },
      { name: `${cleanName} Highway Cafe`, cuisine: 'Cafe & Snacks', avgCostINR: 380, specialty: 'Tea, coffee & freshly made snacks' },
    ],
    mapCenter: { x: 50, y: 50 },
    country: stateOrCountry?.includes(',') ? stateOrCountry.split(',').pop()?.trim() : 'India',
    countryCode: 'IN',
    isInternational: false,
  };
}

export function buildBudgetFittedTripPlan(
  request: TripPlanRequest,
  deterministicSeed?: number
): GeneratedPlanEnvelope {
  const rawDest = request.destination.trim();
  const normalizedDest = rawDest.toLowerCase();

  const existingDest = request.surpriseMe
    ? DESTINATIONS[
        (deterministicSeed ?? Math.floor(Math.random() * DESTINATIONS.length)) %
          DESTINATIONS.length
      ]
    : DESTINATIONS.find(
        (d) =>
          d.name.toLowerCase() === normalizedDest ||
          d.id.toLowerCase() === normalizedDest ||
          d.name.toLowerCase().includes(normalizedDest) ||
          (d.country && d.country.toLowerCase() === normalizedDest)
      );

  const indiaEntry = !request.surpriseMe && !existingDest ? findIndiaCatalogEntry(rawDest) : undefined;

  let matchedDest: Destination;
  let nearestHubSummary: {
    airport?: string;
    railway?: string;
    bus?: string;
    ferry?: string;
  } = {};

  if (existingDest) {
    matchedDest = existingDest;
  } else if (indiaEntry) {
    const isHill = indiaEntry.categories.includes('Hill Station') || indiaEntry.categories.includes('Adventure');
    const nearAir = findNearestHubsFromCoords(indiaEntry.lat, indiaEntry.lng, { hubType: 'airport', limit: 1, isHillOrRemote: isHill })[0];
    const nearRail = findNearestHubsFromCoords(indiaEntry.lat, indiaEntry.lng, { hubType: 'railway_station', limit: 1, isHillOrRemote: isHill })[0];
    const nearBus = findNearestHubsFromCoords(indiaEntry.lat, indiaEntry.lng, { hubType: 'bus_terminal', limit: 1, isHillOrRemote: isHill })[0];
    const nearFerry = findNearestHubsFromCoords(indiaEntry.lat, indiaEntry.lng, { hubType: 'ferry_terminal', limit: 1, maxRadiusKm: 120, isHillOrRemote: isHill })[0];
    nearestHubSummary = {
      airport: nearAir ? `${nearAir.name} (${nearAir.code}, ~${nearAir.estimatedRoadKm} km est.)` : undefined,
      railway: nearRail ? `${nearRail.name} (${nearRail.code}, ~${nearRail.estimatedRoadKm} km est.)` : undefined,
      bus: nearBus ? `${nearBus.name} (${nearBus.city}, ~${nearBus.estimatedRoadKm} km est.)` : undefined,
      ferry: nearFerry ? `${nearFerry.name} (~${nearFerry.straightLineKm} km)` : undefined,
    };

    const primaryCat = indiaEntry.categories[0] || 'Nature';
    matchedDest = {
      id: indiaEntry.slug,
      name: indiaEntry.name,
      stateOrCountry: `${indiaEntry.district}, ${indiaEntry.stateName}, India`,
      region:
        primaryCat === 'Beach' || primaryCat === 'Island'
          ? 'Coastal'
          : primaryCat === 'Heritage' || primaryCat === 'Religious'
          ? 'Heritage'
          : primaryCat === 'Adventure' || primaryCat === 'Wildlife'
          ? 'Adventure'
          : primaryCat === 'Hill Station'
          ? 'Mountains'
          : 'Domestic',
      tagline: indiaEntry.summary,
      description: `${indiaEntry.summary} Located in ${indiaEntry.district} district, ${indiaEntry.stateName}.`,
      image: getCatalogImage(indiaEntry),
      avgDailyBudgetINR: indiaEntry.avgDailyBudgetINR,
      bestTimeToVisit: indiaEntry.bestTime,
      idealDurationDays: indiaEntry.categories.includes('Weekend Trip') ? 3 : 4,
      rating: 4.7,
      reviewCount: 0,
      highlights: [
        `${indiaEntry.name} scenic highlights`,
        `${indiaEntry.district} local culture & cuisine`,
        ...(nearRail ? [`Nearest rail hub: ${nearRail.name} (${nearRail.code})`] : []),
        ...(nearAir ? [`Nearest airport: ${nearAir.name} (${nearAir.code})`] : []),
      ],
      attractions: [
        { name: `${indiaEntry.name} Core Sightseeing`, type: primaryCat, duration: '2.5 hrs', entryFeeINR: 50, lat: indiaEntry.lat, lng: indiaEntry.lng },
        { name: `${indiaEntry.name} Viewpoint & Nature Trail`, type: 'Nature', duration: '2 hrs', entryFeeINR: 100, lat: indiaEntry.lat + 0.015, lng: indiaEntry.lng + 0.015 },
        { name: `${indiaEntry.district} Heritage & Local Market`, type: 'Cultural', duration: '2 hrs', entryFeeINR: 0, lat: indiaEntry.lat - 0.012, lng: indiaEntry.lng + 0.01 },
        { name: `${indiaEntry.name} Sunset / Leisure Spot`, type: 'Scenic Landmark', duration: '1.5 hrs', entryFeeINR: 0, lat: indiaEntry.lat + 0.008, lng: indiaEntry.lng - 0.014 },
      ],
      restaurants: [
        { name: `${indiaEntry.name} Regional Kitchen`, cuisine: `${indiaEntry.stateName} Traditional`, avgCostINR: 580, specialty: 'Local specialty meal' },
        { name: `${indiaEntry.district} Cafe & Bakery`, cuisine: 'Cafe & Snacks', avgCostINR: 400, specialty: 'Filter coffee/tea & snacks' },
      ],
      mapCenter: { x: 50, y: 50 },
      country: 'India',
      countryCode: 'IN',
      isInternational: false,
    };
  } else {
    const fallbackCountry = request.destinationCountry?.trim();
    const isCustomIntl = Boolean(
      fallbackCountry &&
        fallbackCountry.toLowerCase() !== 'india' &&
        fallbackCountry.toLowerCase() !== 'in'
    );
    matchedDest = buildSynthesizedDestinationFromQuery(
      rawDest || 'Bengaluru',
      fallbackCountry && isCustomIntl ? fallbackCountry : 'India'
    );
    if (isCustomIntl) {
      matchedDest.isInternational = true;
      matchedDest.country = fallbackCountry;
      matchedDest.countryCode = fallbackCountry?.slice(0, 2).toUpperCase();
    }
  }

  const isInternational = Boolean(
    matchedDest.isInternational ||
      (request.destinationCountry &&
        request.originCountry &&
        request.destinationCountry.toLowerCase() !== request.originCountry.toLowerCase())
  );
  const tripType = request.tripType || 'round_trip';
  const roundTripMultiplier = tripType === 'one_way' ? 1 : 2;
  const travelInfo = findTravelInfoByQuery(matchedDest.countryCode || matchedDest.name);
  const additionalDests = (request.additionalDestinations ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const styleMultiplier =
    request.travelStyle === 'Budget'
      ? 0.72
      : request.travelStyle === 'Standard'
      ? 1.0
      : request.travelStyle === 'Premium'
      ? 1.38
      : 1.85;

  const destinationHotels = HOTELS.filter((h) => h.destinationId === matchedDest.id);
  const synthesizedLocalStays: Hotel[] =
    destinationHotels.length === 0 && !isInternational
      ? [
          {
            id: `est-stay-budget-${matchedDest.id}`,
            destinationId: matchedDest.id,
            name: `${matchedDest.name} Comfort Homestay (Est.)`,
            city: matchedDest.name,
            locality: matchedDest.stateOrCountry,
            propertyType: 'Homestay',
            stars: 3,
            rating: 4.3,
            reviewCount: 0,
            pricePerNightINR: Math.round(Math.max(1600, matchedDest.avgDailyBudgetINR * 0.55)),
            taxesPerNightINR: Math.round(Math.max(1600, matchedDest.avgDailyBudgetINR * 0.55) * 0.12),
            image: matchedDest.image || IMAGES.resort,
            gallery: [matchedDest.image || IMAGES.resort],
            amenities: ['Wi-Fi', 'Breakfast option', 'Local tips'],
            description: `Estimated budget homestay stay in ${matchedDest.name}. Connect a live hotel API for real availability.`,
            highlights: ['Central access', 'Flexible check-in guidance'],
            policies: { checkIn: '12:00 PM', checkOut: '11:00 AM', cancellation: 'Estimated estimate only', petsAllowed: false, idRequired: 'Govt. photo ID' },
            rooms: [],
          },
          {
            id: `est-stay-std-${matchedDest.id}`,
            destinationId: matchedDest.id,
            name: `${matchedDest.name} Boutique Retreat (Est.)`,
            city: matchedDest.name,
            locality: matchedDest.stateOrCountry,
            propertyType: 'Boutique Stay',
            stars: 4,
            rating: 4.6,
            reviewCount: 0,
            pricePerNightINR: Math.round(Math.max(3200, matchedDest.avgDailyBudgetINR * 0.95)),
            taxesPerNightINR: Math.round(Math.max(3200, matchedDest.avgDailyBudgetINR * 0.95) * 0.12),
            image: IMAGES.resort,
            gallery: [IMAGES.resort],
            amenities: ['Wi-Fi', 'Breakfast', 'Parking', 'AC'],
            description: `Estimated standard boutique stay in ${matchedDest.name}. Connect a live hotel API for real availability.`,
            highlights: ['Breakfast included (est.)', 'Parking available'],
            policies: { checkIn: '01:00 PM', checkOut: '11:00 AM', cancellation: 'Estimated estimate only', petsAllowed: false, idRequired: 'Govt. photo ID' },
            rooms: [],
          },
          {
            id: `est-stay-prem-${matchedDest.id}`,
            destinationId: matchedDest.id,
            name: `${matchedDest.name} Scenic Resort (Est.)`,
            city: matchedDest.name,
            locality: matchedDest.stateOrCountry,
            propertyType: 'Resort',
            stars: 5,
            rating: 4.8,
            reviewCount: 0,
            pricePerNightINR: Math.round(Math.max(5800, matchedDest.avgDailyBudgetINR * 1.45)),
            taxesPerNightINR: Math.round(Math.max(5800, matchedDest.avgDailyBudgetINR * 1.45) * 0.18),
            image: IMAGES.resort,
            gallery: [IMAGES.resort],
            amenities: ['Wi-Fi', 'Breakfast', 'Pool', 'Transfers on request'],
            description: `Estimated premium resort stay in ${matchedDest.name}. Connect a live hotel API for real availability.`,
            highlights: ['Scenic views', 'Transfer assistance on request'],
            policies: { checkIn: '02:00 PM', checkOut: '11:00 AM', cancellation: 'Estimated estimate only', petsAllowed: false, idRequired: 'Govt. photo ID' },
            rooms: [],
          },
        ]
      : [];

  const hotelPool =
    destinationHotels.length >= 2
      ? destinationHotels
      : synthesizedLocalStays.length >= 2
      ? synthesizedLocalStays
      : [...destinationHotels, ...HOTELS.slice(0, 3)];
  const uniqueHotels = Array.from(new Map(hotelPool.map((h) => [h.id, h])).values());

  const effectiveTravelers =
    Math.max(1, request.adults) + Math.max(0, request.children) * 0.65;
  const roomsNeeded = Math.max(1, Math.ceil(Math.max(1, request.adults) / 2));
  const safeNights = Math.max(1, request.nights);
  const safeDays = Math.max(2, Math.min(14, request.days));

  const sortedHotels = [...uniqueHotels].sort(
    (a, b) => a.pricePerNightINR - b.pricePerNightINR
  );
  const preferredHotel =
    request.travelStyle === 'Budget'
      ? sortedHotels[0]
      : request.travelStyle === 'Luxury' || request.travelStyle === 'Premium'
      ? sortedHotels[sortedHotels.length - 1]
      : sortedHotels[Math.min(1, sortedHotels.length - 1)];

  const originLabel = request.origin.trim() || 'Hyderabad';
  const transportOptions: TransportOption[] = [];

  if (
    request.preferredTransport.includes('flight') ||
    request.preferredTransport.length === 0 ||
    isInternational
  ) {
    const baseFlightFare = isInternational ? 24500 : 4400;
    const airportDestNote = nearestHubSummary.airport ? ` via ${nearestHubSummary.airport}` : '';
    transportOptions.push({
      id: `opt-fl-${matchedDest.id}`,
      mode: 'flight',
      provider: isInternational ? 'International Carrier (Estimated)' : 'Airline Partner Required (Estimated)',
      title: isInternational
        ? `International Flight to ${matchedDest.name}${additionalDests.length ? ` (+${additionalDests.join(', ')})` : ''}`
        : `Flight to ${matchedDest.name}${airportDestNote}`,
      origin: originLabel,
      destination: nearestHubSummary.airport ?? matchedDest.name,
      departureTime: isInternational ? '02:15' : '07:10',
      arrivalTime: isInternational ? '13:40 (+1 local)' : '09:35',
      durationLabel: isInternational ? '8h 25m (est. incl. timezone)' : '2h 25m (est.)',
      farePerPersonINR: Math.round(baseFlightFare * Math.min(1.4, styleMultiplier)),
      stopsLabel: isInternational ? '0–1 stop (est.)' : 'Hub transfer if needed',
      classLabel: request.travelStyle === 'Luxury' ? 'Business' : 'Economy',
      availabilityLabel: 'PROVIDER_NOT_CONFIGURED (estimated fare only)',
      isDemo: true,
    });
  }
  if (
    !isInternational &&
    (request.preferredTransport.includes('train') || request.preferredTransport.length === 0)
  ) {
    const railDestLabel = nearestHubSummary.railway ?? `${matchedDest.name} (nearest rail hub)`;
    transportOptions.push({
      id: `opt-tr-${matchedDest.id}`,
      mode: 'train',
      provider: 'Authorized Rail Partner Required (Estimated)',
      title: `Train + Transfer to ${matchedDest.name}`,
      origin: originLabel,
      destination: railDestLabel,
      departureTime: '20:15',
      arrivalTime: '07:45 (+1)',
      durationLabel: 'Overnight (est.)',
      farePerPersonINR: request.travelStyle === 'Luxury' ? 3200 : 1680,
      stopsLabel: nearestHubSummary.railway ? 'Rail + road transfer' : 'Overnight',
      classLabel: request.travelStyle === 'Budget' ? 'SL' : '3A',
      availabilityLabel: 'PROVIDER_NOT_CONFIGURED (confirm IRCTC timing)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('bus')) {
    transportOptions.push({
      id: `opt-bs-${matchedDest.id}`,
      mode: 'bus',
      provider: 'Meridian Volvo Coaches (Estimated)',
      title: 'AC Multi-Axle Sleeper Coach',
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '21:30',
      arrivalTime: '08:15 (+1)',
      durationLabel: '10h 45m',
      farePerPersonINR: 1350,
      stopsLabel: '2 rest stops',
      classLabel: 'AC Sleeper',
      availabilityLabel: 'Estimated fare (bus partner not configured)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('car')) {
    transportOptions.push({
      id: `opt-cr-${matchedDest.id}`,
      mode: 'car',
      provider: 'DriveGrid Rentals (Estimated)',
      title: 'SUV / Sedan Road Trip',
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '06:00',
      arrivalTime: '14:00',
      durationLabel: '8h 00m drive',
      farePerPersonINR: 2100,
      stopsLabel: 'Flexible',
      classLabel: 'Self-Drive',
      availabilityLabel: 'Estimated rate (rental partner not configured)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('ferry') || matchedDest.id === 'andaman') {
    transportOptions.push({
      id: `opt-fr-${matchedDest.id}`,
      mode: 'ferry',
      provider: 'CoralWave Catamarans (Estimated)',
      title: 'Coastal Catamaran Transfer',
      origin: 'Main Port',
      destination: matchedDest.name,
      departureTime: '08:15',
      arrivalTime: '09:45',
      durationLabel: '1h 30m',
      farePerPersonINR: 1650,
      stopsLabel: 'Direct crossing',
      classLabel: 'Premium Cabin',
      availabilityLabel: 'Estimated fare',
      isDemo: true,
    });
  }

  if (transportOptions.length < 2) {
    transportOptions.push({
      id: `opt-alt-${matchedDest.id}`,
      mode: isInternational ? 'flight' : 'train',
      provider: isInternational ? 'Alternate Global Carrier (Estimated)' : 'Indian Rail (Estimated)',
      title: isInternational
        ? `Alternate 1-Stop Flight to ${matchedDest.name}`
        : 'Alternate Express Rail Option',
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: isInternational ? '22:10' : '19:40',
      arrivalTime: isInternational ? '11:30 (+1 local)' : '07:20 (+1)',
      durationLabel: isInternational ? '10h 20m (est.)' : '11h 40m',
      farePerPersonINR: isInternational ? Math.round(19800 * Math.min(1.3, styleMultiplier)) : 1590,
      stopsLabel: isInternational ? '1 stop' : 'Overnight',
      classLabel: isInternational ? 'Economy' : '3A AC',
      availabilityLabel: 'Estimated fare',
      isDemo: true,
    });
  }

  const dailyVariableEst = Math.round(
    (request.travelStyle === 'Budget'
      ? 1400
      : request.travelStyle === 'Luxury'
      ? 4200
      : 2100) *
      effectiveTravelers *
      safeDays
  );
  const fixedBudgetAllowance = Math.max(0, request.totalBudgetINR - dailyVariableEst);

  let selectedHotel = preferredHotel;
  let selectedTransport =
    request.travelStyle === 'Budget'
      ? [...transportOptions].sort((a, b) => a.farePerPersonINR - b.farePerPersonINR)[0]
      : transportOptions[0];

  const estFixed = (h: Hotel, t: TransportOption) =>
    Math.round(
      t.farePerPersonINR * effectiveTravelers * roundTripMultiplier +
        (h.pricePerNightINR + h.taxesPerNightINR) * safeNights * roomsNeeded
    );

  if (estFixed(selectedHotel, selectedTransport) > fixedBudgetAllowance) {
    const combos: Array<{ h: Hotel; t: TransportOption; cost: number }> = [];
    for (const h of sortedHotels) {
      for (const t of transportOptions) {
        combos.push({ h, t, cost: estFixed(h, t) });
      }
    }
    const fitting = combos
      .filter((c) => c.cost <= fixedBudgetAllowance)
      .sort((a, b) => b.cost - a.cost);
    if (fitting.length > 0) {
      selectedHotel = fitting[0].h;
      selectedTransport = fitting[0].t;
    } else {
      combos.sort((a, b) => a.cost - b.cost);
      selectedHotel = combos[0].h;
      selectedTransport = combos[0].t;
    }
  }

  const alternativeHotels = uniqueHotels
    .filter((h) => h.id !== selectedHotel.id)
    .slice(0, 3);
  const alternativeTransports = transportOptions.filter(
    (t) => t.id !== selectedTransport.id
  );
  const paceCount =
    request.travelPace === 'Relaxed' ? 2 : request.travelPace === 'Packed' ? 4 : 3;
  const attractions = matchedDest.attractions;
  const restaurants = matchedDest.restaurants;

  const itinerary: ItineraryDay[] = Array.from({ length: safeDays }, (_, idx) => {
    const dayNum = idx + 1;
    const baseDate = new Date(request.departureDate || '2027-01-14');
    if (!Number.isNaN(baseDate.getTime())) {
      baseDate.setDate(baseDate.getDate() + idx);
    }
    const dateLabel = Number.isNaN(baseDate.getTime())
      ? `Day ${dayNum}`
      : baseDate.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });

    const dayActivities = [];
    if (dayNum === 1) {
      dayActivities.push({
        id: `gen-d${dayNum}-ci`,
        timeOfDay: 'Morning' as const,
        time: '11:00 AM',
        title: `Arrive & Check-in at ${selectedHotel.name}`,
        location: selectedHotel.locality,
        category: 'Check-in' as const,
        durationHours: 1,
        estimatedCostINR: 0,
        notes: 'Drop luggage, hydrate, and review the day’s neighborhood map.',
        mapX: 30,
        mapY: 54,
      });
    }

    const times: Array<{ slot: 'Morning' | 'Afternoon' | 'Evening'; clock: string }> = [
      { slot: 'Morning', clock: '09:00 AM' },
      { slot: 'Afternoon', clock: '02:00 PM' },
      { slot: 'Evening', clock: '05:45 PM' },
      { slot: 'Evening', clock: '08:00 PM' },
    ];

    for (let k = 0; k < paceCount; k++) {
      if (dayNum === 1 && k === 0) continue;
      const attr = attractions[(idx * 2 + k) % attractions.length];
      const t = times[k] || times[2];
      dayActivities.push({
        id: `gen-d${dayNum}-${k}-${Date.now().toString(36).slice(-3)}`,
        timeOfDay: t.slot,
        time: t.clock,
        title: attr.name,
        location: `${matchedDest.name} · ${attr.type}`,
        category:
          attr.type.toLowerCase().includes('beach') || attr.type.toLowerCase().includes('lake')
            ? ('Nature' as const)
            : attr.type.toLowerCase().includes('adventure') || attr.type.toLowerCase().includes('trail')
            ? ('Adventure' as const)
            : ('Cultural' as const),
        durationHours: 2,
        estimatedCostINR: Math.round((attr.entryFeeINR + 250) * Math.min(1.5, styleMultiplier)),
        notes: `Estimated pricing aligned with your ${request.travelPace.toLowerCase()} pace and ${request.foodPref.toLowerCase()} preference.`,
        mapX: 25 + ((idx * 17 + k * 21) % 55),
        mapY: 22 + ((idx * 13 + k * 19) % 58),
      });
    }

    const r1 = restaurants[idx % restaurants.length];
    const r2 = restaurants[(idx + 1) % restaurants.length];

    return {
      dayNumber: dayNum,
      title:
        dayNum === 1
          ? `Arrival & ${matchedDest.name} Introduction`
          : dayNum === safeDays
          ? 'Final Morning & Return Journey'
          : matchedDest.highlights[(dayNum - 1) % matchedDest.highlights.length],
      dateLabel,
      summary:
        dayNum === 1
          ? `Smooth check-in and relaxed orientation through central ${matchedDest.name}.`
          : dayNum === safeDays
          ? `Leisurely breakfast, souvenir pick-up, and onward transfer back to ${originLabel}.`
          : `Curated highlights balanced around your ${request.travelStyle.toLowerCase()} budget and ${request.interests.slice(0, 2).join(', ') || 'local culture'} interests.`,
      localTransportTip:
        request.travelStyle === 'Budget'
          ? 'Use local shared transit & metro/autos (~₹450/day est.)'
          : request.travelStyle === 'Luxury'
          ? 'Private AC chauffeur car for full-day flexibility (~₹2,200/day est.)'
          : 'Pre-booked cabs & local rickshaws (~₹850/day est.)',
      localTransportCostINR: Math.round(
        request.travelStyle === 'Budget' ? 450 : request.travelStyle === 'Luxury' ? 2200 : 850
      ),
      activities: dayActivities,
      diningSuggestions: [
        {
          meal: 'Lunch',
          restaurant: r1.name,
          cuisine: `${r1.cuisine} · ${request.foodPref}`,
          estimatedCostINR: Math.round(r1.avgCostINR * 0.55 * Math.min(1.3, styleMultiplier)),
        },
        {
          meal: 'Dinner',
          restaurant: r2.name,
          cuisine: `${r2.cuisine} · ${request.foodPref}`,
          estimatedCostINR: Math.round(r2.avgCostINR * 0.6 * Math.min(1.3, styleMultiplier)),
        },
      ],
    };
  });

  const emergencyReserveINR = Math.round(Math.max(5000, request.totalBudgetINR) * 0.1);
  const internationalNotes: string[] = [];
  if (isInternational) {
    internationalNotes.push(
      'Allow 3+ hours before international departure for check-in, security, and immigration.',
      'Account for arrival immigration, baggage claim, airport-to-city transfer, and check-in/out windows.',
      'Pace Day 1 lightly after overnight or cross-timezone flights to reduce jet-lag fatigue.'
    );
    if (travelInfo) {
      internationalNotes.push(
        `Local currency: ${travelInfo.localCurrency} · Timezone: ${travelInfo.timezone}.`,
        `Verify visa/entry requirements via ${travelInfo.officialSourceName} before booking non-refundable fares.`
      );
    }
    if (additionalDests.length > 0) {
      internationalNotes.push(
        `Multi-city / open-jaw route includes: ${[matchedDest.name, ...additionalDests].join(' → ')}. Allow transit buffer between cities.`
      );
    }
  }

  const trip: Trip = {
    id: `trip-${Date.now()}`,
    title: `${matchedDest.name}${additionalDests.length ? ` + ${additionalDests.join(', ')}` : ''} ${safeDays}-Day ${request.travelStyle} Plan`,
    destinationId: matchedDest.id,
    destinationName: matchedDest.name,
    origin: originLabel,
    departureDate: request.departureDate,
    returnDate: request.returnDate,
    days: safeDays,
    nights: safeNights,
    adults: Math.max(1, request.adults),
    children: Math.max(0, request.children),
    totalBudgetINR: Math.max(5000, request.totalBudgetINR),
    budgetCurrency: request.budgetCurrency || 'INR',
    tripType,
    originCountry: request.originCountry,
    destinationCountry: request.destinationCountry || matchedDest.country,
    additionalDestinations: additionalDests.length > 0 ? additionalDests : undefined,
    isInternational,
    internationalNotes: internationalNotes.length > 0 ? internationalNotes : undefined,
    emergencyReserveINR,
    travelStyle: request.travelStyle,
    travelPace: request.travelPace,
    foodPref: request.foodPref,
    accommodationPref: request.accommodationPref,
    interests: request.interests.length > 0 ? request.interests : ['Sightseeing', 'Food'],
    heroImage: matchedDest.image || IMAGES.hero,
    selectedTransport,
    alternativeTransports,
    selectedHotel,
    alternativeHotels,
    itinerary,
    status: 'Planned',
    savedAt: new Date().toISOString().slice(0, 10),
    isDemo: true,
  };

  // Validate budget summary calculation
  calculateTripBudget({
    totalBudgetINR: trip.totalBudgetINR,
    transportFarePerPersonINR: trip.selectedTransport.farePerPersonINR,
    hotelPricePerNightINR: trip.selectedHotel.pricePerNightINR,
    hotelTaxesPerNightINR: trip.selectedHotel.taxesPerNightINR,
    nights: trip.nights,
    adults: trip.adults,
    children: trip.children,
    itinerary: trip.itinerary,
    roundTrip: tripType !== 'one_way',
  });

  return {
    trip,
    priceSource: 'estimated',
    providerNotice:
      'External live fare APIs are not configured in this environment. Prices shown are structured estimates converted to INR base.',
  };
}
