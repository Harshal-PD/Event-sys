import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { extractApiErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AdminEventForm } from '../components/AdminEventForm';
import { AlertBanner } from '../components/AlertBanner';
import { CategoryBadge } from '../components/CategoryBadge';
import { QUERY_KEYS } from '../constants/queryKeys';
import type { CreateEventPayload, EventDto } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/formatters';

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [editingEvent, setEditingEvent] = useState<EventDto | null>(null);
  const [formResetVersion, setFormResetVersion] = useState(0);
  const [addSeatsEvent, setAddSeatsEvent] = useState<EventDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: [...QUERY_KEYS.EVENTS, 'admin'],
    queryFn: () => eventsApi.search({}),
  });

  const handleMutationError = (error: unknown) => {
    setStatusMessage(null);
    setErrorMessage(extractApiErrorMessage(error));
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventPayload) => eventsApi.create(payload),
    onSuccess: (created) => {
      setErrorMessage(null);
      setStatusMessage(`Event "${created.name}" (${created.eventCode}) created.`);
      setFormResetVersion((version) => version + 1);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: handleMutationError,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateEventPayload }) =>
      eventsApi.update(id, payload),
    onSuccess: (updated) => {
      setErrorMessage(null);
      setStatusMessage(`Event "${updated.name}" updated.`);
      setEditingEvent(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: handleMutationError,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: () => {
      setErrorMessage(null);
      setStatusMessage('Event deleted successfully.');
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: handleMutationError,
  });

  const handleFormSubmit = (payload: CreateEventPayload) => {
    if (editingEvent) {
      updateMutation.mutate({ id: editingEvent.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const events = eventsQuery.data ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Admin Events Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create new events, update details, top up seat inventory, or remove events.
        </p>
      </div>

      {statusMessage && <AlertBanner variant="success" message={statusMessage} />}
      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}

      <AdminEventForm
        key={editingEvent ? editingEvent.id : `create-${formResetVersion}`}
        editingEvent={editingEvent}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onSubmitPayload={handleFormSubmit}
        onCancelEdit={() => {
          setEditingEvent(null);
          setErrorMessage(null);
        }}
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">Managed Events ({events.length})</h2>
        </div>

        {eventsQuery.isError && (
          <div className="p-6">
            <AlertBanner variant="error" message={extractApiErrorMessage(eventsQuery.error)} />
          </div>
        )}

        {eventsQuery.isLoading ? (
          <div className="p-6 text-sm text-slate-500">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No events created yet. Use the form above to publish your first event.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Event</th>
                  <th className="px-6 py-3">Venue</th>
                  <th className="px-6 py-3">Starts At</th>
                  <th className="px-6 py-3">Price</th>
                  <th className="px-6 py-3">Seats</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {events.map((event) => (
                  <tr
                    key={event.id}
                    data-testid={`admin-event-row-${event.id}`}
                    className="hover:bg-slate-50/80"
                  >
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{event.name}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <CategoryBadge category={event.category} />
                        <span className="font-mono text-xs text-slate-400">{event.eventCode}</span>
                        {isEventStarted(event.startsAt) && (
                          <span
                            title="Past events are hidden from Upcoming Events and cannot be booked"
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600"
                          >
                            Past
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600">{event.venue}</td>
                    <td className="px-6 py-4 text-slate-600">{formatDateTime(event.startsAt)}</td>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {formatCurrency(event.ticketPrice)}
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-700">{event.seatsAvailable}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMessage(null);
                            setStatusMessage(null);
                            setEditingEvent(event);
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddSeatsEvent(event)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          Add Seats
                        </button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(event.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {addSeatsEvent && (
        <AddSeatsModal
          event={addSeatsEvent}
          onClose={() => setAddSeatsEvent(null)}
          onAdded={(updated, seatsAdded) => {
            setErrorMessage(null);
            setStatusMessage(
              `Added ${seatsAdded} seats to "${updated.name}" (now ${updated.seatsAvailable} available).`,
            );
            setAddSeatsEvent(null);
          }}
        />
      )}
    </div>
  );
}
