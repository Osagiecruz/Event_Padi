import React from 'react';
import { Calendar, MapPin, Heart, Sparkles } from 'lucide-react';
import { formatDate, formatPrice } from '../lib/format';
import { eventLocation } from '../lib/api';
import { coverFor } from '../lib/catalog';

export default function EventCard({ event, onOpen, onToggleFavorite, isFavorite = false, matchLabel = '' }) {
  const date = new Date(event.dateISO);
  const cover = event.coverImage || event.media?.find((m) => m.type === 'image')?.url || coverFor(event.category);

  return (
    <div className="relative bg-white rounded-2xl shadow-sm hover:shadow-lg transition-shadow overflow-hidden flex flex-col border border-gray-100">
      <button
        type="button"
        onClick={() => onOpen(event)}
        className="relative h-40 w-full overflow-hidden bg-gray-100 text-left"
        aria-label={`Open ${event.title}`}
      >
        <img src={cover} alt={event.title} className="w-full h-full object-cover" loading="lazy" />
        <span className="absolute inset-0 bg-[#0c0a1e]/10" />
        <span className="absolute top-3 left-3 bg-white rounded-xl px-2 py-1 text-center leading-none shadow-sm">
          <span className="block text-base font-extrabold text-gray-900">{date.getDate()}</span>
          <span className="block text-[10px] font-bold text-gray-500 uppercase">
            {date.toLocaleDateString('en-GB', { month: 'short' })}
          </span>
        </span>
        <span className="absolute bottom-3 left-3 bg-black/55 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
          {event.category}
        </span>
      </button>

      {onToggleFavorite ? (
        <button
          type="button"
          onClick={() => onToggleFavorite(event)}
          className="absolute top-3 right-3 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-sm"
          aria-label={isFavorite ? 'Remove from saved' : 'Save event'}
        >
          <Heart
            className={`w-4 h-4 ${isFavorite ? 'text-pink-500 fill-current' : 'text-gray-500'}`}
          />
        </button>
      ) : null}

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs text-gray-500 flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(event.dateISO, { day: 'numeric', month: 'short' })}
          </span>
        </div>

        {matchLabel ? (
          <span className="inline-flex items-center gap-1 self-start mb-2 bg-purple-50 text-purple-700 text-[11px] font-bold px-2 py-0.5 rounded-full">
            <Sparkles className="w-3 h-3" /> {matchLabel}
          </span>
        ) : null}

        <h3 className="font-bold text-gray-900 leading-snug line-clamp-2">{event.title}</h3>

        <div className="flex items-center gap-1 text-xs text-gray-500 mt-2">
          <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{eventLocation(event)}</span>
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-50">
          <span className="text-purple-700 font-extrabold">{formatPrice(event.price)}</span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(event)}
          className="mt-3 w-full bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-xl text-sm font-semibold transition-colors"
        >
          View details
        </button>
      </div>
    </div>
  );
}
