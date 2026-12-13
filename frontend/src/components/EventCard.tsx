import type { EventDto } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/formatters';

interface EventCardProps {
  event: EventDto;
  onSelectBook: (event: EventDto) => void;
}

const CATEGORY_STYLES: Record<string, string> = {
  concert: 'bg-purple-50 text-purple-700 ring-purple-200',
  conference: 'bg-sky-50 text-sky-700 ring-sky-200',
  sports: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  theatre: 'bg-amber-50 text-amber-700 ring-amber-200',
  festival: 'bg-pink-50 text-pink-700 ring-pink-200',
  workshop: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
};

const DEFAULT_CATEGORY_STYLE = 'bg-slate-100 text-slate-700 ring-slate-200';
const LOW_SEAT_THRESHOLD = 10;

export function EventCard({ event, onSelectBook }: EventCardProps) {
  const started = isEventStarted(event.startsAt);
  const soldOut = event.seatsAvailable <= 0;
  const bookingDisabled = started || soldOut;

  const categoryClass = CATEGORY_STYLES[event.category.toLowerCase()] ?? DEFAULT_CATEGORY_STYLE;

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
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${categoryClass}`}
          >
            {event.category}
          </span>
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
