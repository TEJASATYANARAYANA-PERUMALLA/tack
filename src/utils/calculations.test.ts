import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTripBudget,
  calculateGroupBalances,
  calculateBusSeatTotal,
  calculateHotelTotal,
  sortFlights,
  calculateNightsBetween,
} from './calculations';
import type { Flight, GroupMember, Expense, ItineraryDay, BusSeat } from '../types/travel';

test('calculateTripBudget computes accurate totals and remaining budget', () => {
  const itinerary: ItineraryDay[] = [
    {
      dayNumber: 1,
      title: 'Arrival & Old City',
      dateLabel: 'Day 1',
      summary: 'Explore heritage landmarks',
      localTransportTip: 'Auto & cab',
      localTransportCostINR: 600,
      activities: [
        {
          id: 'a1',
          timeOfDay: 'Morning',
          time: '10:00 AM',
          title: 'Fort Visit',
          location: 'City Center',
          category: 'Cultural',
          durationHours: 2,
          estimatedCostINR: 500,
          notes: 'Bring water',
          mapX: 30,
          mapY: 40,
        },
        {
          id: 'a2',
          timeOfDay: 'Evening',
          time: '07:00 PM',
          title: 'Dinner',
          location: 'Old Quarter',
          category: 'Dining',
          durationHours: 1.5,
          estimatedCostINR: 700,
          notes: 'Regional menu',
          mapX: 50,
          mapY: 50,
        },
      ],
      diningSuggestions: [
        { meal: 'Lunch', restaurant: 'Courtyard Cafe', cuisine: 'Indian', estimatedCostINR: 400 },
      ],
    },
  ];

  const result = calculateTripBudget({
    totalBudgetINR: 40000,
    transportFarePerPersonINR: 4000,
    hotelPricePerNightINR: 3000,
    hotelTaxesPerNightINR: 360,
    nights: 2,
    adults: 2,
    children: 0,
    itinerary,
    roundTrip: true,
  });

  // transport: 4000 * 2 * 2 = 16000
  assert.equal(result.transport, 16000);
  // accommodation: (3000 + 360) * 2 * 1 room = 6720
  assert.equal(result.accommodation, 6720);
  // activities: 500 * 2 = 1000
  assert.equal(result.activities, 1000);
  // food: (700 + 400) * 2 = 2200
  assert.equal(result.food, 2200);
  // localTransit: 600
  assert.equal(result.localTransit, 600);
  assert.equal(result.totalEstimated, 26520);
  assert.equal(result.remainingBudget, 13480);
  assert.equal(result.isOverBudget, false);
});

test('calculateGroupBalances splits evenly and minimizes settlements', () => {
  const members: GroupMember[] = [
    { id: 'm1', name: 'Aarav', email: 'a@test.com', role: 'Organizer', avatarInitials: 'AA', contributedINR: 0 },
    { id: 'm2', name: 'Meera', email: 'm@test.com', role: 'Member', avatarInitials: 'ME', contributedINR: 0 },
    { id: 'm3', name: 'Kabir', email: 'k@test.com', role: 'Member', avatarInitials: 'KA', contributedINR: 0 },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      title: 'Hotel Stay',
      category: 'Stay',
      amountINR: 9000,
      paidByMemberId: 'm1',
      splitAmongMemberIds: ['m1', 'm2', 'm3'],
      date: '2026-04-10',
    },
    {
      id: 'e2',
      title: 'Dinner',
      category: 'Food',
      amountINR: 3000,
      paidByMemberId: 'm2',
      splitAmongMemberIds: ['m1', 'm2', 'm3'],
      date: '2026-04-11',
    },
  ];

  const { totalSpentINR, balances, settlements } = calculateGroupBalances(members, expenses);
  assert.equal(totalSpentINR, 12000);
  const aarav = balances.find((b) => b.memberId === 'm1')!;
  const meera = balances.find((b) => b.memberId === 'm2')!;
  const kabir = balances.find((b) => b.memberId === 'm3')!;
  assert.equal(aarav.netBalanceINR, 5000);
  assert.equal(meera.netBalanceINR, -1000);
  assert.equal(kabir.netBalanceINR, -4000);
  assert.equal(settlements.length, 2);
  assert.equal(settlements.reduce((s, t) => s + t.amountINR, 0), 5000);
});

test('calculateBusSeatTotal includes 5% GST', () => {
  const seats: BusSeat[] = [
    { id: 's1', label: 'L1', deck: 'Lower', row: 1, col: 1, type: 'Sleeper', status: 'available', priceINR: 1000 },
    { id: 's2', label: 'L2', deck: 'Lower', row: 1, col: 2, type: 'Sleeper', status: 'available', priceINR: 1200 },
  ];
  const res = calculateBusSeatTotal(seats);
  assert.equal(res.subtotalINR, 2200);
  assert.equal(res.taxINR, 110);
  assert.equal(res.totalINR, 2310);
});

test('calculateHotelTotal calculates multi-room multi-night stay with 12% GST', () => {
  const res = calculateHotelTotal(5000, 3, 2);
  assert.equal(res.baseINR, 30000);
  assert.equal(res.taxesINR, 3600);
  assert.equal(res.totalINR, 33600);
});

test('sortFlights orders correctly by cheapest and fastest', () => {
  const base: Omit<Flight, 'id' | 'priceINR' | 'durationMinutes' | 'stops'> = {
    airline: 'AirX',
    airlineCode: 'AX',
    flightNumber: 'AX-101',
    origin: 'Delhi',
    originCode: 'DEL',
    destination: 'Goa',
    destinationCode: 'GOI',
    departureTime: '08:00',
    arrivalTime: '10:30',
    durationLabel: '2h 30m',
    cabinClass: 'Economy',
    baggage: '15 kg',
    refundable: true,
    seatsLeft: 5,
    amenities: [],
  };
  const flights: Flight[] = [
    { ...base, id: 'f1', priceINR: 6200, durationMinutes: 140, stops: 0 },
    { ...base, id: 'f2', priceINR: 4100, durationMinutes: 260, stops: 1 },
    { ...base, id: 'f3', priceINR: 5400, durationMinutes: 155, stops: 0 },
  ];
  assert.equal(sortFlights(flights, 'cheapest')[0].id, 'f2');
  assert.equal(sortFlights(flights, 'fastest')[0].id, 'f1');
});

test('calculateNightsBetween handles valid date ranges and clamps to at least 1', () => {
  assert.equal(calculateNightsBetween('2026-05-01', '2026-05-05'), 4);
  assert.equal(calculateNightsBetween('2026-05-05', '2026-05-05'), 1);
  assert.equal(calculateNightsBetween('2026-05-05', '2026-05-02'), 1);
});
