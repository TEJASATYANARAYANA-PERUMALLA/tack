import {
  pgTable,
  uuid,
  text,
  integer,
  doublePrecision,
  numeric,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users (linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    name: text('name').notNull().default('Traveler'),
    phone: text('phone').notNull().default(''),
    city: text('city').notNull().default(''),
    role: text('role').notNull().default('traveler'), // 'traveler' | 'user' | 'admin' | 'support' | 'content_manager'
    accountStatus: text('account_status').notNull().default('ACTIVE'), // 'ACTIVE' | 'SUSPENDED' | 'DELETION_REQUESTED'
    emailVerified: boolean('email_verified').notNull().default(false),
    mfaEnabled: boolean('mfa_enabled').notNull().default(false),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
    avatarInitials: text('avatar_initials').notNull().default('TM'),
    memberSince: text('member_since').notNull().default('2026'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('users_email_idx').on(t.email),
    uniqueIndex('users_uid_idx').on(t.uid),
  ]
);

// 2. Traveler preferences
export const travelerProfiles = pgTable('traveler_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  currency: text('currency').notNull().default('INR'),
  preferredTransport: jsonb('preferred_transport').$type<string[]>().notNull().default(['flight', 'train']),
  seatPreference: text('seat_preference').notNull().default('Window'),
  mealPreference: text('meal_preference').notNull().default('Vegetarian'),
  travelStyle: text('travel_style').notNull().default('Standard'),
  priceAlerts: boolean('price_alerts').notNull().default(true),
  tripReminders: boolean('trip_reminders').notNull().default(true),
  newsletter: boolean('newsletter').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3. Destinations catalog
export const destinations = pgTable(
  'destinations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    stateOrCountry: text('state_or_country').notNull(),
    region: text('region').notNull(),
    tagline: text('tagline').notNull(),
    description: text('description').notNull(),
    imageUrl: text('image_url').notNull(),
    avgDailyBudgetInr: numeric('avg_daily_budget_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    bestTimeToVisit: text('best_time_to_visit').notNull(),
    idealDurationDays: integer('ideal_duration_days').notNull().default(4),
    rating: numeric('rating', { precision: 3, scale: 2 }).notNull().default('4.50'),
    reviewCount: integer('review_count').notNull().default(0),
    highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
    attractions: jsonb('attractions').$type<Array<Record<string, unknown>>>().notNull().default([]),
    restaurants: jsonb('restaurants').$type<Array<Record<string, unknown>>>().notNull().default([]),
    mapCenter: jsonb('map_center').$type<{ x: number; y: number }>().notNull().default({ x: 50, y: 50 }),
    isDemo: boolean('is_demo').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('destinations_region_idx').on(t.region)]
);

// 4. Trips (personal & group)
export const trips = pgTable(
  'trips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientRefId: text('client_ref_id'),
    title: text('title').notNull(),
    destinationId: text('destination_id').notNull(),
    destinationName: text('destination_name').notNull(),
    origin: text('origin').notNull(),
    departureDate: text('departure_date').notNull(),
    returnDate: text('return_date').notNull(),
    datesLabel: text('dates_label').notNull().default(''),
    days: integer('days').notNull().default(3),
    nights: integer('nights').notNull().default(2),
    adults: integer('adults').notNull().default(2),
    children: integer('children').notNull().default(0),
    totalBudgetInr: numeric('total_budget_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    travelStyle: text('travel_style').notNull().default('Standard'),
    travelPace: text('travel_pace').notNull().default('Balanced'),
    foodPref: text('food_pref').notNull().default('Any'),
    accommodationPref: text('accommodation_pref').notNull().default('Boutique Hotel'),
    interests: jsonb('interests').$type<string[]>().notNull().default([]),
    heroImage: text('hero_image').notNull().default(''),
    selectedTransport: jsonb('selected_transport').$type<Record<string, unknown>>(),
    alternativeTransports: jsonb('alternative_transports').$type<Array<Record<string, unknown>>>().notNull().default([]),
    selectedHotel: jsonb('selected_hotel').$type<Record<string, unknown>>(),
    alternativeHotels: jsonb('alternative_hotels').$type<Array<Record<string, unknown>>>().notNull().default([]),
    itineraryJson: jsonb('itinerary_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    itineraryHighlights: jsonb('itinerary_highlights').$type<string[]>().notNull().default([]),
    isGroupTrip: boolean('is_group_trip').notNull().default(false),
    status: text('status').notNull().default('Planned'), // 'Draft' | 'Planned' | 'Upcoming' | 'Completed'
    priceSource: text('price_source').notNull().default('estimated'), // 'estimated' | 'live' | 'mixed'
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('trips_user_idx').on(t.userId),
    index('trips_group_idx').on(t.userId, t.isGroupTrip),
    uniqueIndex('trips_user_client_ref_idx').on(t.userId, t.clientRefId),
  ]
);

// 5. Trip Members (Group travel)
export const tripMembers = pgTable(
  'trip_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    role: text('role').notNull().default('Member'), // 'Organizer' | 'Member'
    avatarInitials: text('avatar_initials').notNull().default('MB'),
    contributedInr: numeric('contributed_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('trip_members_trip_idx').on(t.tripId),
    uniqueIndex('trip_members_trip_email_idx').on(t.tripId, t.email),
  ]
);

// 6. Itinerary Days
export const itineraryDays = pgTable(
  'itinerary_days',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    dayNumber: integer('day_number').notNull(),
    title: text('title').notNull(),
    dateLabel: text('date_label').notNull(),
    summary: text('summary').notNull().default(''),
    localTransportTip: text('local_transport_tip').notNull().default(''),
    localTransportCostInr: numeric('local_transport_cost_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    currency: text('currency').notNull().default('INR'),
    diningSuggestions: jsonb('dining_suggestions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  },
  (t) => [
    index('itinerary_days_trip_idx').on(t.tripId),
    uniqueIndex('itinerary_days_trip_day_idx').on(t.tripId, t.dayNumber),
  ]
);

// 7. Itinerary Items
export const itineraryItems = pgTable(
  'itinerary_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    dayId: uuid('day_id')
      .notNull()
      .references(() => itineraryDays.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    timeOfDay: text('time_of_day').notNull(),
    time: text('time').notNull(),
    title: text('title').notNull(),
    location: text('location').notNull(),
    category: text('category').notNull(),
    durationHours: numeric('duration_hours', { precision: 5, scale: 2 }).notNull().default('2.00'),
    estimatedCostInr: numeric('estimated_cost_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    currency: text('currency').notNull().default('INR'),
    notes: text('notes').notNull().default(''),
    mapX: integer('map_x').notNull().default(50),
    mapY: integer('map_y').notNull().default(50),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('itinerary_items_day_idx').on(t.dayId),
    index('itinerary_items_trip_idx').on(t.tripId),
  ]
);

// 8. Saved Places / Favorites
export const savedPlaces = pgTable(
  'saved_places',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: text('item_id').notNull(),
    itemType: text('item_type').notNull().default('destination'), // 'destination' | 'hotel' | 'activity'
    label: text('label').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('saved_places_user_item_idx').on(t.userId, t.itemId)]
);

// 9. Transport Searches
export const transportSearches = pgTable(
  'transport_searches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    mode: text('mode').notNull(), // 'flight' | 'train' | 'bus' | 'car' | 'ferry'
    origin: text('origin').notNull(),
    destination: text('destination').notNull(),
    departureDate: text('departure_date').notNull().default(''),
    returnDate: text('return_date'),
    passengers: integer('passengers').notNull().default(1),
    filters: jsonb('filters').$type<Record<string, unknown>>().notNull().default({}),
    providerStatus: text('provider_status').notNull().default('DEMO_MODE'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('transport_searches_mode_idx').on(t.mode)]
);

// 10. Transport Quotes
export const transportQuotes = pgTable(
  'transport_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    searchId: uuid('search_id')
      .notNull()
      .references(() => transportSearches.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull(),
    provider: text('provider').notNull(),
    title: text('title').notNull(),
    origin: text('origin').notNull(),
    destination: text('destination').notNull(),
    departureTime: text('departure_time').notNull().default(''),
    arrivalTime: text('arrival_time').notNull().default(''),
    durationLabel: text('duration_label').notNull().default(''),
    farePerPersonInr: numeric('fare_per_person_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    stopsLabel: text('stops_label').notNull().default(''),
    classLabel: text('class_label').notNull().default(''),
    availabilityLabel: text('availability_label').notNull().default(''),
    source: text('source').notNull().default('demo'), // 'live' | 'demo' | 'unavailable'
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('transport_quotes_search_idx').on(t.searchId)]
);

// 11. Hotel Searches
export const hotelSearches = pgTable('hotel_searches', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  city: text('city').notNull(),
  checkIn: text('check_in').notNull().default(''),
  checkOut: text('check_out').notNull().default(''),
  guests: integer('guests').notNull().default(2),
  rooms: integer('rooms').notNull().default(1),
  filters: jsonb('filters').$type<Record<string, unknown>>().notNull().default({}),
  providerStatus: text('provider_status').notNull().default('DEMO_MODE'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 12. Hotel Quotes
export const hotelQuotes = pgTable(
  'hotel_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    searchId: uuid('search_id')
      .notNull()
      .references(() => hotelSearches.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    locality: text('locality').notNull().default(''),
    pricePerNightInr: numeric('price_per_night_inr', { precision: 12, scale: 2 }).notNull(),
    taxesPerNightInr: numeric('taxes_per_night_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    currency: text('currency').notNull().default('INR'),
    source: text('source').notNull().default('demo'),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('hotel_quotes_search_idx').on(t.searchId)]
);

// 13. Activity Searches
export const activitySearches = pgTable('activity_searches', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  destination: text('destination').notNull().default(''),
  category: text('category').notNull().default('All'),
  query: text('query').notNull().default(''),
  providerStatus: text('provider_status').notNull().default('DEMO_MODE'),
  resultsCount: integer('results_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 14. Activity Quotes
export const activityQuotes = pgTable(
  'activity_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    searchId: uuid('search_id')
      .notNull()
      .references(() => activitySearches.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    title: text('title').notNull(),
    destinationName: text('destination_name').notNull(),
    category: text('category').notNull(),
    durationHours: numeric('duration_hours', { precision: 5, scale: 2 }).notNull().default('2.00'),
    pricePerPersonInr: numeric('price_per_person_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    source: text('source').notNull().default('demo'), // 'live' | 'demo' | 'unavailable'
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('activity_quotes_search_idx').on(t.searchId)]
);

// 14. Bookings
export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reference: text('reference').notNull().unique(),
    idempotencyKey: text('idempotency_key').unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // 'Flight' | 'Train' | 'Bus' | 'Car Rental' | 'Ferry' | 'Hotel' | 'Activity'
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    travelDate: text('travel_date').notNull(),
    travelers: integer('travelers').notNull().default(1),
    totalAmountInr: numeric('total_amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('DRAFT'),
    // Allowed: DRAFT, QUOTED, PRICE_REVALIDATION, AWAITING_USER_CONFIRMATION,
    // PAYMENT_PENDING, BOOKING_PENDING, CONFIRMED, FAILED,
    // CANCEL_REQUESTED, CANCELLED, REFUND_PENDING, REFUNDED
    provider: text('provider').notNull().default('TripMate'),
    providerRef: text('provider_ref'),
    providerCheckoutUrl: text('provider_checkout_url'),
    quoteExpiresAt: timestamp('quote_expires_at', { withTimezone: true }),
    revalidatedAt: timestamp('revalidated_at', { withTimezone: true }),
    revalidatedAmountInr: numeric('revalidated_amount_inr', { precision: 12, scale: 2 }),
    userConfirmedAt: timestamp('user_confirmed_at', { withTimezone: true }),
    idempotencyPayloadHash: text('idempotency_payload_hash'),
    customerName: text('customer_name').notNull(),
    details: jsonb('details').$type<Record<string, string>>().notNull().default({}),
    baseAmountInr: numeric('base_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxAmountInr: numeric('tax_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    serviceFeeInr: numeric('service_fee_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    providerFeeInr: numeric('provider_fee_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    discountAmountInr: numeric('discount_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    couponCode: text('coupon_code'),
    paymentStatus: text('payment_status').notNull().default('CREATED'),
    ticketStatus: text('ticket_status').notNull().default('NOT_ISSUED'), // 'NOT_ISSUED' | 'TICKET_PENDING' | 'TICKET_ISSUED' | 'FAILED'
    cancellationPolicy: text('cancellation_policy').notNull().default('Standard provider cancellation rules apply.'),
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
    priceChangeApprovedAt: timestamp('price_change_approved_at', { withTimezone: true }),
    seatsOrRooms: text('seats_or_rooms').notNull().default(''),
    travelDateTime: text('travel_date_time').notNull().default(''),
    providerPaymentFlow: text('provider_payment_flow').notNull().default('unavailable'), // 'merchant_collect' | 'provider_redirect' | 'unavailable'
    priceSource: text('price_source').notNull().default('estimated'), // 'live' | 'estimated'
    isDemo: boolean('is_demo').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('bookings_user_idx').on(t.userId),
    index('bookings_status_idx').on(t.status),
    index('bookings_payment_status_idx').on(t.paymentStatus),
  ]
);

// 15. Booking Items
export const bookingItems = pgTable(
  'booking_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    itemType: text('item_type').notNull(),
    title: text('title').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPriceInr: numeric('unit_price_inr', { precision: 12, scale: 2 }).notNull(),
    taxesInr: numeric('taxes_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    totalInr: numeric('total_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [index('booking_items_booking_idx').on(t.bookingId)]
);

// 16. Payments
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingRef: text('booking_ref').notNull(),
    customerName: text('customer_name').notNull(),
    provider: text('provider').notNull().default('razorpay'), // 'razorpay' | 'demo'
    providerOrderId: text('provider_order_id'),
    providerPaymentId: text('provider_payment_id'),
    method: text('method').notNull().default('UPI'),
    amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('CREATED'), // 'CREATED' | 'PENDING' | 'CAPTURED' | 'FAILED' | 'REFUNDED'
    idempotencyKey: text('idempotency_key').unique(),
    paymentReference: text('payment_reference').unique(),
    amountPaise: integer('amount_paise'),
    razorpaySignatureHash: text('razorpay_signature_hash'),
    failureCode: text('failure_code'),
    failureReason: text('failure_reason'),
    refundedAmountInr: numeric('refunded_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    authorizedAt: timestamp('authorized_at', { withTimezone: true }),
    capturedAt: timestamp('captured_at', { withTimezone: true }),
    webhookEventId: text('webhook_event_id'),
    signatureVerified: boolean('signature_verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('payments_booking_idx').on(t.bookingId),
    index('payments_order_idx').on(t.providerOrderId),
    uniqueIndex('payments_provider_payment_unique_idx').on(t.providerPaymentId),
  ]
);

// 17. Refunds
export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    providerRefundId: text('provider_refund_id'),
    amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    reason: text('reason').notNull().default(''),
    refundReference: text('refund_reference').unique(),
    refundType: text('refund_type').notNull().default('FULL'), // 'FULL' | 'PARTIAL'
    cancellationFeeInr: numeric('cancellation_fee_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    providerCancellationRef: text('provider_cancellation_ref'),
    initiatedByUserId: uuid('initiated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    failureReason: text('failure_reason'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'PROCESSED' | 'FAILED'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('refunds_payment_idx').on(t.paymentId),
    index('refunds_booking_idx').on(t.bookingId),
  ]
);

// 18. Group Expenses
export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    paidByMemberId: uuid('paid_by_member_id')
      .notNull()
      .references(() => tripMembers.id, { onDelete: 'cascade' }),
    expenseDate: text('expense_date').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('expenses_trip_idx').on(t.tripId)]
);

// 19. Expense Splits
export const expenseSplits = pgTable(
  'expense_splits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => tripMembers.id, { onDelete: 'cascade' }),
    shareAmountInr: numeric('share_amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    settled: boolean('settled').notNull().default(false),
  },
  (t) => [
    index('expense_splits_expense_idx').on(t.expenseId),
    uniqueIndex('expense_splits_exp_member_idx').on(t.expenseId, t.memberId),
  ]
);

// 20. Travel Documents Metadata
export const travelDocuments = pgTable(
  'travel_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    tripName: text('trip_name').notNull(),
    issueDate: text('issue_date').notNull(),
    fileSize: text('file_size').notNull().default(''),
    reference: text('reference').notNull(),
    storageKey: text('storage_key').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('travel_docs_user_idx').on(t.userId)]
);

// 21. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('info'), // 'info' | 'price-drop' | 'booking' | 'group' | 'system'
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('notifications_user_idx').on(t.userId)]
);

// 22. AI Agent Sessions
export const agentSessions = pgTable(
  'agent_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('Trip planning session'),
    model: text('model').notNull().default('gemini-helium'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('agent_sessions_user_idx').on(t.userId)]
);

// 23. AI Agent Tool Calls
export const agentToolCalls = pgTable(
  'agent_tool_calls',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => agentSessions.id, { onDelete: 'cascade' }),
    toolName: text('tool_name').notNull(),
    inputJson: jsonb('input_json').$type<Record<string, unknown>>().notNull().default({}),
    outputJson: jsonb('output_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('ok'), // 'ok' | 'error' | 'not_configured'
    durationMs: integer('duration_ms').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('agent_tool_calls_session_idx').on(t.sessionId)]
);

// 24. Provider Logs (no secrets or full PII)
export const providerLogs = pgTable(
  'provider_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerName: text('provider_name').notNull(),
    category: text('category').notNull(),
    action: text('action').notNull(),
    status: text('status').notNull(), // 'OK' | 'NOT_CONFIGURED' | 'PROVIDER_UNAVAILABLE' | 'ERROR'
    latencyMs: integer('latency_ms').notNull().default(0),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('provider_logs_name_idx').on(t.providerName)]
);

// 25. Support Tickets
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketCode: text('ticket_code').notNull().unique(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    subject: text('subject').notNull(),
    message: text('message').notNull().default(''),
    category: text('category').notNull().default('Booking Change'),
    priority: text('priority').notNull().default('Medium'),
    status: text('status').notNull().default('Open'), // 'Open' | 'In Review' | 'Resolved'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('support_tickets_status_idx').on(t.status)]
);

// 26. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    module: text('module').notNull(),
    entityType: text('entity_type').notNull().default(''),
    entityId: text('entity_id').notNull().default(''),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_logs_module_idx').on(t.module)]
);

// 27. AI Chat Messages (linked to agent_sessions; stores text turns only)
export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => agentSessions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // 'user' | 'assistant' | 'system'
    content: text('content').notNull(),
    language: text('language').notNull().default('auto'),
    modality: text('modality').notNull().default('text'), // 'text' | 'voice'
    toolsUsed: jsonb('tools_used').$type<Array<{ name: string; status: string }>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('ai_messages_session_idx').on(t.sessionId),
    index('ai_messages_user_idx').on(t.userId),
  ]
);

// 28. Voice AI Sessions (metadata & optional text transcripts; NO raw audio recordings stored)
export const voiceSessions = pgTable(
  'voice_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    agentSessionId: uuid('agent_session_id').references(() => agentSessions.id, { onDelete: 'set null' }),
    language: text('language').notNull().default('auto'),
    detectedLanguage: text('detected_language'),
    model: text('model').notNull().default('gemini-4-live'),
    status: text('status').notNull().default('created'), // 'created' | 'active' | 'ended' | 'error'
    durationSeconds: integer('duration_seconds').notNull().default(0),
    transcript: jsonb('transcript')
      .$type<Array<{ role: 'user' | 'assistant'; text: string; timestamp: string }>>()
      .notNull()
      .default([]),
    errorCode: text('error_code'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('voice_sessions_user_idx').on(t.userId),
    index('voice_sessions_status_idx').on(t.status),
  ]
);

// ---------- Phase 2 Additions (Strictly Additive, Zero Existing Data Modified) ----------

// 29. User Preferences (normalized key-value preference profile; preserves traveler_profiles)
export const userPreferences = pgTable(
  'user_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: text('category').notNull(), // 'transport' | 'dining' | 'accessibility' | 'language' | 'notifications'
    prefKey: text('pref_key').notNull(),
    prefValue: jsonb('pref_value').$type<unknown>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('user_preferences_user_idx').on(t.userId),
    uniqueIndex('user_preferences_user_cat_key_idx').on(t.userId, t.category, t.prefKey),
  ]
);

// 30. Saved Payment Methods Metadata (NEVER stores card numbers, PAN, or CVV)
export const savedPaymentMethodsMetadata = pgTable(
  'saved_payment_methods_metadata',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('razorpay'),
    providerTokenRef: text('provider_token_ref').notNull(),
    methodType: text('method_type').notNull(), // 'upi' | 'card_token' | 'netbanking' | 'wallet'
    brand: text('brand').notNull().default(''),
    last4: text('last4').notNull().default(''),
    label: text('label').notNull().default(''),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('saved_pm_user_idx').on(t.userId),
    uniqueIndex('saved_pm_user_token_idx').on(t.userId, t.provider, t.providerTokenRef),
  ]
);

// 31. Transport Providers Registry
export const transportProviders = pgTable(
  'transport_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(), // 'duffel' | 'amadeus' | 'rail_partner' | 'bus_partner' | 'car_partner'
    name: text('name').notNull(),
    modes: jsonb('modes').$type<string[]>().notNull().default([]),
    environment: text('environment').notNull().default('sandbox'), // 'sandbox' | 'production'
    enabled: boolean('enabled').notNull().default(false),
    status: text('status').notNull().default('NOT_CONFIGURED'),
    supportsDirectBooking: boolean('supports_direct_booking').notNull().default(false),
    supportsCancellation: boolean('supports_cancellation').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('transport_providers_code_idx').on(t.code)]
);

// 32. Transport Segments (multi-leg segments linked to normalized transport_quotes)
export const transportSegments = pgTable(
  'transport_segments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => transportQuotes.id, { onDelete: 'cascade' }),
    segmentOrder: integer('segment_order').notNull().default(0),
    carrierCode: text('carrier_code').notNull().default(''),
    carrierName: text('carrier_name').notNull().default(''),
    serviceNumber: text('service_number').notNull().default(''),
    originCode: text('origin_code').notNull(),
    destinationCode: text('destination_code').notNull(),
    departAt: timestamp('depart_at', { withTimezone: true }),
    arriveAt: timestamp('arrive_at', { withTimezone: true }),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    cabinClass: text('cabin_class').notNull().default(''),
    providerSegmentRef: text('provider_segment_ref').notNull().default(''),
  },
  (t) => [index('transport_segments_quote_idx').on(t.quoteId)]
);

// 33. Accommodation Providers Registry
export const accommodationProviders = pgTable(
  'accommodation_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(), // 'booking_com' | 'expedia_rapid'
    name: text('name').notNull(),
    environment: text('environment').notNull().default('sandbox'),
    enabled: boolean('enabled').notNull().default(false),
    status: text('status').notNull().default('NOT_CONFIGURED'),
    bookingModel: text('booking_model').notNull().default('redirect'), // 'direct' | 'redirect'
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('accommodation_providers_code_idx').on(t.code)]
);

