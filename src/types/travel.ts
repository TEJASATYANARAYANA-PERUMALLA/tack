import type { SupportedCurrency } from '../utils/currency';

export type TransportMode = 'flight' | 'train' | 'bus' | 'car' | 'ferry';

export type TravelStyle = 'Budget' | 'Standard' | 'Premium' | 'Luxury';
export type TravelPace = 'Relaxed' | 'Balanced' | 'Packed';
export type AccommodationPref = 'Hostel / Homestay' | 'Boutique Hotel' | '3-Star Hotel' | '4-Star Resort' | '5-Star Luxury';
export type FoodPref = 'Any' | 'Vegetarian' | 'Vegan' | 'Local Street & Regional' | 'Fine Dining' | 'Halal / Jain Friendly';
export type TimeOfDay = 'Morning' | 'Afternoon' | 'Evening';

export interface ServiceResponse<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  source: 'demo-local';
  timestamp: string;
}

export interface UserPreferences {
  currency: SupportedCurrency;
  preferredTransport: TransportMode[];
  seatPreference: 'Window' | 'Aisle' | 'Any';
  mealPreference: FoodPref;
  travelStyle: TravelStyle;
  priceAlerts: boolean;
  tripReminders: boolean;
  newsletter: boolean;
}

export type CanonicalRole = 'USER' | 'ADMIN' | 'SUPPORT' | 'CONTENT_MANAGER';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  memberSince: string;
  role: 'traveler' | 'user' | 'admin' | 'support' | 'content_manager';
  canonicalRole?: CanonicalRole;
  permissions?: string[];
  accountStatus?: string;
  emailVerified?: boolean;
  mfaEnabled?: boolean;
  avatarInitials: string;
  preferences: UserPreferences;
}

export interface Traveler {
  id: string;
  name: string;
  type: 'adult' | 'child';
  age: number;
  idType?: 'Passport' | 'Aadhaar' | 'Driving Licence';
  idNumberMasked?: string;
}

export interface InternationalTravelInfo {
  country: string;
  countryCode: string;
  visaGuidance: string;
  passportValidity: string;
  localCurrency: SupportedCurrency;
  timezone: string;
  primaryLanguages: string[];
  emergencyContacts: string;
  localTransitSummary: string;
  weatherOverview: string;
  customsAndEtiquette: string;
  officialSourceName: string;
  officialSourceUrl: string;
  lastReviewed: string;
  verifiedLive: false;
}

export interface Destination {
  id: string;
  name: string;
  stateOrCountry: string;
  region: 'Domestic' | 'Coastal' | 'Mountains' | 'Heritage' | 'Wellness' | 'Adventure' | 'International';
  country?: string;
  countryCode?: string;
  continent?: 'Asia' | 'Europe' | 'Middle East' | 'North America' | 'South America' | 'Africa' | 'Oceania';
  isInternational?: boolean;
  localCurrency?: SupportedCurrency;
  timezone?: string;
  tagline: string;
  description: string;
  image: string;
  avgDailyBudgetINR: number;
  bestTimeToVisit: string;
  idealDurationDays: number;
  rating: number;
  reviewCount: number;
  highlights: string[];
  attractions: Array<{ name: string; type: string; duration: string; entryFeeINR: number; lat: number; lng: number }>;
  restaurants: Array<{ name: string; cuisine: string; avgCostINR: number; specialty: string }>;
  mapCenter: { x: number; y: number };
}

export interface Activity {
  id: string;
  title: string;
  destinationId: string;
  destinationName: string;
  category: 'Adventure' | 'Cultural' | 'Family' | 'Food & Drink' | 'Nature' | 'Wellness';
  durationHours: number;
  priceINR: number;
  rating: number;
  reviewCount: number;
  bestTime: TimeOfDay;
  description: string;
  highlights: string[];
  image: string;
}

export interface ItineraryActivity {
  id: string;
  timeOfDay: TimeOfDay;
  time: string;
  title: string;
  location: string;
  category: Activity['category'] | 'Transit' | 'Dining' | 'Check-in';
  durationHours: number;
  estimatedCostINR: number;
  notes: string;
  mapX: number;
  mapY: number;
}

export interface ItineraryDay {
  dayNumber: number;
  title: string;
  dateLabel: string;
  summary: string;
  localTransportTip: string;
  localTransportCostINR: number;
  activities: ItineraryActivity[];
  diningSuggestions: Array<{ meal: 'Breakfast' | 'Lunch' | 'Dinner'; restaurant: string; cuisine: string; estimatedCostINR: number }>;
}

