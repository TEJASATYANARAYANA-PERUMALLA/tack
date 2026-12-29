import React, { useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, Star, MapPin, Check, Heart, ShieldCheck } from 'lucide-react';
import { HOTELS } from '../data/demoData';
import { calculateHotelTotal, calculateNightsBetween, formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Button } from '../components/ui/Button';
import { TripMateMap } from '../components/maps/TripMateMap';

export function HotelDetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { favoriteIds, toggleFavorite, addBooking, user } = useApp();

  const hotel = HOTELS.find((h) => h.id === id) || HOTELS[0];
  const [activeImg, setActiveImg] = useState(hotel.gallery[0] || hotel.image);
  const [selectedRoomId, setSelectedRoomId] = useState(hotel.rooms[0].id);
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || '2027-01-14');
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || '2027-01-17');
  const [roomsCount, setRoomsCount] = useState(1);

  const nights = calculateNightsBetween(checkIn, checkOut);
  const selectedRoom = hotel.rooms.find((r) => r.id === selectedRoomId) || hotel.rooms[0];
  const totals = calculateHotelTotal(selectedRoom.pricePerNightINR, nights, roomsCount);
  const isFav = favoriteIds.includes(hotel.id);

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <Link to="/hotels" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0b1f3a] mb-5">
          <ArrowLeft className="w-4 h-4" /> Back to stays
        </Link>

        {/* Header & Gallery */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs text-slate-500">{hotel.propertyType} · {hotel.stars}-star · Sample property details</p>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">{hotel.name}</h1>
            <p className="text-sm text-slate-600 mt-1 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4 text-[#1d4ed8]" /> {hotel.city}, {hotel.locality}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#0b1f3a]">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {hotel.rating} ({hotel.reviewCount} sample reviews)
              </span>
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => toggleFavorite(hotel.id, hotel.name)}>
            <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
            {isFav ? 'Saved' : 'Save Stay'}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mb-10">
          <div className="lg:col-span-8 aspect-[16/10] rounded-2xl overflow-hidden bg-slate-200">
            <ImageWithFallback src={activeImg} alt={hotel.name} className="w-full h-full object-cover" />
          </div>
          <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-3">
            {hotel.gallery.slice(0, 3).map((img, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveImg(img)}
                className={`rounded-xl overflow-hidden aspect-[4/3] lg:aspect-auto lg:h-full border-2 transition-all cursor-pointer ${
                  activeImg === img ? 'border-[#1d4ed8]' : 'border-transparent opacity-85 hover:opacity-100'
                }`}
              >
                <ImageWithFallback src={img} alt={`${hotel.name} photo ${i + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Details & Rooms */}
          <div className="lg:col-span-8 space-y-8">
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-xl font-bold text-[#0b1f3a]">About this stay</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{hotel.description}</p>
              <div className="pt-2">
                <h3 className="text-sm font-semibold text-[#0b1f3a] mb-2.5">Amenities</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm text-slate-700">
                  {hotel.amenities.map((a) => (
                    <span key={a} className="inline-flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#1d4ed8]" /> {a}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Room Selection */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-xl font-bold text-[#0b1f3a]">Select your room</h2>
              <div className="space-y-3">
                {hotel.rooms.map((room) => {
                  const selected = room.id === selectedRoom.id;
                  return (
                    <div
                      key={room.id}
                      className={`p-5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        selected ? 'border-[#1d4ed8] bg-[#eff6ff]/40' : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-base font-bold text-[#0b1f3a]">{room.name}</p>
                        <p className="text-xs text-slate-500">
                          {room.bedType} · {room.sizeSqFt} sq ft · Up to {room.maxGuests} guests
                        </p>
                        <p className="text-xs text-emerald-700 font-medium">
                          {room.breakfastIncluded ? 'Breakfast included' : 'Room only'} · {room.freeCancellation ? 'Free cancellation (demo)' : 'Non-refundable'}
                        </p>
                        <p className="text-xs text-slate-600">{room.features.join(' · ')}</p>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="sm:text-right">
                          <p className="text-lg font-mono font-bold tabular-nums text-[#0b1f3a]">
                            {formatINR(room.pricePerNightINR)}
                          </p>
                          <p className="text-[11px] text-slate-500">per night · {room.roomsLeft} left</p>
                        </div>
                        <Button
                          size="sm"
                          variant={selected ? 'secondary' : 'outline'}
                          onClick={() => setSelectedRoomId(room.id)}
                        >
                          {selected ? 'Selected' : 'Select Room'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Sample Policies */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0b1f3a] inline-flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#1d4ed8]" /> Sample property policies
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600 pt-1">
                <div><strong className="text-[#0b1f3a]">Check-in:</strong> {hotel.policies.checkIn}</div>
                <div><strong className="text-[#0b1f3a]">Check-out:</strong> {hotel.policies.checkOut}</div>
                <div><strong className="text-[#0b1f3a]">Pets:</strong> {hotel.policies.petsAllowed ? 'Allowed on request' : 'Not permitted'}</div>
                <div><strong className="text-[#0b1f3a]">ID requirement:</strong> {hotel.policies.idRequired}</div>
              </div>
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">{hotel.policies.cancellation}</p>
            </section>

            {/* Location & Nearby Places Map */}
            <section className="space-y-2">
              <TripMateMap
                title={`${hotel.name} · Location & Nearby`}
                stops={[
                  {
                    id: `hotel-${hotel.id}`,
                    query: `${hotel.name}, ${hotel.locality}, ${hotel.city}`,
                    label: hotel.name,
                    category: 'hotel',
                    sublabel: `${hotel.propertyType} · ${hotel.locality}, ${hotel.city}`,
                    costLabel: `${formatINR(selectedRoom.pricePerNightINR)}/nt`,
                  },
                ]}
                fallbackPins={[
                  {
                    id: `hotel-${hotel.id}`,
                    label: hotel.name,
                    sublabel: `${hotel.locality}, ${hotel.city}`,
                    x: 50,
                    y: 48,
                    costLabel: `${formatINR(selectedRoom.pricePerNightINR)}/nt`,
                  },
                ]}
                heightClass="h-[340px]"
                enableNearbyDiscovery
                autoComputeRoute={false}
              />
            </section>
          </div>

          {/* Sticky Booking Summary */}
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-22 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div>
                <p className="text-xs text-slate-500">{selectedRoom.name}</p>
                <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
                  {formatINR(selectedRoom.pricePerNightINR)}
                  <span className="text-sm font-sans font-normal text-slate-500"> / night</span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Check-in</label>
                  <input
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Check-out</label>
                  <input
                    type="date"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">Rooms</label>
                <select
                  value={roomsCount}
                  onChange={(e) => setRoomsCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{n} Room(s)</option>
                  ))}
                </select>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">{nights} night(s) × {roomsCount} room(s)</span>
                  <span className="font-mono tabular-nums">{formatINR(totals.baseINR)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Estimated taxes (12%)</span>
                  <span className="font-mono tabular-nums">{formatINR(totals.taxesINR)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-[#0b1f3a]">
                  <span>Total (demo)</span>
                  <span className="font-mono tabular-nums">{formatINR(totals.totalINR)}</span>
                </div>
              </div>

              <Button
                fullWidth
                size="lg"
                onClick={() =>
                  addBooking({
                    type: 'Hotel',
                    title: hotel.name,
                    subtitle: `${selectedRoom.name} · ${nights} Night(s), ${roomsCount} Room(s)`,
                    travelDate: `${checkIn} – ${checkOut}`,
                    travelers: roomsCount * 2,
                    totalAmountINR: totals.totalINR,
                    status: 'Pending',
                    provider: 'Direct Demo Inventory',
                    customerName: user?.name || 'Guest Traveler',
                    details: {
                      CheckIn: hotel.policies.checkIn,
                      CheckOut: hotel.policies.checkOut,
                      MealPlan: selectedRoom.breakfastIncluded ? 'Breakfast Included' : 'Room Only',
                    },
                  })
                }
              >
                Confirm Demo Reservation
              </Button>
              <p className="text-[11px] text-slate-500 text-center">
                No payment is charged. Creates a local sample booking in My Bookings.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
