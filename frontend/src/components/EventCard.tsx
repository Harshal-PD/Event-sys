import type { EventDto } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/formatters';
import { CategoryBadge } from './CategoryBadge';

interface EventCardProps {
  event: EventDto;
  onSelectBook: (event: EventDto) => void;
}

const LOW_SEAT_THRESHOLD = 10;

export function EventCard({ event, onSelectBook }: EventCardProps) {
  const started = isEventStarted(event.startsAt);
  const soldOut = event.seatsAvailable <= 0;
  const bookingDisabled = started || soldOut;

  const buttonLabel = started ? 'Event Started' : soldOut ? 'Sold Out' : 'Book Tickets';

  const seatBadgeClass = started
    ? 'bg-slate-100 text-slate-600'
    : soldOut
      ? 'bg-rose-50 text-rose-700'
      : event.seatsAvailable <= LOW_SEAT_THRESHOLD
        ? 'bg-amber-50 text-amber-800'
        : 'bg-emerald-50 text-emerald-700';

  const seatLabel = started
    ? 'Closed'
    : soldOut
      ? '0 seats left'
      : `${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} left`;

  return (
    <article
      data-testid={`event-card-${event.id}`}
      className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
    >
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <CategoryBadge category={event.category} />
          <span className="font-mono text-xs font-medium text-slate-400">{event.eventCode}</span>
        </div>

        <h2 className="text-lg font-bold tracking-tight text-slate-900 group-hover:text-indigo-700">
          {event.name}
        </h2>

        <dl className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-start justify-between gap-2">
            <dt className="text-slate-400">Venue</dt>
            <dd className="text-right font-medium text-slate-700">{event.venue}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-slate-400">Date & Time</dt>
            <dd className="text-right font-medium text-slate-700">
              {formatDateTime(event.startsAt)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <span className="block text-xs text-slate-400">Ticket Price</span>
            <span className="text-xl font-bold text-slate-900">
              {formatCurrency(event.ticketPrice)}
            </span>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${seatBadgeClass}`}>
            {seatLabel}
          </span>
        </div>

        <button
          type="button"
          disabled={bookingDisabled}
          onClick={() => onSelectBook(event)}
          className={[
            'w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition',
            bookingDisabled
              ? 'cursor-not-allowed bg-slate-100 text-slate-400'
              : 'bg-indigo-600 text-white shadow-xs hover:bg-indigo-700',
          ].join(' ')}
        >
          {buttonLabel}
        </button>
      </div>
    </article>
  );
}
