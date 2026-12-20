import React from 'react';
import { Calendar, MapPin, Users, Heart } from 'lucide-react';
import { CATEGORY_COLORS } from '../theme';
import { formatDate, formatPrice } from '../lib/format';
import { eventLocation } from '../lib/api';

export default function EventCard({ event, onOpen, onToggleFavorite, isFavorite = false }) {
  const color = CATEGORY_COLORS[event.category] || '#7C3AED';
  const date = new Date(event.dateISO);

  return (
    <div className="relative bg-white rounded-2xl shadow-sm hover:shadow-lg transition-shadow overflow-hidden flex flex-col border border-gray-100">
      <button
        type="button"
        onClick={() => onOpen(event)}
        className="relative h-36 w-full flex items-center justify-center text-5xl"
        style={{ backgroundColor: color + '18' }}
        aria-label={`Open ${event.title}`}
      >
        <span>{event.emoji || '🎉'}</span>
        <span className="absolute top-3 left-3 bg-white rounded-xl px-2 py-1 text-center leading-none shadow-sm">
          <span className="block text-base font-extrabold text-gray-900">{date.getDate()}</span>
          <span className="block text-[10px] font-bold text-gray-500 uppercase">
            {date.toLocaleDateString('en-GB', { month: 'short' })}
          </span>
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
          <span
            className="text-xs font-bold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: color + '1A', color }}
          >
            {event.category}
          </span>
          <span className="text-xs text-gray-500 flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(event.dateISO, { day: 'numeric', month: 'short' })}
          </span>
        </div>

        <h3 className="font-bold text-gray-900 leading-snug line-clamp-2">{event.title}</h3>

        <div className="flex items-center gap-1 text-xs text-gray-500 mt-2">
          <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{eventLocation(event)}</span>
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-50">
          <span className="text-purple-700 font-extrabold">{formatPrice(event.price)}</span>
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <Users className="w-3.5 h-3.5" />
            {Number(event.attendees || 0).toLocaleString()} going
          </span>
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