// 34. Activity Providers Registry
export const activityProviders = pgTable(
  'activity_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(), // 'viator'
    name: text('name').notNull(),
    environment: text('environment').notNull().default('sandbox'),
    enabled: boolean('enabled').notNull().default(false),
    status: text('status').notNull().default('NOT_CONFIGURED'),
    supportsDirectBooking: boolean('supports_direct_booking').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('activity_providers_code_idx').on(t.code)]
);

// 35. Booking Status History (immutable state transition audit trail)
export const bookingStatusHistory = pgTable(
  'booking_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    source: text('source').notNull().default('system'), // 'user' | 'provider' | 'webhook' | 'admin' | 'system'
    reason: text('reason').notNull().default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('booking_history_booking_idx').on(t.bookingId),
    index('booking_history_created_idx').on(t.createdAt),
  ]
);

// 36. Payment Events (webhook replay protection & reconciliation ledger)
export const paymentEvents = pgTable(
  'payment_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: text('provider').notNull(), // 'razorpay'
    eventId: text('event_id').notNull(),
    eventType: text('event_type').notNull(),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    providerOrderId: text('provider_order_id'),
    payloadHash: text('payload_hash').notNull(),
    signatureVerified: boolean('signature_verified').notNull().default(false),
    processingStatus: text('processing_status').notNull().default('PROCESSED'), // 'PROCESSED' | 'IGNORED_DUPLICATE' | 'FAILED'
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('payment_events_provider_event_idx').on(t.provider, t.eventId),
    index('payment_events_order_idx').on(t.providerOrderId),
  ]
);

// 37. Group Invitations (stores SHA-256 token hash only, never raw invite token)
export const groupInvitations = pgTable(
  'group_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull().default('Member'),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'revoked' | 'expired'
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('group_invitations_trip_idx').on(t.tripId),
    index('group_invitations_email_idx').on(t.email),
  ]
);

// 38. Voice Transcripts Metadata (no raw audio recordings stored)
export const voiceTranscriptsMetadata = pgTable(
  'voice_transcripts_metadata',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    voiceSessionId: uuid('voice_session_id')
      .notNull()
      .references(() => voiceSessions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    turnCount: integer('turn_count').notNull().default(0),
    detectedLanguages: jsonb('detected_languages').$type<string[]>().notNull().default([]),
    toolsInvoked: jsonb('tools_invoked').$type<string[]>().notNull().default([]),
    retentionPolicy: text('retention_policy').notNull().default('text_only_no_audio'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('voice_tx_meta_session_idx').on(t.voiceSessionId),
    index('voice_tx_meta_user_idx').on(t.userId),
  ]
);

// 39. Provider Credentials Metadata (env var NAMES & status ONLY — NEVER secret values)
export const providerCredentialsMetadata = pgTable(
  'provider_credentials_metadata',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerCode: text('provider_code').notNull().unique(),
    category: text('category').notNull(),
    envVarNames: jsonb('env_var_names').$type<string[]>().notNull().default([]),
    environment: text('environment').notNull().default('sandbox'),
    isConfigured: boolean('is_configured').notNull().default(false),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('provider_creds_meta_code_idx').on(t.providerCode)]
);

