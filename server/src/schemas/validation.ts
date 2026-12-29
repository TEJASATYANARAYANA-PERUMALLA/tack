import { z } from 'zod';

export const transportModeSchema = z.enum(['flight', 'train', 'bus', 'car', 'ferry']);

export const tripPlanRequestSchema = z.object({
  origin: z.string().trim().min(1).max(120),
  destination: z.string().trim().max(120).default(''),
  surpriseMe: z.boolean().default(false),
  totalBudgetINR: z.number().finite().min(5000).max(50000000),
  budgetCurrency: z
    .enum(['INR', 'USD', 'EUR', 'GBP', 'AED', 'JPY', 'SGD', 'THB', 'AUD', 'CAD', 'CHF'])
    .optional(),
  tripType: z.enum(['round_trip', 'one_way', 'multi_city', 'open_jaw']).optional(),
  originCountry: z.string().trim().max(80).optional(),
  destinationCountry: z.string().trim().max(80).optional(),
  additionalDestinations: z.array(z.string().trim().min(1).max(120)).max(6).optional(),
  days: z.number().int().min(2).max(30),
  nights: z.number().int().min(1).max(29),
  departureDate: z.string().trim().min(8).max(30),
  returnDate: z.string().trim().min(8).max(30),
  adults: z.number().int().min(1).max(20),
  children: z.number().int().min(0).max(15).default(0),
  preferredTransport: z.array(transportModeSchema).min(1).max(5),
  accommodationPref: z.enum([
    'Hostel / Homestay',
    'Boutique Hotel',
    '3-Star Hotel',
    '4-Star Resort',
    '5-Star Luxury',
  ]),
  foodPref: z.enum([
    'Any',
    'Vegetarian',
    'Vegan',
    'Local Street & Regional',
    'Fine Dining',
    'Halal / Jain Friendly',
  ]),
  interests: z.array(z.string().trim().max(40)).max(15).default([]),
  travelStyle: z.enum(['Budget', 'Standard', 'Premium', 'Luxury']),
  travelPace: z.enum(['Relaxed', 'Balanced', 'Packed']),
});

export const saveTripSchema = z.object({
  clientRefId: z.string().trim().max(120).optional(),
  title: z.string().trim().min(2).max(180),
  destinationId: z.string().trim().min(1).max(120),
  destinationName: z.string().trim().min(1).max(120),
  origin: z.string().trim().min(1).max(120),
  departureDate: z.string().trim().min(4).max(40),
  returnDate: z.string().trim().min(4).max(40),
  days: z.number().int().min(1).max(30),
  nights: z.number().int().min(0).max(29),
  adults: z.number().int().min(1).max(20),
  children: z.number().int().min(0).max(15).default(0),
  totalBudgetINR: z.number().finite().min(0).max(50000000),
  travelStyle: z.string().trim().max(40).default('Standard'),
  travelPace: z.string().trim().max(40).default('Balanced'),
  foodPref: z.string().trim().max(60).default('Any'),
  accommodationPref: z.string().trim().max(60).default('Boutique Hotel'),
  interests: z.array(z.string().trim().max(50)).max(20).default([]),
  heroImage: z.string().trim().max(600).default(''),
  selectedTransport: z.record(z.string(), z.unknown()).nullable().optional(),
  alternativeTransports: z.array(z.record(z.string(), z.unknown())).max(10).default([]),
  selectedHotel: z.record(z.string(), z.unknown()).nullable().optional(),
  alternativeHotels: z.array(z.record(z.string(), z.unknown())).max(10).default([]),
  itinerary: z.array(z.record(z.string(), z.unknown())).max(30).default([]),
  status: z.enum(['Draft', 'Planned', 'Upcoming', 'Completed']).default('Planned'),
  isDemo: z.boolean().default(true),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(25).optional(),
  city: z.string().trim().max(80).optional(),
  preferences: z
    .object({
      currency: z
        .enum(['INR', 'USD', 'EUR', 'GBP', 'AED', 'JPY', 'SGD', 'THB', 'AUD', 'CAD', 'CHF'])
        .optional(),
      preferredTransport: z.array(transportModeSchema).optional(),
      seatPreference: z.enum(['Window', 'Aisle', 'Any']).optional(),
      mealPreference: z
        .enum([
          'Any',
          'Vegetarian',
          'Vegan',
          'Local Street & Regional',
          'Fine Dining',
          'Halal / Jain Friendly',
        ])
        .optional(),
      travelStyle: z.enum(['Budget', 'Standard', 'Premium', 'Luxury']).optional(),
      priceAlerts: z.boolean().optional(),
      tripReminders: z.boolean().optional(),
      newsletter: z.boolean().optional(),
    })
    .optional(),
});