export interface TransportOption {
  id: string;
  mode: TransportMode;
  provider: string;
  title: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  farePerPersonINR: number;
  stopsLabel: string;
  classLabel: string;
  availabilityLabel: string;
  isDemo: true;
}

export interface Flight {
  id: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  origin: string;
  originCode: string;
  destination: string;
  destinationCode: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  durationLabel: string;
  stops: number;
  stopCity?: string;
  cabinClass: 'Economy' | 'Premium Economy' | 'Business' | 'First';
  priceINR: number;
  baggage: string;
  refundable: boolean;
  seatsLeft: number;
  amenities: string[];
}

export interface Train {
  id: string;
  trainNumber: string;
  trainName: string;
  originStation: string;
  originCode: string;
  destinationStation: string;
  destinationCode: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  runsOn: string;
  classes: Array<{
    code: '1A' | '2A' | '3A' | 'SL' | 'CC' | 'EC';
    label: string;
    fareINR: number;
    availability: 'Available' | 'RAC' | 'Waitlist' | 'Filling Fast';
    seatsCount: number;
  }>;
}

export interface BusSeat {
  id: string;
  label: string;
  deck: 'Lower' | 'Upper';
  row: number;
  col: number;
  type: 'Seater' | 'Sleeper';
  status: 'available' | 'booked' | 'ladies';
  priceINR: number;
}

export interface Bus {
  id: string;
  operator: string;
  busType: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  ac: boolean;
  layoutType: 'Sleeper' | 'Seater' | 'Sleeper + Seater';
  rating: number;
  reviewCount: number;
  baseFareINR: number;
  seatsAvailable: number;
  boardingPoints: Array<{ name: string; time: string }>;
  droppingPoints: Array<{ name: string; time: string }>;
  amenities: string[];
  seatMap: BusSeat[];
}

export interface CarRental {
  id: string;
  model: string;
  brand: string;
  category: 'Hatchback' | 'Sedan' | 'SUV' | 'Luxury' | 'EV' | 'Tempo Traveller';
  transmission: 'Manual' | 'Automatic';
  fuel: 'Petrol' | 'Diesel' | 'Electric' | 'Hybrid';
  seats: number;
  luggageBags: number;
  serviceType: 'Self-Drive' | 'Chauffeur-Driven';
  pricePerDayINR: number;
  includedKmPerDay: number;
  extraKmRateINR: number;
  rating: number;
  provider: string;
  pickupLocation: string;
  features: string[];
}

export interface Ferry {
  id: string;
  operator: string;
  vesselName: string;
  departurePort: string;
  arrivalPort: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  classOptions: Array<{ name: 'Deck' | 'Premium Cabin' | 'Royal Lounge'; fareINR: number; seatsLeft: number }>;
  frequency: string;
  rating: number;
  amenities: string[];
}

export interface HotelRoom {
  id: string;
  name: string;
  bedType: string;
  sizeSqFt: number;
  maxGuests: number;
  pricePerNightINR: number;
  breakfastIncluded: boolean;
  freeCancellation: boolean;
  roomsLeft: number;
  features: string[];
}

export interface Hotel {
  id: string;
  name: string;
  destinationId: string;
  city: string;
  locality: string;
  propertyType: 'Hotel' | 'Resort' | 'Boutique Stay' | 'Homestay' | 'Villa';
  stars: number;
  rating: number;
  reviewCount: number;
  pricePerNightINR: number;
  taxesPerNightINR: number;
  image: string;
  gallery: string[];
  amenities: string[];
  description: string;
  highlights: string[];
  policies: {
    checkIn: string;
    checkOut: string;
    cancellation: string;
    petsAllowed: boolean;
    idRequired: string;
  };
  rooms: HotelRoom[];
}

export interface BudgetBreakdown {
  transport: number;
  accommodation: number;
  activities: number;
  food: number;
  localTransit: number;
  totalEstimated: number;
  remainingBudget: number;
  isOverBudget: boolean;
  utilizationPct: number;
}

export type TripType = 'round_trip' | 'one_way' | 'multi_city' | 'open_jaw';