// 40. Provider Health Logs
export const providerHealthLogs = pgTable(
  'provider_health_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerCode: text('provider_code').notNull(),
    environment: text('environment').notNull().default('sandbox'),
    status: text('status').notNull(), // 'OK' | 'NOT_CONFIGURED' | 'DEGRADED' | 'UNAVAILABLE'
    latencyMs: integer('latency_ms').notNull().default(0),
    errorCode: text('error_code'),
    message: text('message').notNull().default(''),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('provider_health_code_idx').on(t.providerCode),
    index('provider_health_checked_idx').on(t.checkedAt),
  ]
);

// 41. API Request Logs (sanitized telemetry — NO auth headers, bodies, cookies, or PII)
export const apiRequestLogs = pgTable(
  'api_request_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    correlationId: text('correlation_id').notNull(),
    method: text('method').notNull(),
    routePath: text('route_path').notNull(),
    statusCode: integer('status_code').notNull(),
    latencyMs: integer('latency_ms').notNull().default(0),
    authenticated: boolean('authenticated').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('api_req_logs_created_idx').on(t.createdAt),
    index('api_req_logs_route_idx').on(t.routePath),
  ]
);

// ---------- Phase 4 Additions: India-Wide Destination & Universal Transport Intelligence ----------
// Strictly additive; all 41 existing tables and records remain untouched.

// 42. States (28 Indian states)
export const states = pgTable(
  'states',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    capital: text('capital').notNull(),
    zone: text('zone').notNull(),
    officialTourismUrl: text('official_tourism_url').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('states_code_idx').on(t.code)]
);

// 43. Union Territories (8 Indian UTs)
export const unionTerritories = pgTable(
  'union_territories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    capital: text('capital').notNull(),
    zone: text('zone').notNull(),
    officialTourismUrl: text('official_tourism_url').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('union_territories_code_idx').on(t.code)]
);

// 44. Districts
export const districts = pgTable(
  'districts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    regionCode: text('region_code').notNull(), // state or UT code
    regionType: text('region_type').notNull().default('state'), // 'state' | 'union_territory'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('districts_slug_idx').on(t.slug),
    index('districts_region_idx').on(t.regionCode),
  ]
);

// 45. Destination Aliases (alternate spellings & regional language names)
export const destinationAliases = pgTable(
  'destination_aliases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    destinationSlug: text('destination_slug').notNull(),
    alias: text('alias').notNull(),
    normalizedAlias: text('normalized_alias').notNull(),
    language: text('language').notNull().default('en'),
  },
  (t) => [
    index('dest_aliases_slug_idx').on(t.destinationSlug),
    uniqueIndex('dest_aliases_slug_norm_idx').on(t.destinationSlug, t.normalizedAlias),
  ]
);

// 46. Localities (dynamic Google Places locations, towns, villages & smaller stops)
export const localities = pgTable(
  'localities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    googlePlaceId: text('google_place_id'),
    stateCode: text('state_code').notNull().default(''),
    stateName: text('state_name').notNull().default(''),
    district: text('district').notNull().default(''),
    countryCode: text('country_code').notNull().default('IN'),
    formattedAddress: text('formatted_address').notNull().default(''),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    source: text('source').notNull().default('google_places'), // 'curated_catalog' | 'google_places'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('localities_slug_idx').on(t.slug),
    index('localities_place_id_idx').on(t.googlePlaceId),
    index('localities_state_idx').on(t.stateCode),
  ]
);

// 47. Railway Stations
export const railwayStations = pgTable(
  'railway_stations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    stateCode: text('state_code').notNull(),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    isMajor: boolean('is_major').notNull().default(false),
    source: text('source').notNull().default('verified_reference_catalog'),
  },
  (t) => [
    uniqueIndex('railway_stations_code_idx').on(t.code),
    index('railway_stations_state_idx').on(t.stateCode),
  ]
);

// 48. Airports
export const airports = pgTable(
  'airports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    iataCode: text('iata_code').notNull().unique(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    stateCode: text('state_code').notNull(),
    countryCode: text('country_code').notNull().default('IN'),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    isMajor: boolean('is_major').notNull().default(false),
    source: text('source').notNull().default('verified_reference_catalog'),
  },
  (t) => [
    uniqueIndex('airports_iata_idx').on(t.iataCode),
    index('airports_state_idx').on(t.stateCode),
  ]
);

// 49. Bus Terminals
export const busTerminals = pgTable(
  'bus_terminals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    stateCode: text('state_code').notNull(),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    isMajor: boolean('is_major').notNull().default(false),
    source: text('source').notNull().default('verified_reference_catalog'),
  },
  (t) => [
    uniqueIndex('bus_terminals_code_idx').on(t.code),
    index('bus_terminals_state_idx').on(t.stateCode),
  ]
);

// 50. Unified Transport Hubs
export const transportHubs = pgTable(
  'transport_hubs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hubKey: text('hub_key').notNull().unique(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    stateCode: text('state_code').notNull(),
    hubType: text('hub_type').notNull(), // 'airport' | 'railway_station' | 'bus_terminal' | 'ferry_terminal'
    modes: jsonb('modes').$type<string[]>().notNull().default([]),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    isMajor: boolean('is_major').notNull().default(false),
    source: text('source').notNull().default('verified_reference_catalog'),
  },
  (t) => [
    uniqueIndex('transport_hubs_key_idx').on(t.hubKey),
    index('transport_hubs_type_idx').on(t.hubType),
    index('transport_hubs_state_idx').on(t.stateCode),
  ]
);

// 51. Transport Routes (multi-modal corridor snapshots & verified segments)
export const transportRoutes = pgTable(
  'transport_routes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    routeKey: text('route_key').notNull(),
    originLabel: text('origin_label').notNull(),
    destinationLabel: text('destination_label').notNull(),
    originHubKey: text('origin_hub_key'),
    destinationHubKey: text('destination_hub_key'),
    primaryMode: text('primary_mode').notNull(), // 'train' | 'flight' | 'bus' | 'road' | 'ferry' | 'multimodal'
    segmentsJson: jsonb('segments_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    estimatedDistanceKm: numeric('estimated_distance_km', { precision: 10, scale: 2 }),
    status: text('status').notNull().default('PROVIDER_NOT_CONFIGURED'),
    providerSource: text('provider_source').notNull().default('geographic_hub_engine'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('transport_routes_key_idx').on(t.routeKey)]
);

// 52. Provider References (maps internal hub/destination slugs to external provider IDs)
export const providerReferences = pgTable(
  'provider_references',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(), // 'destination' | 'airport' | 'railway_station' | 'bus_terminal'
    entityKey: text('entity_key').notNull(),
    providerCode: text('provider_code').notNull(),
    externalId: text('external_id').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('provider_refs_unique_idx').on(t.entityType, t.entityKey, t.providerCode)]
);

// 53. Nearby Hub Relationships (precomputed geographic distances from destinations to closest hubs)
export const nearbyHubRelationships = pgTable(
  'nearby_hub_relationships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    destinationSlug: text('destination_slug').notNull(),
    hubKey: text('hub_key').notNull(),
    hubType: text('hub_type').notNull(),
    straightLineKm: numeric('straight_line_km', { precision: 8, scale: 2 }).notNull(),
    rankOrder: integer('rank_order').notNull().default(1),
    source: text('source').notNull().default('haversine_verified_coords'),
  },
  (t) => [
    uniqueIndex('nearby_hub_rel_dest_hub_idx').on(t.destinationSlug, t.hubKey),
    index('nearby_hub_rel_dest_idx').on(t.destinationSlug),
  ]
);

// ---------- Phase 5 Additions: Official Tourism Sources, ICPB Directory, IRCTC TIES & Ferry Inventory ----------
// Strictly additive; all 53 existing tables and records remain untouched.

// 54. Tourism Boards (ICPB State & UT Tourism Directory — 28 States + 8 UTs)
export const tourismBoards = pgTable(
  'tourism_boards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    regionCode: text('region_code').notNull().unique(),
    regionName: text('region_name').notNull(),
    regionType: text('region_type').notNull().default('state'), // 'state' | 'union_territory'
    boardName: text('board_name').notNull(),
    officialWebsiteUrl: text('official_website_url').notNull(),
    directorySourceUrl: text('directory_source_url').notNull(),
    retrievalStatus: text('retrieval_status').notNull().default('VERIFIED_REFERENCE_DATA'),
    verificationNote: text('verification_note').notNull().default(''),
    dataVersion: integer('data_version').notNull().default(1),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('tourism_boards_region_code_idx').on(t.regionCode),
    index('tourism_boards_type_idx').on(t.regionType),
  ]
);

// 55. Official Tourism Sources (Incredible India, ICPB, State Tourism Portals, IRCTC TIES Policy)
export const officialTourismSources = pgTable(
  'official_tourism_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceKey: text('source_key').notNull().unique(),
    name: text('name').notNull(),
    sourceType: text('source_type').notNull(), // 'national_portal' | 'state_directory' | 'state_board' | 'regulatory_policy'
    sourceUrl: text('source_url').notNull(),
    accessMethod: text('access_method').notNull().default('official_reference_catalog'),
    publicApiAvailable: boolean('public_api_available').notNull().default(false),
    bookingSupported: boolean('booking_supported').notNull().default(false),
    retrievalStatus: text('retrieval_status').notNull().default('VERIFIED_REFERENCE_DATA'),
    policyNote: text('policy_note').notNull().default(''),
    dataVersion: integer('data_version').notNull().default(1),
    retrievedAt: timestamp('retrieved_at', { withTimezone: true }).defaultNow().notNull(),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('official_tourism_sources_key_idx').on(t.sourceKey)]
);

// 56. Tourism Attractions (Incredible India-referenced landmarks, national parks, heritage & religious sites)
export const tourismAttractions = pgTable(
  'tourism_attractions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    destinationSlug: text('destination_slug').notNull().default(''),
    stateCode: text('state_code').notNull(),
    stateName: text('state_name').notNull(),
    district: text('district').notNull().default(''),
    attractionType: text('attraction_type').notNull(), // 'national_park' | 'heritage' | 'religious' | 'nature' | 'adventure' | 'cultural'
    description: text('description').notNull(),
    lat: numeric('lat', { precision: 10, scale: 7 }),
    lng: numeric('lng', { precision: 10, scale: 7 }),
    sourceKey: text('source_key').notNull().default('incredible_india'),
    sourceUrl: text('source_url').notNull(),
    verificationStatus: text('verification_status').notNull().default('VERIFIED_REFERENCE_DATA'),
    dataVersion: integer('data_version').notNull().default(1),
    retrievedAt: timestamp('retrieved_at', { withTimezone: true }).defaultNow().notNull(),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('tourism_attractions_slug_idx').on(t.slug),
    index('tourism_attractions_state_idx').on(t.stateCode),
    index('tourism_attractions_type_idx').on(t.attractionType),
  ]
);

// 57. Ferry Terminals (dedicated coastal & island ports)
export const ferryTerminals = pgTable(
  'ferry_terminals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    stateCode: text('state_code').notNull(),
    regionName: text('region_name').notNull(),
    lat: numeric('lat', { precision: 10, scale: 7 }).notNull(),
    lng: numeric('lng', { precision: 10, scale: 7 }).notNull(),
    isInternational: boolean('is_international').notNull().default(false),
    sourceUrl: text('source_url').notNull().default(''),
    verificationStatus: text('verification_status').notNull().default('VERIFIED_REFERENCE_DATA'),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('ferry_terminals_code_idx').on(t.code),
    index('ferry_terminals_state_idx').on(t.stateCode),
  ]
);

// 58. Ferry Routes (verified reference corridors — strictly separated from live booking inventory)
export const ferryRoutes = pgTable(
  'ferry_routes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    routeSlug: text('route_slug').notNull().unique(),
    departureTerminalCode: text('departure_terminal_code').notNull(),
    arrivalTerminalCode: text('arrival_terminal_code').notNull(),
    departurePortName: text('departure_port_name').notNull(),
    arrivalPortName: text('arrival_port_name').notNull(),
    regionName: text('region_name').notNull(),
    stateCode: text('state_code').notNull(),
    knownOperators: jsonb('known_operators').$type<string[]>().notNull().default([]),
    passengerCategories: jsonb('passenger_categories').$type<string[]>().notNull().default([]),
    approxCrossingMinutes: integer('approx_crossing_minutes'),
    seasonalNotes: text('seasonal_notes').notNull().default(''),
    bookingConditions: text('booking_conditions').notNull().default(''),
    liveBookingStatus: text('live_booking_status').notNull().default('PROVIDER_NOT_CONFIGURED'),
    officialInfoUrl: text('official_info_url').notNull().default(''),
    sourceStatus: text('source_status').notNull().default('VERIFIED_REFERENCE_DATA'),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('ferry_routes_slug_idx').on(t.routeSlug),
    index('ferry_routes_state_idx').on(t.stateCode),
  ]
);

