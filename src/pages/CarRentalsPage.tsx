import React, { useState, useMemo } from 'react';
import { CarFront, Users, Briefcase, Fuel, Star, Check, ShieldCheck } from 'lucide-react';
import { CAR_RENTALS } from '../data/demoData';
import type { CarRental } from '../types/travel';
import { calculateNightsBetween, formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';

export function CarRentalsPage() {
  const { addBooking, user } = useApp();
  const [serviceType, setServiceType] = useState<'All' | CarRental['serviceType']>('All');
  const [category, setCategory] = useState<'All' | CarRental['category']>('All');
  const [pickupCity, setPickupCity] = useState('Bengaluru');
  const [pickupDate, setPickupDate] = useState('2027-01-14');
  const [dropDate, setDropDate] = useState('2027-01-17');

  const days = calculateNightsBetween(pickupDate, dropDate);

  const filtered = useMemo(() => {
    return CAR_RENTALS.filter((c) => {
      if (serviceType !== 'All' && c.serviceType !== serviceType) return false;
      if (category !== 'All' && c.category !== category) return false;
      return true;
    });
  }, [serviceType, category]);

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs active="cars" to={pickupCity} date={pickupDate} />
          <p className="text-xs text-sky-200 font-medium mb-1">Cars & Taxis · Self-drive and chauffeur demonstration fleet</p>
          <h1 className="text-3xl font-bold tracking-tight">Rent a car or transfer</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Pickup / drop-off city</label>
              <input
                value={pickupCity}
                onChange={(e) => setPickupCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Pickup date</label>
              <input
                type="date"
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Drop-off date</label>
              <input
                type="date"
                value={dropDate}
                onChange={(e) => setDropDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Service type</label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as 'All' | CarRental['serviceType'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">Self-Drive & Chauffeur</option>
                <option value="Self-Drive">Self-Drive</option>
                <option value="Chauffeur-Driven">Chauffeur-Driven</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'All' | CarRental['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All categories</option>
                <option value="Hatchback">Hatchback</option>
                <option value="Sedan">Sedan</option>
                <option value="SUV">SUV</option>
                <option value="EV">EV</option>
                <option value="Luxury">Luxury</option>
                <option value="Tempo Traveller">Tempo Traveller</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#0b1f3a]">Taxi & Car Rental Providers:</strong> Separate partner adapters are configured (<span className="font-mono text-slate-600">PROVIDER_NOT_CONFIGURED</span>). Road transfers from nearest airports/railway stations are labeled <span className="font-mono text-slate-600">ESTIMATED_TRANSFER</span>; fleet cards below are Demo only.
          </p>
        </div>
        <p className="text-sm text-slate-600">
          Showing <strong className="text-[#0b1f3a] tabular-nums">{filtered.length}</strong> vehicle(s) · Estimated for <strong className="text-[#0b1f3a]">{days} day(s)</strong>
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((car) => (
            <article key={car.id} className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">{car.serviceType} · {car.category}</p>
                    <h2 className="text-lg font-bold text-[#0b1f3a] mt-0.5">{car.brand} {car.model}</h2>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                    <CarFront className="w-5 h-5" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs text-slate-600 py-3 border-y border-slate-100">
                  <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-slate-400" /> {car.seats} seats</span>
                  <span className="inline-flex items-center gap-1.5"><Briefcase className="w-3.5 h-3.5 text-slate-400" /> {car.luggageBags} bags</span>
                  <span className="inline-flex items-center gap-1.5"><Fuel className="w-3.5 h-3.5 text-slate-400" /> {car.fuel} · {car.transmission}</span>
                  <span className="inline-flex items-center gap-1.5"><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {car.rating}</span>
                </div>

                <p className="text-xs text-slate-500">
                  {car.includedKmPerDay} km/day included · Extra ₹{car.extraKmRateINR}/km · {car.pickupLocation}
                </p>
                <p className="text-xs text-slate-600">{car.features.join(' · ')}</p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                    {formatINR(car.pricePerDayINR * days)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatINR(car.pricePerDayINR)}/day · {days}d est. (demo)
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    addBooking({
                      type: 'Car Rental',
                      title: `${car.brand} ${car.model}`,
                      subtitle: `${car.serviceType} · ${pickupCity} (${days} days)`,
                      travelDate: `${pickupDate} – ${dropDate}`,
                      travelers: car.seats,
                      totalAmountINR: car.pricePerDayINR * days,
                      status: 'Pending',
                      provider: car.provider,
                      customerName: user?.name || 'Guest Traveler',
                      details: {
                        Transmission: car.transmission,
                        Fuel: car.fuel,
                        IncludedKm: `${car.includedKmPerDay * days} km`,
                      },
                    })
                  }
                >
                  <Check className="w-3.5 h-3.5" /> Reserve Demo
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