export interface TripPlanRequest {
  origin: string;
  destination: string;
  surpriseMe: boolean;
  totalBudgetINR: number;
  budgetCurrency?: SupportedCurrency;
  tripType?: TripType;
  originCountry?: string;
  destinationCountry?: string;
  additionalDestinations?: string[];
  days: number;
  nights: number;
  departureDate: string;
  returnDate: string;
  adults: number;
  children: number;
  preferredTransport: TransportMode[];
  accommodationPref: AccommodationPref;
  foodPref: FoodPref;
  interests: string[];
  travelStyle: TravelStyle;
  travelPace: TravelPace;
}

export interface Trip {
  id: string;
  title: string;
  destinationId: string;
  destinationName: string;
  origin: string;
  departureDate: string;
  returnDate: string;
  days: number;
  nights: number;
  adults: number;
  children: number;
  totalBudgetINR: number;
  budgetCurrency?: SupportedCurrency;
  tripType?: TripType;
  originCountry?: string;
  destinationCountry?: string;
  additionalDestinations?: string[];
  isInternational?: boolean;
  internationalNotes?: string[];
  emergencyReserveINR?: number;
  travelStyle: TravelStyle;
  travelPace: TravelPace;
  foodPref: FoodPref;
  accommodationPref: AccommodationPref;
  interests: string[];
  heroImage: string;
  selectedTransport: TransportOption;
  alternativeTransports: TransportOption[];
  selectedHotel: Hotel;
  alternativeHotels: Hotel[];
  itinerary: ItineraryDay[];
  status: 'Draft' | 'Planned' | 'Upcoming' | 'Completed';
  savedAt: string;
  isDemo: true;
}

export type Itinerary = ItineraryDay[];

export interface Booking {
  id: string;
  reference: string;
  type: 'Flight' | 'Train' | 'Bus' | 'Car Rental' | 'Taxi' | 'Ferry' | 'Hotel' | 'Activity';
  title: string;
  subtitle: string;
  travelDate: string;
  travelers: number;
  totalAmountINR: number;
  status: 'Confirmed' | 'Pending' | 'Cancelled' | 'Refunded';
  provider: string;
  customerName: string;
  createdAt: string;
  details: Record<string, string>;
}

export interface Payment {
  id: string;
  bookingRef: string;
  customerName: string;
  method: 'UPI' | 'Credit Card' | 'Debit Card' | 'Net Banking';
  amountINR: number;
  status: 'Captured' | 'Pending' | 'Refunded' | 'Failed';
  date: string;
}

export interface GroupMember {
  id: string;
  name: string;
  email: string;
  role: 'Organizer' | 'Member';
  avatarInitials: string;
  contributedINR: number;
}

export interface Expense {
  id: string;
  title: string;
  category: 'Transport' | 'Stay' | 'Food' | 'Activities' | 'Shopping' | 'Other';
  amountINR: number;
  paidByMemberId: string;
  splitAmongMemberIds: string[];
  date: string;
  notes?: string;
}

export interface GroupTrip {
  id: string;
  title: string;
  destination: string;
  dates: string;
  budgetINR: number;
  members: GroupMember[];
  expenses: Expense[];
  itineraryHighlights: string[];
}

export interface Offer {
  id: string;
  title: string;
  code: string;
  category: 'Flights' | 'Hotels' | 'Trains & Buses' | 'Packages' | 'First Trip';
  discountLabel: string;
  minBookingINR: number;
  validTill: string;
  description: string;
  terms: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'price-drop' | 'booking' | 'group' | 'system' | 'traffic';
  timestamp: string;
  read: boolean;
}

export interface ProviderStatus {
  id: string;
  name: string;
  category: 'Flights GDS' | 'Railways IRCTC' | 'Bus Aggregator' | 'Hotel Inventory' | 'Car Rentals' | 'Payments';
  status: 'Operational' | 'Degraded' | 'Planned Integration';
  latencyLabel: string;
  uptimePct: number;
  bookingsCount: number;
  lastSynced: string;
}

export interface SupportTicket {
  id: string;
  ticketCode: string;
  subject: string;
  customerName: string;
  category: 'Refund' | 'Itinerary' | 'Booking Change' | 'Account' | 'Feedback';
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Review' | 'Resolved';
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  module: 'Trips' | 'Bookings' | 'Users' | 'Providers' | 'Refunds' | 'System';
  details: string;
}

export interface TravelDocument {
  id: string;
  title: string;
  category: 'Ticket' | 'Hotel Voucher' | 'ID Proof' | 'Insurance' | 'Permit';
  tripName: string;
  issueDate: string;
  fileSize: string;
  reference: string;
}