// 59. Transport Operators (reference & partner authorization status ledger)
export const transportOperators = pgTable(
  'transport_operators',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorCode: text('operator_code').notNull().unique(),
    name: text('name').notNull(),
    mode: text('mode').notNull(), // 'flight' | 'train_enquiry' | 'train_booking' | 'bus' | 'ferry' | 'taxi' | 'car_rental'
    authorizationStatus: text('authorization_status').notNull().default('PROVIDER_NOT_CONFIGURED'),
    supportsLiveInventory: boolean('supports_live_inventory').notNull().default(false),
    supportsBooking: boolean('supports_booking').notNull().default(false),
    officialUrl: text('official_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('transport_operators_code_idx').on(t.operatorCode),
    index('transport_operators_mode_idx').on(t.mode),
  ]
);

// 60. IRCTC TIES Policy Settings (Edition 2025, Version 2.1, effective 20 September 2025)
export const railPolicySettings = pgTable(
  'rail_policy_settings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    policyKey: text('policy_key').notNull().unique(),
    policyTitle: text('policy_title').notNull(),
    policyEdition: text('policy_edition').notNull(),
    policyVersion: text('policy_version').notNull(),
    effectiveDate: text('effective_date').notNull(),
    policyUrl: text('policy_url').notNull(),
    enquiryEnabled: boolean('enquiry_enabled').notNull().default(false),
    enquiryApproved: boolean('enquiry_approved').notNull().default(false),
    bookingEnabled: boolean('booking_enabled').notNull().default(false),
    bookingApproved: boolean('booking_approved').notNull().default(false),
    externalAuthorizedBookingUrl: text('external_authorized_booking_url').notNull().default('https://www.irctc.co.in/'),
    allowedEnquiryFeatures: jsonb('allowed_enquiry_features').$type<string[]>().notNull().default([]),
    complianceNote: text('compliance_note').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('rail_policy_settings_key_idx').on(t.policyKey)]
);

// 61. Data Ingestion Runs (safe audit trail for tourism data imports/deduplication)
export const dataIngestionRuns = pgTable(
  'data_ingestion_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceKey: text('source_key').notNull(),
    sourceUrl: text('source_url').notNull(),
    ingestionMethod: text('ingestion_method').notNull(),
    recordsChecked: integer('records_checked').notNull().default(0),
    recordsInserted: integer('records_inserted').notNull().default(0),
    recordsUpdated: integer('records_updated').notNull().default(0),
    duplicatesSkipped: integer('duplicates_skipped').notNull().default(0),
    status: text('status').notNull().default('OK'), // 'OK' | 'SKIPPED_NO_PUBLIC_API' | 'PARTIAL' | 'FAILED'
    notes: text('notes').notNull().default(''),
    executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_ingestion_runs_source_idx').on(t.sourceKey)]
);

// 62. Cancellation Records (immutable audit ledger linked to bookings)
export const cancellationRecords = pgTable(
  'cancellation_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerCancellationRef: text('provider_cancellation_ref'),
    previousStatus: text('previous_status').notNull(),
    newStatus: text('new_status').notNull(),
    reason: text('reason').notNull().default(''),
    supplierConfirmed: boolean('supplier_confirmed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('cancellation_records_booking_idx').on(t.bookingId)]
);

// ============================================================
// PHASE 6: GLOBAL DESTINATION VIDEO EXPLORER & INTERACTIVE MAPS
// ============================================================

// 63. Video Categories (18 canonical travel video categories)
export const videoCategories = pgTable(
  'video_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    label: text('label').notNull(),
    description: text('description').notNull().default(''),
    queryTemplate: text('query_template').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('video_categories_slug_idx').on(t.slug)]
);

// 64. Video Sources (YouTube Data API v3, Vimeo, Wikimedia Commons, Official Tourism Portals)
export const videoSources = pgTable(
  'video_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceCode: text('source_code').notNull().unique(), // 'youtube' | 'vimeo' | 'wikimedia_commons' | 'official_tourism'
    name: text('name').notNull(),
    configurationStatus: text('configuration_status').notNull().default('MISSING_CREDENTIALS'),
    requiresApiKey: boolean('requires_api_key').notNull().default(true),
    embedAllowed: boolean('embed_allowed').notNull().default(true),
    usagePolicyUrl: text('usage_policy_url').notNull().default(''),
    enabled: boolean('enabled').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('video_sources_code_idx').on(t.sourceCode)]
);

// 65. Destination Videos (verified & cached results with duplicate prevention on provider + provider_video_id)
export const destinationVideos = pgTable(
  'destination_videos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    destinationId: text('destination_id').notNull(),
    destinationName: text('destination_name').notNull(),
    placeId: text('place_id'),
    provider: text('provider').notNull(), // 'youtube' | 'vimeo' | 'wikimedia_commons' | 'official_tourism'
    providerVideoId: text('provider_video_id').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    thumbnailUrl: text('thumbnail_url').notNull().default(''),
    originalVideoUrl: text('original_video_url').notNull(),
    embedUrl: text('embed_url'),
    mediaType: text('media_type').notNull().default('iframe'), // 'iframe' | 'html5_video' | 'external_link'
    channelName: text('channel_name').notNull().default(''),
    channelUrl: text('channel_url').notNull().default(''),
    category: text('category').notNull().default('complete-travel-guide'),
    language: text('language').notNull().default('en'),
    duration: text('duration').notNull().default(''),
    publishedAt: text('published_at'),
    license: text('license').notNull().default(''),
    relevanceScore: integer('relevance_score').notNull().default(50),
    verificationStatus: text('verification_status').notNull().default('VERIFIED_EMBEDDABLE'),
    isOfficialVerified: boolean('is_official_verified').notNull().default(false),
    templeSlug: text('temple_slug'),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('destination_videos_provider_vid_idx').on(t.provider, t.providerVideoId),
    index('destination_videos_dest_cat_idx').on(t.destinationId, t.category),
    index('destination_videos_lang_idx').on(t.language),
    index('destination_videos_temple_slug_idx').on(t.templeSlug),
  ]
);

// 66. Video Search Cache (reduces API quota usage & provides graceful quota-exhausted fallback)
export const videoSearchCache = pgTable(
  'video_search_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    destinationId: text('destination_id').notNull(),
    normalizedQuery: text('normalized_query').notNull(),
    category: text('category').notNull(),
    language: text('language').notNull().default('en'),
    provider: text('provider').notNull(),
    resultsJson: jsonb('results_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    providerStatus: text('provider_status').notNull().default('CONNECTED_AND_TESTED'),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('video_search_cache_key_idx').on(t.provider, t.normalizedQuery, t.category, t.language),
    index('video_search_cache_expires_idx').on(t.expiresAt),
  ]
);

// 67. Map Place Cache (server-side Places API / Geocoding cache)
export const mapPlaceCache = pgTable(
  'map_place_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cacheKey: text('cache_key').notNull().unique(),
    queryType: text('query_type').notNull(), // 'autocomplete' | 'text_search' | 'geocode' | 'details'
    placeId: text('place_id'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('map_place_cache_key_idx').on(t.cacheKey),
    index('map_place_cache_expires_idx').on(t.expiresAt),
  ]
);

// 68. Nearby Attractions (cached nearby Places API results linked to destination slug)
export const nearbyAttractions = pgTable(
  'nearby_attractions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    destinationSlug: text('destination_slug').notNull(),
    googlePlaceId: text('google_place_id').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull().default('tourist_attraction'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    rating: doublePrecision('rating'),
    userRatingCount: integer('user_rating_count'),
    address: text('address').notNull().default(''),
    googleMapsUri: text('google_maps_uri').notNull().default(''),
    source: text('source').notNull().default('google_places_new'),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('nearby_attractions_dest_place_idx').on(t.destinationSlug, t.googlePlaceId),
    index('nearby_attractions_dest_idx').on(t.destinationSlug),
  ]
);

// 69. Destination Routes (cached Google Routes API responses)
export const destinationRoutes = pgTable(
  'destination_routes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    routeKey: text('route_key').notNull().unique(),
    originLabel: text('origin_label').notNull(),
    destinationLabel: text('destination_label').notNull(),
    travelMode: text('travel_mode').notNull(), // 'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT'
    distanceMeters: integer('distance_meters'),
    durationSeconds: integer('duration_seconds'),
    encodedPolyline: text('encoded_polyline'),
    warningsJson: jsonb('warnings_json').$type<string[]>().notNull().default([]),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    provider: text('provider').notNull().default('google_routes_api'),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('destination_routes_key_idx').on(t.routeKey),
    index('destination_routes_expires_idx').on(t.expiresAt),
  ]
);

// 70. API Provider Status (explicit 6-state runtime ledger & configurable cache TTL)
export const apiProviderStatus = pgTable(
  'api_provider_status',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerCode: text('provider_code').notNull().unique(),
    providerName: text('provider_name').notNull(),
    category: text('category').notNull(), // 'video' | 'maps' | 'ai'
    status: text('status').notNull().default('MISSING_CREDENTIALS'),
    lastErrorCode: text('last_error_code'),
    lastErrorMessage: text('last_error_message'),
    cacheTtlHours: integer('cache_ttl_hours').notNull().default(24),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('api_provider_status_code_idx').on(t.providerCode)]
);

// 71. API Usage Logs (secret-free observability ledger for video & map providers)
export const apiUsageLogs = pgTable(
  'api_usage_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerCode: text('provider_code').notNull(),
    action: text('action').notNull(),
    cacheHit: boolean('cache_hit').notNull().default(false),
    statusCode: integer('status_code').notNull().default(200),
    latencyMs: integer('latency_ms').notNull().default(0),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    destinationQuery: text('destination_query').notNull().default(''),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('api_usage_logs_provider_idx').on(t.providerCode),
    index('api_usage_logs_created_idx').on(t.createdAt),
  ]
);

// ---------------------------------------------------------------------------
// Phase 7: India-Wide Temple & Sacred Heritage Explorer + Global Countries
// ---------------------------------------------------------------------------

// 72. Temples (verified Hindu temples across India's 28 states & 8 UTs)
export const temples = pgTable(
  'temples',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    heritageType: text('heritage_type').notNull().default('hindu_temple'), // 'hindu_temple'
    stateCode: text('state_code').notNull(),
    stateName: text('state_name').notNull(),
    isUnionTerritory: boolean('is_union_territory').notNull().default(false),
    district: text('district').notNull(),
    city: text('city').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    googlePlaceId: text('google_place_id'),
    deity: text('deity').notNull(),
    tradition: text('tradition').notNull().default(''),
    shortIntro: text('short_intro').notNull(),
    history: text('history').notNull().default(''),
    architecture: text('architecture').notNull().default(''),
    festivalsJson: jsonb('festivals_json').$type<string[]>().notNull().default([]),
    pilgrimageCircuitsJson: jsonb('pilgrimage_circuits_json').$type<string[]>().notNull().default([]),
    bestSeason: text('best_season').notNull().default(''),
    officialWebsiteUrl: text('official_website_url'),
    tourismSourceUrl: text('tourism_source_url').notNull(),
    tourismSourceName: text('tourism_source_name').notNull(),
    nearbyAttractionsJson: jsonb('nearby_attractions_json').$type<string[]>().notNull().default([]),
    nearestAirport: text('nearest_airport').notNull().default(''),
    nearestRailway: text('nearest_railway').notNull().default(''),
    isFamous: boolean('is_famous').notNull().default(true),
    isHiddenGem: boolean('is_hidden_gem').notNull().default(false),
    verificationStatus: text('verification_status').notNull().default('CURATED_VERIFIED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('temples_slug_idx').on(t.slug),
    index('temples_state_idx').on(t.stateCode),
    index('temples_deity_idx').on(t.deity),
    index('temples_famous_idx').on(t.isFamous),
  ]
);

// 73. Temple Aliases (alternate spellings & local names for search)
export const templeAliases = pgTable(
  'temple_aliases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    templeSlug: text('temple_slug').notNull(),
    alias: text('alias').notNull(),
    normalizedAlias: text('normalized_alias').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('temple_aliases_slug_norm_idx').on(t.templeSlug, t.normalizedAlias),
    index('temple_aliases_norm_idx').on(t.normalizedAlias),
  ]
);

