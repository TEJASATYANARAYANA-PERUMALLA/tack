import { apiClient } from './apiClient';
import type {
  ServiceResponse,
  Destination,
  Hotel,
  Flight,
  Train,
  Bus,
  CarRental,
  Ferry,
  Activity,
  Offer,
  TripPlanRequest,
  Trip,
  TransportOption,
  ItineraryDay,
} from '../types/travel';
import {
  DESTINATIONS,
  HOTELS,
  FLIGHTS,
  TRAINS,
  BUSES,
  CAR_RENTALS,
  FERRIES,
  ACTIVITIES,
  OFFERS,
  IMAGES,
} from '../data/demoData';

function wrapResponse<T>(data: T): ServiceResponse<T> {
  return {
    data,
    error: null,
    loading: false,
    source: 'demo-local',
    timestamp: new Date().toISOString(),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchDestinations(): Promise<ServiceResponse<Destination[]>> {
  return wrapResponse(DESTINATIONS);
}

export async function fetchDestinationById(id: string): Promise<ServiceResponse<Destination | null>> {
  const found = DESTINATIONS.find((d) => d.id === id) || null;
  return wrapResponse(found);
}

export async function fetchHotels(): Promise<ServiceResponse<Hotel[]>> {
  return wrapResponse(HOTELS);
}

export async function fetchHotelById(id: string): Promise<ServiceResponse<Hotel | null>> {
  const found = HOTELS.find((h) => h.id === id) || null;
  return wrapResponse(found);
}

export async function fetchFlights(): Promise<ServiceResponse<Flight[]>> {
  return wrapResponse(FLIGHTS);
}

export async function fetchTrains(): Promise<ServiceResponse<Train[]>> {
  return wrapResponse(TRAINS);
}

export async function fetchBuses(): Promise<ServiceResponse<Bus[]>> {
  return wrapResponse(BUSES);
}

export async function fetchCarRentals(): Promise<ServiceResponse<CarRental[]>> {
  return wrapResponse(CAR_RENTALS);
}

export async function fetchFerries(): Promise<ServiceResponse<Ferry[]>> {
  return wrapResponse(FERRIES);
}

export async function fetchActivities(): Promise<ServiceResponse<Activity[]>> {
  return wrapResponse(ACTIVITIES);
}

export async function fetchOffers(): Promise<ServiceResponse<Offer[]>> {
  return wrapResponse(OFFERS);
}

/**
 * Budget-Based Trip Planner service connected to the TripMate AI backend.
 * Falls back gracefully to the local structured demo generator if the backend is unreachable.
 */
export async function generateDemoTripPlan(
  request: TripPlanRequest
): Promise<ServiceResponse<Trip>> {
  try {
    const res = await apiClient.generateTripPlan(request);
    if (res.data) {
      return {
        data: res.data,
        error: null,
        loading: false,
        source: 'demo-local',
        timestamp: res.timestamp || new Date().toISOString(),
      };
    }
  } catch {
    // Graceful fallback keeps frontend planner functional in offline preview
  }

  await delay(650);

  const rawDest = request.destination.trim();
  const normalizedDest = rawDest.toLowerCase();
  const { findIndiaCatalogEntry, getCatalogImage } = await import('../data/indiaCatalog');
  const existingDest = request.surpriseMe
    ? DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)]
    : DESTINATIONS.find(
        (d) =>
          d.name.toLowerCase() === normalizedDest ||
          d.id.toLowerCase() === normalizedDest ||
          d.name.toLowerCase().includes(normalizedDest)
      );
  const indiaMatch = !request.surpriseMe && !existingDest ? findIndiaCatalogEntry(rawDest) : undefined;
  const matchedDest: Destination = existingDest
    ? existingDest
    : indiaMatch
    ? {
        id: indiaMatch.slug,
        name: indiaMatch.name,
        stateOrCountry: `${indiaMatch.district}, ${indiaMatch.stateName}, India`,
        region: indiaMatch.categories.includes('Beach') ? 'Coastal' : indiaMatch.categories.includes('Heritage') ? 'Heritage' : 'Mountains',
        tagline: indiaMatch.summary,
        description: indiaMatch.summary,
        image: getCatalogImage(indiaMatch),
        avgDailyBudgetINR: indiaMatch.avgDailyBudgetINR,
        bestTimeToVisit: indiaMatch.bestTime,
        idealDurationDays: 3,
        rating: 4.7,
        reviewCount: 0,
        highlights: [`${indiaMatch.name} scenic highlights`, `${indiaMatch.district} culture & cuisine`],
        attractions: [
          { name: `${indiaMatch.name} Sightseeing`, type: indiaMatch.categories[0] || 'Nature', duration: '2 hrs', entryFeeINR: 50, lat: indiaMatch.lat, lng: indiaMatch.lng },
          { name: `${indiaMatch.name} Viewpoint`, type: 'Nature', duration: '2 hrs', entryFeeINR: 50, lat: indiaMatch.lat + 0.01, lng: indiaMatch.lng + 0.01 },
        ],
        restaurants: [
          { name: `${indiaMatch.name} Local Kitchen`, cuisine: indiaMatch.stateName, avgCostINR: 550, specialty: 'Regional specialty' },
        ],
        mapCenter: { x: 50, y: 50 },
      }
    : {
        id: `custom-${normalizedDest.replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'trip'}`,
        name: rawDest || 'Custom Destination',
        stateOrCountry: request.destinationCountry || 'India',
        region: 'Domestic',
        tagline: `Custom trip plan for ${rawDest || 'your destination'}.`,
        description: `Personalized itinerary for ${rawDest || 'your destination'}.`,
        image: IMAGES.hero,
        avgDailyBudgetINR: 3800,
        bestTimeToVisit: 'October – March',
        idealDurationDays: 3,
        rating: 4.5,
        reviewCount: 0,
        highlights: [`Explore ${rawDest || 'town centre'}`, 'Local viewpoints & food'],
        attractions: [
          { name: `${rawDest || 'Local'} Core Sightseeing`, type: 'Cultural', duration: '2 hrs', entryFeeINR: 0, lat: 0, lng: 0 },
          { name: `${rawDest || 'Local'} Viewpoint`, type: 'Nature', duration: '2 hrs', entryFeeINR: 50, lat: 0, lng: 0 },
        ],
        restaurants: [
          { name: `${rawDest || 'Local'} Regional Kitchen`, cuisine: 'Regional', avgCostINR: 500, specialty: 'Local thali' },
        ],
        mapCenter: { x: 50, y: 50 },
      };

  const styleMultiplier =
    request.travelStyle === 'Budget'
      ? 0.72
      : request.travelStyle === 'Standard'
      ? 1.0
      : request.travelStyle === 'Premium'
      ? 1.38
      : 1.85;

  const destinationHotels = HOTELS.filter((h) => h.destinationId === matchedDest.id);
  const hotelPool = destinationHotels.length >= 2 ? destinationHotels : [...destinationHotels, ...HOTELS.slice(0, 3)];
  const uniqueHotels = Array.from(new Map(hotelPool.map((h) => [h.id, h])).values());

  // Import-free inline budget estimator to pick best combo fitting user's target budget
  const effectiveTravelers = Math.max(1, request.adults) + Math.max(0, request.children) * 0.65;
  const roomsNeeded = Math.max(1, Math.ceil(Math.max(1, request.adults) / 2));
  const safeNights = Math.max(1, request.nights);
  const safeDays = Math.max(2, Math.min(10, request.days));

  const sortedHotels = [...uniqueHotels].sort((a, b) => a.pricePerNightINR - b.pricePerNightINR);
  const preferredHotel =
    request.travelStyle === 'Budget'
      ? sortedHotels[0]
      : request.travelStyle === 'Luxury' || request.travelStyle === 'Premium'
      ? sortedHotels[sortedHotels.length - 1]
      : sortedHotels[Math.min(1, sortedHotels.length - 1)];

  const originLabel = request.origin.trim() || 'Bengaluru';
  const transportOptions: TransportOption[] = [];

  if (request.preferredTransport.includes('flight') || request.preferredTransport.length === 0) {
    transportOptions.push({
      id: `opt-fl-${matchedDest.id}`,
      mode: 'flight',
      provider: 'IndiSky Air',
      title: `IS 402 · Direct Flight to ${matchedDest.name}`,
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '07:10',
      arrivalTime: '09:35',
      durationLabel: '2h 25m',
      farePerPersonINR: Math.round(4400 * Math.min(1.4, styleMultiplier)),
      stopsLabel: 'Non-stop',
      classLabel: request.travelStyle === 'Luxury' ? 'Business' : 'Economy',
      availabilityLabel: 'Available (demo)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('train') || request.preferredTransport.length === 0) {
    transportOptions.push({
      id: `opt-tr-${matchedDest.id}`,
      mode: 'train',
      provider: 'Indian Rail (Demo)',
      title: `Superfast Express to ${matchedDest.name}`,
      origin: originLabel,
      destination: `${matchedDest.name} Jn`,
      departureTime: '20:15',
      arrivalTime: '07:45 (+1)',
      durationLabel: '11h 30m',
      farePerPersonINR: request.travelStyle === 'Luxury' ? 3200 : 1680,
      stopsLabel: 'Overnight',
      classLabel: request.travelStyle === 'Budget' ? 'SL' : '3A',
      availabilityLabel: 'Available (demo)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('bus')) {
    transportOptions.push({
      id: `opt-bs-${matchedDest.id}`,
      mode: 'bus',
      provider: 'Meridian Volvo Coaches',
      title: `AC Multi-Axle Sleeper Coach`,
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '21:30',
      arrivalTime: '08:15 (+1)',
      durationLabel: '10h 45m',
      farePerPersonINR: 1350,
      stopsLabel: '2 rest stops',
      classLabel: 'AC Sleeper',
      availabilityLabel: '11 seats left (demo)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('car')) {
    transportOptions.push({
      id: `opt-cr-${matchedDest.id}`,
      mode: 'car',
      provider: 'DriveGrid Rentals (Demo)',
      title: `SUV / Sedan Road Trip`,
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '06:00',
      arrivalTime: '14:00',
      durationLabel: '8h 00m drive',
      farePerPersonINR: 2100,
      stopsLabel: 'Flexible',
      classLabel: 'Self-Drive',
      availabilityLabel: 'Ready (demo)',
      isDemo: true,
    });
  }
  if (request.preferredTransport.includes('ferry') || matchedDest.id === 'andaman') {
    transportOptions.push({
      id: `opt-fr-${matchedDest.id}`,
      mode: 'ferry',
      provider: 'CoralWave Catamarans',
      title: 'Coastal Catamaran Transfer',
      origin: 'Main Port',
      destination: matchedDest.name,
      departureTime: '08:15',
      arrivalTime: '09:45',
      durationLabel: '1h 30m',
      farePerPersonINR: 1650,
      stopsLabel: 'Direct crossing',
      classLabel: 'Premium Cabin',
      availabilityLabel: 'Available (demo)',
      isDemo: true,
    });
  }

  // Fallback alternative if only 1 mode was checked
  if (transportOptions.length < 2) {
    transportOptions.push({
      id: `opt-alt-${matchedDest.id}`,
      mode: 'train',
      provider: 'Indian Rail (Demo)',
      title: 'Alternate Express Rail Option',
      origin: originLabel,
      destination: matchedDest.name,
      departureTime: '19:40',
      arrivalTime: '07:20 (+1)',
      durationLabel: '11h 40m',
      farePerPersonINR: 1590,
      stopsLabel: 'Overnight',
      classLabel: '3A AC',
      availabilityLabel: 'Available (demo)',
      isDemo: true,
    });
  }

  // Reserve ~30% estimate for meals/activities/local transit while choosing hotel & transport
  const dailyVariableEst = Math.round(
    (request.travelStyle === 'Budget' ? 1400 : request.travelStyle === 'Luxury' ? 4200 : 2100) *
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
      t.farePerPersonINR * effectiveTravelers * 2 +
        (h.pricePerNightINR + h.taxesPerNightINR) * safeNights * roomsNeeded
    );

  // If preferred combo exceeds budget, find the best-value combo that fits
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

  const alternativeHotels = uniqueHotels.filter((h) => h.id !== selectedHotel.id).slice(0, 3);
  const alternativeTransports = transportOptions.filter((t) => t.id !== selectedTransport.id);
  const paceCount = request.travelPace === 'Relaxed' ? 2 : request.travelPace === 'Packed' ? 4 : 3;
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
      : baseDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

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
        notes: `Demo recommendation aligned with your ${request.travelPace.toLowerCase()} pace and ${request.foodPref.toLowerCase()} dining note.`,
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
          ? `Final Morning & Return Journey`
          : `${matchedDest.highlights[(dayNum - 1) % matchedDest.highlights.length]}`,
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
        (request.travelStyle === 'Budget' ? 450 : request.travelStyle === 'Luxury' ? 2200 : 850)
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

  const trip: Trip = {
    id: `trip-${Date.now()}`,
    title: `${matchedDest.name} ${safeDays}-Day ${request.travelStyle} Plan`,
    destinationId: matchedDest.id,
    destinationName: matchedDest.name,
    origin: originLabel,
    departureDate: request.departureDate,
    returnDate: request.returnDate,
    days: safeDays,
    nights: Math.max(1, request.nights),
    adults: Math.max(1, request.adults),
    children: Math.max(0, request.children),
    totalBudgetINR: Math.max(5000, request.totalBudgetINR),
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

  return wrapResponse(trip);
}
