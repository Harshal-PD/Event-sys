import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { extractApiErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { AlertBanner } from '../components/AlertBanner';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { QUERY_KEYS } from '../constants/queryKeys';
import {
  EVENT_CATEGORIES,
  type BookingDto,
  type EventDto,
  type SearchEventsParams,
} from '../types/api';

const INITIAL_FILTERS: SearchEventsParams = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

const FILTER_INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

function hasActiveFilters(filters: SearchEventsParams): boolean {
  return Object.values(filters).some(
    (value) => typeof value === 'string' && value.trim().length > 0,
  );
}

export function EventsDashboardPage() {
  const [draftFilters, setDraftFilters] = useState<SearchEventsParams>(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<SearchEventsParams>(INITIAL_FILTERS);
  const [selectedEvent, setSelectedEvent] = useState<EventDto | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const isSearching = hasActiveFilters(appliedFilters);

  const eventsQuery = useQuery({
    queryKey: [...QUERY_KEYS.EVENTS, isSearching ? appliedFilters : 'upcoming'],
    queryFn: () => (isSearching ? eventsApi.search(appliedFilters) : eventsApi.listUpcoming()),
  });

  const handleApplyFilters = (event: FormEvent) => {
    event.preventDefault();
    setAppliedFilters({ ...draftFilters });
  };

  const handleResetFilters = () => {
    setDraftFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
  };

  const handleBooked = (booking: BookingDto) => {
    const label = booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`;
    setConfirmationMessage(`Booked ${label} for "${booking.event.name}"!`);
    setSelectedEvent(null);
  };

  const events = eventsQuery.data ?? [];

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-600 px-6 py-8 text-white shadow-lg sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Upcoming Events</h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100">
          Explore concerts, conferences, sports, and theatre near you. Reserve seats instantly with
          guaranteed price snapshots.
        </p>
      </section>

      {confirmationMessage && <AlertBanner variant="success" message={confirmationMessage} />}

      <section
        aria-label="Search and filter events"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="filter-name" className="block text-xs font-semibold text-slate-600">
                Event Name
              </label>
              <input
                id="filter-name"
                type="text"
                placeholder="Search by name..."
                value={draftFilters.name ?? ''}
                onChange={(e) => setDraftFilters((prev) => ({ ...prev, name: e.target.value }))}
                className={FILTER_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="filter-venue" className="block text-xs font-semibold text-slate-600">
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                placeholder="Search by venue..."
                value={draftFilters.venue ?? ''}
                onChange={(e) => setDraftFilters((prev) => ({ ...prev, venue: e.target.value }))}
                className={FILTER_INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-semibold text-slate-600"
              >
                Category
              </label>
              <select
                id="filter-category"
                value={draftFilters.category ?? ''}
                onChange={(e) => setDraftFilters((prev) => ({ ...prev, category: e.target.value }))}
                className={FILTER_INPUT_CLASS}
              >
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="filter-min-price"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Min Price ($)
                </label>
                <input
                  id="filter-min-price"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0"
                  value={draftFilters.minPrice ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, minPrice: e.target.value }))
                  }
                  className={FILTER_INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="filter-max-price"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Max Price ($)
                </label>
                <input
                  id="filter-max-price"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="500"
                  value={draftFilters.maxPrice ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
                  }
                  className={FILTER_INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="filter-start-date"
                  className="block text-xs font-semibold text-slate-600"
                >
                  From Date
                </label>
                <input
                  id="filter-start-date"
                  type="date"
                  value={draftFilters.startDate ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  className={FILTER_INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="filter-end-date"
                  className="block text-xs font-semibold text-slate-600"
                >
                  To Date
                </label>
                <input
                  id="filter-end-date"
                  type="date"
                  value={draftFilters.endDate ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  className={FILTER_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Reset
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </form>
      </section>

      {eventsQuery.isError && (
        <AlertBanner variant="error" message={extractApiErrorMessage(eventsQuery.error)} />
      )}

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100/80"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-lg font-semibold text-slate-800">No matching events found</h2>
          <p className="mt-1 text-sm text-slate-500">
            {isSearching
              ? 'Try adjusting or resetting your search filters.'
              : 'Check back soon for new upcoming events.'}
          </p>
        </div>
      ) : (
        <section
          aria-label="Events list"
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {events.map((event) => (
            <EventCard key={event.id} event={event} onSelectBook={setSelectedEvent} />
          ))}
        </section>
      )}

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onBooked={handleBooked}
        />
      )}
    </div>
  );
}