// 74. Sacred Places (accurately labeled non-Hindu sacred & heritage sites across India)
export const sacredPlaces = pgTable(
  'sacred_places',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    heritageType: text('heritage_type').notNull(), // 'buddhist_monastery' | 'jain_temple' | 'sikh_gurdwara' | 'church_basilica' | 'mosque_dargah' | 'sacred_heritage' | 'shrine'
    stateCode: text('state_code').notNull(),
    stateName: text('state_name').notNull(),
    isUnionTerritory: boolean('is_union_territory').notNull().default(false),
    district: text('district').notNull(),
    city: text('city').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    tradition: text('tradition').notNull(),
    shortIntro: text('short_intro').notNull(),
    history: text('history').notNull().default(''),
    architecture: text('architecture').notNull().default(''),
    festivalsJson: jsonb('festivals_json').$type<string[]>().notNull().default([]),
    bestSeason: text('best_season').notNull().default(''),
    officialWebsiteUrl: text('official_website_url'),
    tourismSourceUrl: text('tourism_source_url').notNull(),
    tourismSourceName: text('tourism_source_name').notNull(),
    nearbyAttractionsJson: jsonb('nearby_attractions_json').$type<string[]>().notNull().default([]),
    isFamous: boolean('is_famous').notNull().default(true),
    isHiddenGem: boolean('is_hidden_gem').notNull().default(false),
    verificationStatus: text('verification_status').notNull().default('CURATED_VERIFIED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('sacred_places_slug_idx').on(t.slug),
    index('sacred_places_state_idx').on(t.stateCode),
    index('sacred_places_type_idx').on(t.heritageType),
  ]
);

// 75. Continents (global browsing hierarchy)
export const continents = pgTable(
  'continents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    description: text('description').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('continents_code_idx').on(t.code)]
);

// 76. Countries (complete ISO 3166-1 dataset — 249 countries & territories)
export const countries = pgTable(
  'countries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    isoCode: text('iso_code').notNull().unique(),
    name: text('name').notNull(),
    continent: text('continent').notNull(),
    region: text('region').notNull(),
    capital: text('capital').notNull().default(''),
    languagesJson: jsonb('languages_json').$type<string[]>().notNull().default([]),
    currencyCode: text('currency_code').notNull().default(''),
    timezone: text('timezone').notNull().default(''),
    flagEmoji: text('flag_emoji').notNull().default(''),
    isPopular: boolean('is_popular').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('countries_iso_code_idx').on(t.isoCode),
    index('countries_continent_idx').on(t.continent),
    index('countries_name_idx').on(t.name),
  ]
);

// 77. Country Attractions (verified flagship landmarks & UNESCO sites worldwide)
export const countryAttractions = pgTable(
  'country_attractions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    countryIsoCode: text('country_iso_code').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    category: text('category').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    shortDescription: text('short_description').notNull(),
    bestSeason: text('best_season').notNull().default(''),
    sourceName: text('source_name').notNull(),
    sourceUrl: text('source_url').notNull(),
    isUnesco: boolean('is_unesco').notNull().default(false),
    verificationStatus: text('verification_status').notNull().default('CURATED_VERIFIED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('country_attractions_slug_idx').on(t.slug),
    index('country_attractions_iso_idx').on(t.countryIsoCode),
  ]
);

// 78. Destination Categories (taxonomy for temples, sacred heritage, global landmarks)
export const destinationCategories = pgTable(
  'destination_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    scope: text('scope').notNull().default('global'), // 'india_temple' | 'sacred_heritage' | 'global'
    description: text('description').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [uniqueIndex('destination_categories_slug_idx').on(t.slug)]
);

// 79. Content Sources (registry of authoritative heritage & tourism sources)
export const contentSources = pgTable(
  'content_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceCode: text('source_code').notNull().unique(),
    name: text('name').notNull(),
    baseUrl: text('base_url').notNull(),
    sourceType: text('source_type').notNull(), // 'government_tourism' | 'heritage_authority' | 'unesco' | 'official_temple' | 'iso_registry'
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('content_sources_code_idx').on(t.sourceCode)]
);

// 80. Video Verification Logs (audit trail for oEmbed & API verification checks)
export const videoVerificationLogs = pgTable(
  'video_verification_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: text('provider').notNull(),
    providerVideoId: text('provider_video_id').notNull(),
    targetSlug: text('target_slug').notNull(),
    status: text('status').notNull(), // 'VERIFIED' | 'UNAVAILABLE' | 'MISSING_API_KEY' | 'ERROR'
    httpStatus: integer('http_status'),
    notes: text('notes').notNull().default(''),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('video_verification_logs_target_idx').on(t.targetSlug),
    index('video_verification_logs_provider_idx').on(t.provider, t.providerVideoId),
  ]
);

// 81. Content Verification Logs (audit trail for temple, country & attraction seeding)
export const contentVerificationLogs = pgTable(
  'content_verification_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(), // 'temple' | 'sacred_place' | 'country' | 'attraction'
    entitySlug: text('entity_slug').notNull(),
    sourceCode: text('source_code').notNull(),
    status: text('status').notNull(),
    notes: text('notes').notNull().default(''),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('content_verification_logs_entity_idx').on(t.entityType, t.entitySlug),
  ]
);

// ---------------------------------------------------------------------------
// Phase 8: Production Security, RBAC, Session Metadata, Privacy & Monitoring
// (Strictly additive — preserves all 81 existing tables and records)
// ---------------------------------------------------------------------------

// 82. User Sessions (metadata & revocation tracking only — NEVER stores raw tokens or passwords)
export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionIdentifier: text('session_identifier').notNull().unique(),
    ipHash: text('ip_hash').notNull().default(''),
    userAgentSummary: text('user_agent_summary').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    index('user_sessions_user_idx').on(t.userId),
    uniqueIndex('user_sessions_identifier_idx').on(t.sessionIdentifier),
    index('user_sessions_expires_idx').on(t.expiresAt),
  ]
);

// 83. Security Events (monitoring & alerting ledger — NEVER stores passwords, tokens, keys, or card data)
export const securityEvents = pgTable(
  'security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventType: text('event_type').notNull(),
    // 'AUTH_FAILURE' | 'AUTHZ_DENIED' | 'RATE_LIMIT_HIT' | 'WEBHOOK_SIGNATURE_FAILED'
    // | 'WEBHOOK_REPLAY_IGNORED' | 'PAYMENT_AMOUNT_MISMATCH' | 'ROLE_CHANGED'
    // | 'UPLOAD_REJECTED' | 'DATA_EXPORT' | 'DELETION_REQUESTED' | 'SUSPENDED_ACCOUNT_BLOCKED'
    severity: text('severity').notNull().default('INFO'), // 'INFO' | 'WARN' | 'CRITICAL'
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    ipHash: text('ip_hash').notNull().default(''),
    routePath: text('route_path').notNull().default(''),
    outcome: text('outcome').notNull().default('blocked'), // 'allowed' | 'blocked' | 'error'
    safeMetadata: jsonb('safe_metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('security_events_type_idx').on(t.eventType),
    index('security_events_severity_idx').on(t.severity),
    index('security_events_created_idx').on(t.createdAt),
  ]
);

// 84. Privacy Requests (data export & account deletion lifecycle)
export const privacyRequests = pgTable(
  'privacy_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestType: text('request_type').notNull(), // 'DATA_EXPORT' | 'ACCOUNT_DELETION'
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'COMPLETED' | 'CANCELLED'
    notes: text('notes').notNull().default(''),
    requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('privacy_requests_user_idx').on(t.userId),
    index('privacy_requests_status_idx').on(t.status),
  ]
);

// ---------------------------------------------------------------------------
// Phase 9: Complete Logical Domain Coverage — Safety, Passport/Journal,
// Invoices, Community Moderation, AI Usage Telemetry & Operations
// (Strictly additive — preserves all existing tables and records)
// ---------------------------------------------------------------------------

// 85. Emergency Contacts (user-owned trusted contacts for SOS / safety)
export const emergencyContacts = pgTable(
  'emergency_contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relationship: text('relationship').notNull().default('Family'),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    countryCode: text('country_code').notNull().default('IN'),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('emergency_contacts_user_idx').on(t.userId)]
);

// 86. Notification Preferences (per-user channel settings)
export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingUpdates: boolean('booking_updates').notNull().default(true),
    paymentUpdates: boolean('payment_updates').notNull().default(true),
    travelReminders: boolean('travel_reminders').notNull().default(true),
    safetyAlerts: boolean('safety_alerts').notNull().default(true),
    documentExpiry: boolean('document_expiry').notNull().default(true),
    groupInvitations: boolean('group_invitations').notNull().default(true),
    priceAlerts: boolean('price_alerts').notNull().default(false),
    emailEnabled: boolean('email_enabled').notNull().default(false),
    pushEnabled: boolean('push_enabled').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('notification_preferences_user_idx').on(t.userId)]
);

// 87. Location Sharing Sessions (explicit-consent temporary sharing with instant revoke)
export const locationSharingSessions = pgTable(
  'location_sharing_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shareLabel: text('share_label').notNull().default('Active Journey Share'),
    sharedWithContactIds: jsonb('shared_with_contact_ids').$type<string[]>().notNull().default([]),
    consentGranted: boolean('consent_granted').notNull().default(false),
    shareTokenHash: text('share_token_hash').notNull().unique(),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'REVOKED' | 'EXPIRED'
    lastLat: doublePrecision('last_lat'),
    lastLng: doublePrecision('last_lng'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('location_sharing_user_idx').on(t.userId),
    index('location_sharing_status_idx').on(t.status),
    index('location_sharing_expires_idx').on(t.expiresAt),
  ]
);

// 88. Travel Journal Entries (Digital Travel Passport & Memories)
export const travelJournalEntries = pgTable(
  'travel_journal_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    destinationName: text('destination_name').notNull(),
    countryCode: text('country_code').notNull().default('IN'),
    visitDate: text('visit_date').notNull().default(''),
    story: text('story').notNull().default(''),
    highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
    rating: integer('rating'),
    visibility: text('visibility').notNull().default('PRIVATE'), // 'PRIVATE' | 'PUBLIC'
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('travel_journal_user_idx').on(t.userId),
    index('travel_journal_visibility_idx').on(t.visibility),
    index('travel_journal_country_idx').on(t.countryCode),
  ]
);

// 89. Invoices (financial receipts linked to bookings and captured payments)
export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    currency: text('currency').notNull().default('INR'),
    subtotalAmount: numeric('subtotal_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    status: text('status').notNull().default('ISSUED'), // 'DRAFT' | 'ISSUED' | 'PAID' | 'REFUNDED' | 'VOID'
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('invoices_user_idx').on(t.userId),
    index('invoices_booking_idx').on(t.bookingId),
    uniqueIndex('invoices_number_idx').on(t.invoiceNumber),
  ]
);

// 90. Travel Posts (community stories & moderation-ready sharing)
export const travelPosts = pgTable(
  'travel_posts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    destinationName: text('destination_name').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    visibility: text('visibility').notNull().default('PRIVATE'), // 'PRIVATE' | 'PUBLIC'
    moderationStatus: text('moderation_status').notNull().default('APPROVED'), // 'PENDING' | 'APPROVED' | 'HIDDEN'
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('travel_posts_author_idx').on(t.authorUserId),
    index('travel_posts_visibility_idx').on(t.visibility),
  ]
);

// 91. Content Reports (abuse/moderation workflow)
export const contentReports = pgTable(
  'content_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(), // 'POST' | 'JOURNAL' | 'REVIEW' | 'USER'
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('OPEN'), // 'OPEN' | 'REVIEWED' | 'DISMISSED' | 'ACTION_TAKEN'
    resolvedBy: uuid('resolved_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [
    index('content_reports_status_idx').on(t.status),
    index('content_reports_target_idx').on(t.targetType, t.targetId),
  ]
);

// 92. AI Usage Logs (provider health, latency, safety flags — NEVER stores secrets or raw prompts)
export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    provider: text('provider').notNull().default('gemini'),
    model: text('model').notNull().default(''),
    feature: text('feature').notNull().default('chat'), // 'chat' | 'vision_landmark' | 'planner'
    status: text('status').notNull().default('ok'), // 'ok' | 'blocked_safety' | 'redacted' | 'error'
    toolsInvokedCount: integer('tools_invoked_count').notNull().default(0),
    redactionCount: integer('redaction_count').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    safeErrorCode: text('safe_error_code').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('ai_usage_logs_feature_idx').on(t.feature),
    index('ai_usage_logs_status_idx').on(t.status),
    index('ai_usage_logs_created_idx').on(t.createdAt),
  ]
);

// 93. Background Jobs (operational monitoring for sync/discovery tasks)
export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobName: text('job_name').notNull(),
    status: text('status').notNull().default('IDLE'), // 'IDLE' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
    triggeredBy: uuid('triggered_by').references(() => users.id, { onDelete: 'set null' }),
    itemsProcessed: integer('items_processed').notNull().default(0),
    safeSummary: text('safe_summary').notNull().default(''),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('background_jobs_name_idx').on(t.jobName),
    index('background_jobs_status_idx').on(t.status),
  ]
);

// 94. Application Settings (non-secret runtime flags managed strictly by ADMIN)
export const applicationSettings = pgTable(
  'application_settings',
  {
    key: text('key').primaryKey(),
    valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull().default({}),
    description: text('description').notNull().default(''),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  }
);

