import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { extractApiErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { AlertBanner } from '../components/AlertBanner';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { EventSearchBar } from '../components/EventSearchBar';
import { QUERY_KEYS } from '../constants/queryKeys';
import type { BookingDto, EventDto, SearchEventsParams } from '../types/api';

const INITIAL_FILTERS: SearchEventsParams = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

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

      <EventSearchBar
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
      />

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