export const createBookingSchema = z.object({
  type: z.enum(['Flight', 'Train', 'Bus', 'Car Rental', 'Ferry', 'Hotel', 'Activity']),
  title: z.string().trim().min(2).max(200),
  subtitle: z.string().trim().max(240).default(''),
  travelDate: z.string().trim().min(4).max(40),
  travelers: z.number().int().min(1).max(30).default(1),
  totalAmountINR: z.number().finite().positive().max(10000000),
  provider: z.string().trim().max(120).default('TripMate'),
  customerName: z.string().trim().max(120).optional(),
  tripId: z.string().uuid().optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  details: z.record(z.string(), z.string().max(200)).default({}),
});

export const transitionBookingSchema = z.object({
  nextStatus: z.enum([
    'DRAFT',
    'QUOTED',
    'PRICE_REVALIDATION',
    'AWAITING_USER_CONFIRMATION',
    'PAYMENT_PENDING',
    'BOOKING_PENDING',
    'CONFIRMED',
    'FAILED',
    'CANCEL_REQUESTED',
    'CANCELLED',
    'REFUND_PENDING',
    'REFUNDED',
  ]),
  reason: z.string().trim().max(240).optional(),
});

export const createRazorpayOrderSchema = z.object({
  bookingId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const verifyRazorpayPaymentSchema = z.object({
  bookingId: z.string().uuid(),
  razorpayOrderId: z.string().trim().min(4).max(128),
  razorpayPaymentId: z.string().trim().min(4).max(128),
  razorpaySignature: z.string().trim().min(8).max(256),
});

export const createGroupTripSchema = z.object({
  title: z.string().trim().min(2).max(140),
  destination: z.string().trim().min(2).max(120),
  dates: z.string().trim().min(2).max(100),
  budgetINR: z.number().finite().min(1000).max(50000000),
});

export const addGroupMemberSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(160),
  role: z.enum(['Organizer', 'Member']).default('Member'),
  avatarInitials: z.string().trim().max(4).optional(),
  contributedINR: z.number().finite().min(0).default(0),
});

export const addGroupExpenseSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.enum(['Transport', 'Stay', 'Food', 'Activities', 'Shopping', 'Other']),
  amountINR: z.number().finite().positive().max(10000000),
  paidByMemberId: z.string().uuid(),
  splitAmongMemberIds: z.array(z.string().uuid()).min(1).max(50),
  date: z.string().trim().min(4).max(30),
  notes: z.string().trim().max(400).optional(),
});

export const createSupportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(2000),
  category: z.enum(['Refund', 'Itinerary', 'Booking Change', 'Account', 'Feedback']).default('Booking Change'),
  priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  customerName: z.string().trim().max(120).optional(),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum(['Open', 'In Review', 'Resolved']),
});

export const savedPlaceSchema = z.object({
  itemId: z.string().trim().min(1).max(120),
  itemType: z.enum(['destination', 'hotel', 'activity']).default('destination'),
  label: z.string().trim().max(160).default(''),
});

export const createDocumentSchema = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.enum(['Ticket', 'Hotel Voucher', 'ID Proof', 'Insurance', 'Permit']),
  tripName: z.string().trim().min(1).max(160),
  reference: z.string().trim().min(1).max(80),
  fileSize: z.string().trim().max(40).default('Metadata only'),
  tripId: z.string().uuid().optional(),
});

export const agentChatSchema = z.object({
  sessionId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
  language: z.string().trim().max(16).optional(),
  context: z
    .object({
      origin: z.string().trim().max(100).optional(),
      destination: z.string().trim().max(100).optional(),
      budgetINR: z.number().finite().min(0).max(50000000).optional(),
      days: z.number().int().min(1).max(30).optional(),
    })
    .optional(),
});

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});