// ---------------------------------------------------------------------------
// Phase 10: Free End-to-End 3D Map Platform & Grounded RAG Knowledge Store
// (Strictly additive — preserves all 94 existing tables and records)
// ---------------------------------------------------------------------------

// 95. User Map Preferences (per-user 3D Explorer view, style, layer & accessibility preferences)
export const userMapPreferences = pgTable(
  'user_map_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    viewMode: text('view_mode').notNull().default('globe'), // 'globe' | 'city'
    dimensionMode: text('dimension_mode').notNull().default('3d'), // '3d' | '2d'
    styleId: text('style_id').notNull().default('liberty'), // 'liberty' | 'dark' | 'positron' | 'bright'
    terrainEnabled: boolean('terrain_enabled').notNull().default(false),
    buildingsEnabled: boolean('buildings_enabled').notNull().default(true),
    roadsEnabled: boolean('roads_enabled').notNull().default(true),
    landmarksEnabled: boolean('landmarks_enabled').notNull().default(true),
    markersEnabled: boolean('markers_enabled').notNull().default(true),
    labelDensity: text('label_density').notNull().default('standard'), // 'standard' | 'reduced'
    followSelected: boolean('follow_selected').notNull().default(true),
    layersJson: jsonb('layers_json')
      .$type<{
        itinerary: boolean;
        savedPlaces: boolean;
        hotels: boolean;
        restaurants: boolean;
        temples: boolean;
        attractions: boolean;
        airports: boolean;
        railways: boolean;
        routes: boolean;
        intermediateStops: boolean;
      }>()
      .notNull()
      .default({
        itinerary: true,
        savedPlaces: true,
        hotels: false,
        restaurants: false,
        temples: true,
        attractions: true,
        airports: false,
        railways: false,
        routes: true,
        intermediateStops: true,
      }),
    accessibilityJson: jsonb('accessibility_json')
      .$type<{
        reducedMotion: boolean;
        highContrast: boolean;
        largerControls: boolean;
        keyboardShortcuts: boolean;
      }>()
      .notNull()
      .default({
        reducedMotion: false,
        highContrast: false,
        largerControls: false,
        keyboardShortcuts: true,
      }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_map_preferences_user_idx').on(t.userId)]
);

// 96. Saved Map Places (user-owned bookmarks with verified WGS84 coordinates)
export const savedMapPlaces = pgTable(
  'saved_map_places',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    placeKey: text('place_key').notNull(),
    name: text('name').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    city: text('city').notNull().default(''),
    region: text('region').notNull().default(''),
    country: text('country').notNull().default(''),
    category: text('category').notNull().default('destination'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    notes: text('notes').notNull().default(''),
    sourceName: text('source_name').notNull().default('TripMate Catalog'),
    sourceUrl: text('source_url').notNull().default(''),
    detailRoute: text('detail_route').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('saved_map_places_user_key_idx').on(t.userId, t.placeKey),
    index('saved_map_places_user_idx').on(t.userId),
  ]
);

// 97. Map Recent Searches (per-user destination search history; NEVER stores device GPS location)
export const mapRecentSearches = pgTable(
  'map_recent_searches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    queryText: text('query_text').notNull(),
    selectedPlaceKey: text('selected_place_key'),
    selectedName: text('selected_name'),
    country: text('country'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('map_recent_searches_user_idx').on(t.userId),
    index('map_recent_searches_created_idx').on(t.createdAt),
  ]
);

// 98. Map Provider Cache (TTL cache for free geocoding, places & routing providers)
export const mapProviderCache = pgTable(
  'map_provider_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cacheKey: text('cache_key').notNull().unique(),
    providerCode: text('provider_code').notNull(), // 'open_meteo_geocode' | 'osrm_public' | 'custom_routing' | 'local_places'
    operation: text('operation').notNull(), // 'search' | 'geocode' | 'route' | 'alternatives' | 'buildings_meta'
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('map_provider_cache_key_idx').on(t.cacheKey),
    index('map_provider_cache_expires_idx').on(t.expiresAt),
  ]
);

// 99. Map Usage Events (privacy-safe operational metrics — NEVER stores secrets or raw GPS coordinates)
export const mapUsageEvents = pgTable(
  'map_usage_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    providerCode: text('provider_code').notNull(),
    action: text('action').notNull(), // 'destination_search' | 'geocode' | 'route' | 'assistant' | 'places'
    cacheHit: boolean('cache_hit').notNull().default(false),
    statusCode: integer('status_code').notNull().default(200),
    latencyMs: integer('latency_ms').notNull().default(0),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('map_usage_events_provider_idx').on(t.providerCode),
    index('map_usage_events_created_idx').on(t.createdAt),
  ]
);

// 100. Map Route Snapshots (cached free-provider road routes with honest provenance)
export const mapRouteSnapshots = pgTable(
  'map_route_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    routeKey: text('route_key').notNull().unique(),
    providerCode: text('provider_code').notNull(), // 'osrm_public' | 'custom_routing' | 'straight_line_fallback'
    travelMode: text('travel_mode').notNull().default('driving'), // 'driving' | 'walking' | 'cycling'
    originLabel: text('origin_label').notNull(),
    destinationLabel: text('destination_label').notNull(),
    distanceMeters: integer('distance_meters'),
    durationSeconds: integer('duration_seconds'),
    geometryJson: jsonb('geometry_json').$type<Record<string, unknown>>().notNull().default({}),
    isRoadRouted: boolean('is_road_routed').notNull().default(true),
    disclaimer: text('disclaimer').notNull().default(''),
    cachedAt: timestamp('cached_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('map_route_snapshots_key_idx').on(t.routeKey),
    index('map_route_snapshots_expires_idx').on(t.expiresAt),
  ]
);

// 101. RAG Knowledge Chunks (verified travel/temple/country/destination knowledge for grounded AI)
export const ragKnowledgeChunks = pgTable(
  'rag_knowledge_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    chunkKey: text('chunk_key').notNull().unique(),
    entityType: text('entity_type').notNull(), // 'city' | 'temple' | 'sacred_place' | 'destination' | 'country' | 'attraction' | 'hub'
    entityKey: text('entity_key').notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    city: text('city').notNull().default(''),
    region: text('region').notNull().default(''),
    country: text('country').notNull().default(''),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    sourceName: text('source_name').notNull(),
    sourceUrl: text('source_url').notNull().default(''),
    contentHash: text('content_hash').notNull(),
    embeddingModel: text('embedding_model'),
    embeddingJson: jsonb('embedding_json').$type<number[] | null>(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('rag_knowledge_chunks_key_idx').on(t.chunkKey),
    index('rag_knowledge_chunks_entity_idx').on(t.entityType, t.entityKey),
    index('rag_knowledge_chunks_city_idx').on(t.city),
  ]
);

// ---------------------------------------------------------------------------
// Phase 11: Model Context Protocol (MCP) Ecosystem Tables
// (Strictly additive — preserves all 101 existing tables; ZERO plaintext secrets)
// ---------------------------------------------------------------------------

// 102. MCP Servers (approved server registry, transport config, connection status & health)
export const mcpServers = pgTable(
  'mcp_servers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverKey: text('server_key').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('general'), // 'weather' | 'places_maps' | 'youtube' | 'knowledge' | 'trips' | 'currency' | 'transport' | 'core' | 'custom'
    transportType: text('transport_type').notNull().default('in_memory'), // 'in_memory' | 'stdio' | 'streamable_http'
    endpointUrl: text('endpoint_url'), // HTTPS only for streamable_http; allowlist + SSRF checked
    stdioCommandKey: text('stdio_command_key'), // Allowlisted key only (never raw shell strings)
    authEnvVar: text('auth_env_var'), // Name of server env secret only (e.g. 'YOUTUBE_API_KEY') — NEVER raw secret!
    allowedHostsJson: jsonb('allowed_hosts_json').$type<string[]>().notNull().default([]),
    enabled: boolean('enabled').notNull().default(true),
    isBuiltIn: boolean('is_built_in').notNull().default(false),
    isApproved: boolean('is_approved').notNull().default(false),
    timeoutMs: integer('timeout_ms').notNull().default(10000),
    maxRetries: integer('max_retries').notNull().default(1),
    lastStatus: text('last_status').notNull().default('disconnected'), // 'connected' | 'disconnected' | 'error' | 'awaiting_credentials' | 'disabled'
    lastConnectedAt: timestamp('last_connected_at', { withTimezone: true }),
    lastFailedAt: timestamp('last_failed_at', { withTimezone: true }),
    lastError: text('last_error'),
    capabilitiesJson: jsonb('capabilities_json').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('mcp_servers_key_idx').on(t.serverKey),
    index('mcp_servers_category_idx').on(t.category),
    index('mcp_servers_enabled_idx').on(t.enabled),
  ]
);

// 103. MCP Tools (discovered tool schemas synced from connected MCP servers)
export const mcpTools = pgTable(
  'mcp_tools',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => mcpServers.id, { onDelete: 'cascade' }),
    toolName: text('tool_name').notNull(),
    description: text('description').notNull().default(''),
    inputSchemaJson: jsonb('input_schema_json').$type<Record<string, unknown>>().notNull().default({}),
    category: text('category').notNull().default('general'),
    requiresConfirmation: boolean('requires_confirmation').notNull().default(false),
    requiresAuth: boolean('requires_auth').notNull().default(false),
    enabled: boolean('enabled').notNull().default(true),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('mcp_tools_server_name_idx').on(t.serverId, t.toolName),
    index('mcp_tools_category_idx').on(t.category),
  ]
);

// 104. MCP Resources (discovered resource & prompt metadata)
export const mcpResources = pgTable(
  'mcp_resources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => mcpServers.id, { onDelete: 'cascade' }),
    uri: text('uri').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    mimeType: text('mime_type').notNull().default('application/json'),
    kind: text('kind').notNull().default('resource'), // 'resource' | 'prompt'
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('mcp_resources_server_uri_idx').on(t.serverId, t.uri),
    index('mcp_resources_kind_idx').on(t.kind),
  ]
);

// 105. MCP Usage Logs (tool call latency, status, cache hits — never stores raw secrets or PII payloads)
export const mcpUsageLogs = pgTable(
  'mcp_usage_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id').references(() => mcpServers.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    serverKey: text('server_key').notNull(),
    toolName: text('tool_name').notNull(),
    actionType: text('action_type').notNull().default('tool_call'), // 'tool_call' | 'resource_read' | 'prompt_get' | 'discover' | 'connect' | 'disconnect'
    status: text('status').notNull().default('ok'), // 'ok' | 'error' | 'timeout' | 'blocked' | 'awaiting_credentials'
    durationMs: integer('duration_ms').notNull().default(0),
    cacheHit: boolean('cache_hit').notNull().default(false),
    errorCode: text('error_code'),
    sanitizedSummary: text('sanitized_summary').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('mcp_usage_logs_server_idx').on(t.serverKey),
    index('mcp_usage_logs_created_idx').on(t.createdAt),
    index('mcp_usage_logs_status_idx').on(t.status),
  ]
);

// 106. MCP Audit Events (admin config changes, allowlist rejections & security events)
export const mcpAuditEvents = pgTable(
  'mcp_audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    serverKey: text('server_key').notNull().default('system'),
    action: text('action').notNull(),
    outcome: text('outcome').notNull().default('success'), // 'success' | 'blocked' | 'failed'
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('mcp_audit_events_server_idx').on(t.serverKey),
    index('mcp_audit_events_created_idx').on(t.createdAt),
  ]
);

// ---------------------------------------------------------------------------
// Phase 2: AI Intelligence Layer Tables (strictly additive — reuses existing
// agent_sessions, ai_messages, ai_usage_logs, user_preferences, rag_*, mcp_*)
// ---------------------------------------------------------------------------

// 108. Itinerary Versions (version history & side-by-side comparison for trips)
export const itineraryVersions = pgTable(
  'itinerary_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull().default(1),
    label: text('label').notNull().default('Saved Version'),
    destination: text('destination').notNull().default(''),
    daysCount: integer('days_count').notNull().default(1),
    estimatedCostInr: numeric('estimated_cost_inr', { precision: 12, scale: 2 }).notNull().default('0'),
    optimizationSummary: text('optimization_summary').notNull().default(''),
    scheduleJson: jsonb('schedule_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    isEstimated: boolean('is_estimated').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('itinerary_versions_user_idx').on(t.userId),
    index('itinerary_versions_trip_idx').on(t.tripId),
    index('itinerary_versions_created_idx').on(t.createdAt),
  ]
);

// 109. Budget Scenarios (saved multi-tier trip budgets & currency comparisons)
export const budgetScenarios = pgTable(
  'budget_scenarios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    destination: text('destination').notNull(),
    days: integer('days').notNull().default(3),
    travelers: integer('travelers').notNull().default(2),
    currency: text('currency').notNull().default('INR'),
    style: text('style').notNull().default('mid-range'), // 'budget' | 'mid-range' | 'luxury'
    totalEstimated: numeric('total_estimated', { precision: 12, scale: 2 }).notNull().default('0'),
    breakdownJson: jsonb('breakdown_json').$type<Record<string, number>>().notNull().default({}),
    sourceLabel: text('source_label').notNull().default('Estimated reference calculation (not live pricing)'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('budget_scenarios_user_idx').on(t.userId),
    index('budget_scenarios_created_idx').on(t.createdAt),
  ]
);

// 110. Price Observations (stores only genuine observed quotes — never fabricated history)
export const priceObservations = pgTable(
  'price_observations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    mode: text('mode').notNull(), // 'flight' | 'hotel' | 'train' | 'bus' | 'activity'
    origin: text('origin').notNull().default(''),
    destination: text('destination').notNull(),
    travelDate: text('travel_date').notNull().default(''),
    provider: text('provider').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    isVerifiedLive: boolean('is_verified_live').notNull().default(false),
    sourceNote: text('source_note').notNull().default(''),
    observedAt: timestamp('observed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('price_observations_route_idx').on(t.mode, t.destination),
    index('price_observations_observed_idx').on(t.observedAt),
  ]
);

// 111. Price Alerts (user-configurable target price watches)
export const priceAlerts = pgTable(
  'price_alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('flight'), // 'flight' | 'hotel' | 'train' | 'bus'
    origin: text('origin').notNull().default(''),
    destination: text('destination').notNull(),
    travelDate: text('travel_date').notNull().default(''),
    targetAmount: numeric('target_amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    isActive: boolean('is_active').notNull().default(true),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    lastNote: text('last_note').notNull().default('Alert armed; activates live checks when authorized provider credentials are configured.'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('price_alerts_user_idx').on(t.userId),
    index('price_alerts_active_idx').on(t.isActive),
  ]
);

// ---------- Phase 3 Maps & Global Exploration Additions (Strictly Additive) ----------

// 112. Offline Map Regions (metadata for user-downloaded offline destination/route/itinerary packs; actual payloads live in client IndexedDB)
export const offlineMapRegions = pgTable(
  'offline_map_regions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    packKey: text('pack_key').notNull(),
    title: text('title').notNull(),
    packType: text('pack_type').notNull().default('destination'), // 'destination' | 'route' | 'itinerary' | 'region'
    regionCode: text('region_code').notNull().default(''),
    centerLat: numeric('center_lat', { precision: 9, scale: 6 }).notNull(),
    centerLng: numeric('center_lng', { precision: 9, scale: 6 }).notNull(),
    zoomLevel: integer('zoom_level').notNull().default(11),
    itemCount: integer('item_count').notNull().default(1),
    sizeBytes: integer('size_bytes').notNull().default(0),
    includesBaseTiles: boolean('includes_base_tiles').notNull().default(false),
    status: text('status').notNull().default('ready'), // 'ready' | 'expired' | 'deleted'
    sourceAttribution: text('source_attribution').notNull().default('TripMate Catalog / OpenStreetMap'),
    downloadedAt: timestamp('downloaded_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('offline_map_regions_user_idx').on(t.userId),
    uniqueIndex('offline_map_regions_user_pack_idx').on(t.userId, t.packKey),
  ]
);

// ---------- Phase 4 Smart Travel Companion Additions (Strictly Additive) ----------

// 113. Translation History (owner-scoped saved text/voice/camera translations)
export const translationHistory = pgTable(
  'translation_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceText: text('source_text').notNull(),
    translatedText: text('translated_text').notNull(),
    sourceLang: text('source_lang').notNull().default('auto'),
    targetLang: text('target_lang').notNull().default('en'),
    modality: text('modality').notNull().default('text'), // 'text' | 'voice' | 'camera'
    pronunciation: text('pronunciation').notNull().default(''),
    provider: text('provider').notNull().default('gemini'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('translation_history_user_idx').on(t.userId)]
);

// 114. Travel Reminders (timezone-aware departure, check-in, expiry, packing & safety check-in reminders)
export const travelReminders = pgTable(
  'travel_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('departure'), // 'departure' | 'checkin' | 'hotel' | 'document_expiry' | 'visa' | 'packing' | 'budget' | 'safety_checkin'
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'snoozed' | 'completed'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('travel_reminders_user_idx').on(t.userId),
    index('travel_reminders_due_idx').on(t.dueAt),
  ]
);

// 115. Travel Checklists (pre-trip packing & document checklists linked optionally to a trip)
export const travelChecklists = pgTable(
  'travel_checklists',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    destination: text('destination').notNull().default(''),
    tripStyle: text('trip_style').notNull().default('general'),
    isInternational: boolean('is_international').notNull().default(false),
    itemsJson: jsonb('items_json')
      .$type<Array<{ id: string; label: string; category: string; checked: boolean }>>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('travel_checklists_user_idx').on(t.userId)]
);

// ===========================================================================
// Phase 5: Complete Social Travel Ecosystem (Tables 116-131, strictly additive)
// ===========================================================================

// 116. Social Profiles (privacy-controlled traveller identity; never exposes email/phone/docs)
export const socialProfiles = pgTable(
  'social_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    bio: text('bio').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    homeCountry: text('home_country').notNull().default(''),
    homeCity: text('home_city').notNull().default(''),
    preferredLanguages: jsonb('preferred_languages').$type<string[]>().notNull().default(['en']),
    travelStyle: text('travel_style').notNull().default('cultural'),
    interests: jsonb('interests').$type<string[]>().notNull().default([]),
    favoriteDestinations: jsonb('favorite_destinations').$type<string[]>().notNull().default([]),
    visibility: text('visibility').notNull().default('PRIVATE'), // 'PUBLIC' | 'PRIVATE'
    allowConnections: boolean('allow_connections').notNull().default(true),
    allowMessages: boolean('allow_messages').notNull().default(false),
    allowGroupInvites: boolean('allow_group_invites').notNull().default(true),
    showHistory: boolean('show_history').notNull().default(false),
    showJournal: boolean('show_journal').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('social_profiles_visibility_idx').on(t.visibility),
    index('social_profiles_country_idx').on(t.homeCountry),
  ]
);

// 117. Social Connections (consent-based requests & blocks)
export const socialConnections = pgTable(
  'social_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetId: uuid('target_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('social_connections_pair_idx').on(t.requesterId, t.targetId),
    index('social_connections_target_idx').on(t.targetId, t.status),
  ]
);

// 118. Social Followers
export const socialFollowers = pgTable(
  'social_followers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    followerId: uuid('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followingId: uuid('following_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('social_followers_pair_idx').on(t.followerId, t.followingId),
    index('social_followers_following_idx').on(t.followingId),
  ]
);

// 119. Travel Communities (topic-based groups)
export const travelCommunities = pgTable(
  'travel_communities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    rules: text('rules').notNull().default('Be respectful, share verified info, and avoid spam.'),
    isPrivate: boolean('is_private').notNull().default(false),
    creatorUserId: uuid('creator_user_id').references(() => users.id, { onDelete: 'set null' }),
    memberCount: integer('member_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('travel_communities_category_idx').on(t.category)]
);

// 120. Community Members
export const communityMembers = pgTable(
  'community_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    communityId: uuid('community_id')
      .notNull()
      .references(() => travelCommunities.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('MEMBER'), // 'MODERATOR' | 'MEMBER'
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'PENDING'
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('community_members_unique_idx').on(t.communityId, t.userId),
    index('community_members_user_idx').on(t.userId),
  ]
);

// 121. Social Comments (on existing travel_posts)
export const socialComments = pgTable(
  'social_comments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => travelPosts.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentCommentId: uuid('parent_comment_id'),
    body: text('body').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('social_comments_post_idx').on(t.postId, t.createdAt)]
);

// 122. Social Reactions (likes & saves on travel_posts, unique to prevent duplicates)
export const socialReactions = pgTable(
  'social_reactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => travelPosts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // 'LIKE' | 'SAVE'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('social_reactions_unique_idx').on(t.postId, t.userId, t.kind),
    index('social_reactions_post_idx').on(t.postId),
  ]
);

// 123. Group Polls (voting on destinations, hotels, transport, dates, budgets)
export const groupPolls = pgTable(
  'group_polls',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    creatorUserId: uuid('creator_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: text('category').notNull().default('destination'),
    question: text('question').notNull(),
    status: text('status').notNull().default('OPEN'), // 'OPEN' | 'CLOSED'
    deadlineAt: timestamp('deadline_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('group_polls_trip_idx').on(t.tripId)]
);

// 124. Group Poll Options
export const groupPollOptions = pgTable(
  'group_poll_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => groupPolls.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    details: text('details').notNull().default(''),
    voteCount: integer('vote_count').notNull().default(0),
  },
  (t) => [index('group_poll_options_poll_idx').on(t.pollId)]
);

// 125. Group Poll Votes (one vote per user per poll, updatable while poll is open)
export const groupPollVotes = pgTable(
  'group_poll_votes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => groupPolls.id, { onDelete: 'cascade' }),
    optionId: uuid('option_id')
      .notNull()
      .references(() => groupPollOptions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('group_poll_votes_user_poll_idx').on(t.pollId, t.userId),
    index('group_poll_votes_option_idx').on(t.optionId),
  ]
);

// 126. Group Messages (trip-scoped authorized group chat)
export const groupMessages = pgTable(
  'group_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    replyToId: uuid('reply_to_id'),
    body: text('body').notNull(),
    reactionsJson: jsonb('reactions_json').$type<Record<string, string[]>>().notNull().default({}),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('group_messages_trip_idx').on(t.tripId, t.createdAt)]
);

// 127. Expense Settlements (manual confirmation clearly separated from provider-verified payouts)
export const expenseSettlements = pgTable(
  'expense_settlements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    fromMemberId: uuid('from_member_id')
      .notNull()
      .references(() => tripMembers.id, { onDelete: 'cascade' }),
    toMemberId: uuid('to_member_id')
      .notNull()
      .references(() => tripMembers.id, { onDelete: 'cascade' }),
    amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('PROPOSED'), // 'PROPOSED' | 'PAID_MANUAL_CONFIRMED' | 'DISPUTED' | 'PAID_PROVIDER_VERIFIED'
    confirmedByUserId: uuid('confirmed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    providerPaymentRef: text('provider_payment_ref').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('expense_settlements_trip_idx').on(t.tripId)]
);

// 128. Travel Reviews (verifiedBookingId populated ONLY when booking ownership is genuinely verified)
export const travelReviews = pgTable(
  'travel_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(), // 'destination' | 'attraction' | 'hotel' | 'restaurant' | 'activity'
    entityName: text('entity_name').notNull(),
    countryCode: text('country_code').notNull().default(''),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    visitDate: text('visit_date').notNull().default(''),
    helpfulCount: integer('helpful_count').notNull().default(0),
    verifiedBookingId: uuid('verified_booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    moderationStatus: text('moderation_status').notNull().default('APPROVED'), // 'APPROVED' | 'HIDDEN' | 'PENDING'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('travel_reviews_entity_idx').on(t.entityType, t.entityName),
    index('travel_reviews_author_idx').on(t.authorUserId),
  ]
);

// 129. Travel Rewards Ledger (server-validated, idempotent eventKey prevents farming)
export const travelRewardsLedger = pgTable(
  'travel_rewards_ledger',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventKey: text('event_key').notNull(),
    points: integer('points').notNull(),
    reason: text('reason').notNull(),
    badgeCode: text('badge_code').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('travel_rewards_user_event_idx').on(t.userId, t.eventKey),
    index('travel_rewards_user_idx').on(t.userId),
  ]
);

// 130. Referral Codes
export const referralCodes = pgTable(
  'referral_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    usesCount: integer('uses_count').notNull().default(0),
    qualifiedCount: integer('qualified_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  }
);

// 131. Referral Events (prevents self-referrals and duplicate reward claims)
export const referralEvents = pgTable(
  'referral_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    referralCodeId: uuid('referral_code_id')
      .notNull()
      .references(() => referralCodes.id, { onDelete: 'cascade' }),
    referrerUserId: uuid('referrer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    referredUserId: uuid('referred_user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'QUALIFIED' | 'REJECTED_SELF' | 'REJECTED_DUPLICATE'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('referral_events_referrer_idx').on(t.referrerUserId)]
);

// ============================================================
// COMMERCE, PAYMENT ORCHESTRATION, E-TICKETS & REFUNDS
// ============================================================

// 132. Booking Passengers (flights, trains, buses, ferries, cars, taxis, activities)
export const bookingPassengers = pgTable(
  'booking_passengers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    passengerType: text('passenger_type').notNull().default('ADULT'), // 'ADULT' | 'CHILD' | 'INFANT' | 'SENIOR'
    gender: text('gender').notNull().default(''),
    age: integer('age'),
    dateOfBirth: text('date_of_birth').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    nationality: text('nationality').notNull().default('IN'),
    idDocType: text('id_doc_type').notNull().default(''), // 'PASSPORT' | 'AADHAAR_MASKED' | 'DRIVING_LICENSE' | 'VOTER_ID'
    idDocLast4: text('id_doc_last4').notNull().default(''), // NEVER store raw ID numbers or payment cards
    seatPreference: text('seat_preference').notNull().default(''),
    assignedSeatOrBerth: text('assigned_seat_or_berth').notNull().default(''),
    mealPreference: text('meal_preference').notNull().default(''),
    baggageSelection: text('baggage_selection').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('booking_passengers_booking_idx').on(t.bookingId)]
);

// 133. Booking Guests (hotels & accommodations)
export const bookingGuests = pgTable(
  'booking_guests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    isPrimaryGuest: boolean('is_primary_guest').notNull().default(false),
    guestType: text('guest_type').notNull().default('ADULT'), // 'ADULT' | 'CHILD'
    roomNumberLabel: text('room_number_label').notNull().default('Room 1'),
    roomCategory: text('room_category').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    specialRequests: text('special_requests').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('booking_guests_booking_idx').on(t.bookingId)]
);

// 134. Provider Bookings (tracks upstream authorized API bookings & status reconciliation)
export const providerBookings = pgTable(
  'provider_bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    providerCode: text('provider_code').notNull(),
    category: text('category').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    providerOfferId: text('provider_offer_id').notNull().default(''),
    providerOrderRef: text('provider_order_ref'),
    providerPnr: text('provider_pnr'),
    providerEticketNumber: text('provider_eticket_number'),
    providerStatus: text('provider_status').notNull().default('PENDING'), // 'HOLD' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED' | 'TIMEOUT' | 'CANCELLED' | 'UNAVAILABLE'
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    supportsHold: boolean('supports_hold').notNull().default(false),
    supportsDirectBooking: boolean('supports_direct_booking').notNull().default(false),
    isOfficialConfirmation: boolean('is_official_confirmation').notNull().default(false),
    paymentFlow: text('payment_flow').notNull().default('unavailable'), // 'merchant_collect' | 'provider_redirect' | 'unavailable'
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    sanitizedResponse: jsonb('sanitized_response').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('provider_bookings_booking_idx').on(t.bookingId),
    index('provider_bookings_status_idx').on(t.providerStatus),
    index('provider_bookings_pnr_idx').on(t.providerPnr),
  ]
);

// 135. Tickets & Vouchers (issued strictly after verified provider confirmation)
export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketCode: text('ticket_code').notNull().unique(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    providerBookingId: uuid('provider_booking_id').references(() => providerBookings.id, { onDelete: 'set null' }),
    documentKind: text('document_kind').notNull(), // 'FLIGHT_ETICKET' | 'TRAIN_SUMMARY' | 'BUS_TICKET' | 'HOTEL_VOUCHER' | 'FERRY_TICKET' | 'CAR_VOUCHER' | 'TAXI_VOUCHER' | 'ACTIVITY_VOUCHER'
    issuerType: text('issuer_type').notNull().default('TRIPMATE_SUMMARY'), // 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY'
    pnr: text('pnr'),
    eticketNumber: text('eticket_number'),
    verificationTokenHash: text('verification_token_hash').notNull(),
    status: text('status').notNull().default('ISSUED'), // 'PENDING' | 'ISSUED' | 'VOIDED' | 'FAILED'
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index('tickets_booking_idx').on(t.bookingId),
    index('tickets_user_idx').on(t.userId),
    uniqueIndex('tickets_code_idx').on(t.ticketCode),
  ]
);

// 136. Booking Documents (PDF storage metadata + integrity SHA-256)
export const bookingDocuments = pgTable(
  'booking_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    ticketId: uuid('ticket_id').references(() => tickets.id, { onDelete: 'set null' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    docType: text('doc_type').notNull(), // 'TICKET_PDF' | 'VOUCHER_PDF' | 'INVOICE_PDF' | 'OFFICIAL_PROVIDER_PDF'
    issuerType: text('issuer_type').notNull().default('TRIPMATE_SUMMARY'), // 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY'
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    storageKey: text('storage_key').notNull().default('on_demand_pdf'),
    sha256Hash: text('sha256_hash').notNull().default(''),
    sizeBytes: integer('size_bytes').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('booking_documents_booking_idx').on(t.bookingId),
    index('booking_documents_user_idx').on(t.userId),
  ]
);

// 137. Cancellation Requests (distinct workflow stages before any refund)
export const cancellationRequests = pgTable(
  'cancellation_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    providerCode: text('provider_code').notNull().default(''),
    stage: text('stage').notNull().default('REQUESTED'), // 'REQUESTED' | 'PROVIDER_CONFIRMED' | 'PROVIDER_REJECTED' | 'REFUND_INITIATED' | 'REFUND_PROCESSED' | 'CLOSED'
    reason: text('reason').notNull().default(''),
    cancellationFeeInr: numeric('cancellation_fee_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    refundableAmountInr: numeric('refundable_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    providerCancellationRef: text('provider_cancellation_ref'),
    providerConfirmedAt: timestamp('provider_confirmed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('cancellation_requests_booking_idx').on(t.bookingId),
    index('cancellation_requests_user_idx').on(t.userId),
    index('cancellation_requests_stage_idx').on(t.stage),
  ]
);

// 138. Coupons (server-validated discount rules)
export const coupons = pgTable(
  'coupons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    discountType: text('discount_type').notNull().default('PERCENT'), // 'PERCENT' | 'FIXED_INR'
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
    maxDiscountInr: numeric('max_discount_inr', { precision: 12, scale: 2 }),
    minOrderAmountInr: numeric('min_order_amount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    applicableCategories: jsonb('applicable_categories').$type<string[]>().notNull().default([]),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('coupons_code_idx').on(t.code)]
);

// 139. Payment Audit Logs (immutable financial & authorization trail)
export const paymentAuditLogs = pgTable(
  'payment_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: text('actor_role').notNull().default('system'),
    eventType: text('event_type').notNull(),
    severity: text('severity').notNull().default('INFO'), // 'INFO' | 'WARN' | 'CRITICAL'
    message: text('message').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('payment_audit_booking_idx').on(t.bookingId),
    index('payment_audit_payment_idx').on(t.paymentId),
    index('payment_audit_created_idx').on(t.createdAt),
  ]
);

// 140. Booking Recovery Jobs (durable retry queue for timeouts, delayed callbacks & ticket retries)
export const bookingRecoveryJobs = pgTable(
  'booking_recovery_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    jobType: text('job_type').notNull(), // 'PROVIDER_STATUS_CHECK' | 'TICKET_GENERATION' | 'PAYMENT_RECONCILE' | 'AUTO_REFUND_REVIEW'
    idempotencyKey: text('idempotency_key').notNull().unique(),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'NEEDS_MANUAL_REVIEW'
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).defaultNow().notNull(),
    lastError: text('last_error'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('booking_recovery_status_idx').on(t.status, t.nextRunAt),
    index('booking_recovery_booking_idx').on(t.bookingId),
  ]
);

// ---------- YatraSaathi AI — Smart AI Trip Planner (Additive Hackathon Tables) ----------
// Preserves all existing tables, trips, bookings, RAG chunks, and MCP tables untouched.

export const yatraTrips = pgTable(
  'yatra_trips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    destination: text('destination').notNull(),
    startDate: text('start_date').notNull().default(''),
    days: integer('days').notNull().default(3),
    travelers: integer('travelers').notNull().default(1),
    budgetInr: numeric('budget_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    pace: text('pace').notNull().default('balanced'), // 'relaxed' | 'balanced' | 'packed'
    preferencesJson: jsonb('preferences_json').$type<string[]>().notNull().default([]),
    constraintsText: text('constraints_text').notNull().default(''),
    totalCostInr: numeric('total_cost_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    remainingBudgetInr: numeric('remaining_budget_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    withinBudget: boolean('within_budget').notNull().default(true),
    replanned: boolean('replanned').notNull().default(false),
    budgetBreakdownJson: jsonb('budget_breakdown_json').$type<Record<string, unknown>>().notNull().default({}),
    weatherSnapshotJson: jsonb('weather_snapshot_json').$type<Record<string, unknown>>().notNull().default({}),
    ragSourcesJson: jsonb('rag_sources_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    mcpToolsJson: jsonb('mcp_tools_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    distanceSource: text('distance_source').notNull().default('straight_line'),
    status: text('status').notNull().default('active'), // 'active' | 'archived'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('yatra_trips_user_idx').on(t.userId),
    index('yatra_trips_dest_idx').on(t.destination),
    index('yatra_trips_updated_idx').on(t.updatedAt),
  ]
);

export const yatraItineraryItems = pgTable(
  'yatra_itinerary_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => yatraTrips.id, { onDelete: 'cascade' }),
    dayNumber: integer('day_number').notNull(),
    slot: text('slot').notNull(), // 'Morning' | 'Afternoon' | 'Evening' | 'Stay' | 'Transport' | 'Food'
    sortOrder: integer('sort_order').notNull().default(0),
    title: text('title').notNull(),
    category: text('category').notNull(), // 'beach' | 'history' | 'museum' | 'temple' | 'culture' | 'food' | 'nature' | 'stay' | 'transport' | 'shopping' | 'adventure'
    description: text('description').notNull().default(''),
    indoor: boolean('indoor').notNull().default(false),
    durationMinutes: integer('duration_minutes').notNull().default(90),
    costInr: numeric('cost_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    costScope: text('cost_scope').notNull().default('per_person'), // 'per_person' | 'group'
    budgetBucket: text('budget_bucket').notNull().default('entry_tickets_activities'), // 'transportation' | 'accommodation' | 'food' | 'entry_tickets_activities' | 'other'
    isEstimated: boolean('is_estimated').notNull().default(true),
    lat: numeric('lat', { precision: 10, scale: 6 }),
    lng: numeric('lng', { precision: 10, scale: 6 }),
    distanceFromPrevKm: numeric('distance_from_prev_km', { precision: 8, scale: 2 }),
    travelMinutesFromPrev: integer('travel_minutes_from_prev'),
    distanceSource: text('distance_source').notNull().default('none'), // 'road' | 'straight_line' | 'none'
    sourceName: text('source_name').notNull().default('YatraSaathi Catalog (Estimated)'),
    status: text('status').notNull().default('planned'), // 'planned' | 'replaced' | 'skipped'
    replanReason: text('replan_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('yatra_items_trip_day_idx').on(t.tripId, t.dayNumber, t.sortOrder),
  ]
);

export const yatraTripChanges = pgTable(
  'yatra_trip_changes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => yatraTrips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    changeType: text('change_type').notNull(), // 'initial_plan' | 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change'
    affectedDaysJson: jsonb('affected_days_json').$type<number[]>().notNull().default([]),
    reason: text('reason').notNull(),
    summary: text('summary').notNull(),
    beforeSnapshotJson: jsonb('before_snapshot_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    afterSnapshotJson: jsonb('after_snapshot_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    mcpToolsJson: jsonb('mcp_tools_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('yatra_changes_trip_idx').on(t.tripId),
    index('yatra_changes_created_idx').on(t.createdAt),
  ]
);

export const yatraTripCompanions = pgTable(
  'yatra_trip_companions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => yatraTrips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    displayName: text('display_name').notNull(),
    email: text('email').notNull().default(''),
    role: text('role').notNull().default('companion'), // 'owner' | 'companion'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('yatra_companions_trip_idx').on(t.tripId)]
);

export const yatraTripExpenses = pgTable(
  'yatra_trip_expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => yatraTrips.id, { onDelete: 'cascade' }),
    companionId: uuid('companion_id').references(() => yatraTripCompanions.id, { onDelete: 'set null' }),
    paidByName: text('paid_by_name').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('other'), // 'transportation' | 'accommodation' | 'food' | 'entry_tickets_activities' | 'other'
    amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
    splitScope: text('split_scope').notNull().default('equal'), // 'equal' | 'personal'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('yatra_expenses_trip_idx').on(t.tripId)]
);

// Additive Travel Wallet: Expiring / Revocable Document Shares (DDL in drizzle/0005_wallet_sharing_calendar.sql)
export const documentShares = pgTable(
  'document_shares',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jti: text('jti').notNull().unique(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(), // 'ticket' | 'receipt' | 'invoice' | 'booking' | 'trip' | 'bundle'
    targetIds: jsonb('target_ids').$type<string[]>().notNull().default([]),
    label: text('label').notNull().default(''),
    recipientHint: text('recipient_hint').notNull().default(''),
    viewOnly: boolean('view_only').notNull().default(true),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true }),
    accessCount: integer('access_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('document_shares_owner_idx').on(t.ownerUserId),
    index('document_shares_expires_idx').on(t.expiresAt),
  ]
);

// Additive Calendar Event Sync & Deduplication (DDL in drizzle/0005_wallet_sharing_calendar.sql)
export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'cascade' }),
    eventUid: text('event_uid').notNull().unique(),
    eventKind: text('event_kind').notNull(),
    title: text('title').notNull(),
    location: text('location').notNull().default(''),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    provider: text('provider').notNull().default('ics'),
    externalEventId: text('external_event_id'),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('calendar_events_user_idx').on(t.userId),
    index('calendar_events_booking_idx').on(t.bookingId),
  ]
);


