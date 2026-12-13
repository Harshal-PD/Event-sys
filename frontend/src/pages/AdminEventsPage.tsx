import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { extractApiErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AlertBanner } from '../components/AlertBanner';
import { CategoryBadge } from '../components/CategoryBadge';
import { QUERY_KEYS } from '../constants/queryKeys';
import { EVENT_CATEGORIES, type CreateEventPayload, type EventDto } from '../types/api';
import { formatCurrency, formatDateTime, toDateTimeLocalValue } from '../utils/formatters';
import { eventFormSchema, type EventFormValues } from '../validators/eventSchemas';

const INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

const DEFAULT_FORM_VALUES: EventFormValues = {
  eventCode: '',
  name: '',
  venue: '',
  category: EVENT_CATEGORIES[0],
  startsAt: '',
  ticketPrice: 0,
  seatsAvailable: 50,
};

function toEventApiPayload(values: EventFormValues): CreateEventPayload {
  return {
    eventCode: values.eventCode.trim(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category.trim(),
    startsAt: new Date(values.startsAt).toISOString(),
    ticketPrice: values.ticketPrice,
    seatsAvailable: values.seatsAvailable,
  };
}

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [editingEvent, setEditingEvent] = useState<EventDto | null>(null);
  const [addSeatsEvent, setAddSeatsEvent] = useState<EventDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: [...QUERY_KEYS.EVENTS, 'admin'],
    queryFn: () => eventsApi.search({}),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventPayload) => eventsApi.create(payload),
    onSuccess: (created) => {
      setErrorMessage(null);
      setStatusMessage(`Event "${created.name}" (${created.eventCode}) created.`);
      reset(DEFAULT_FORM_VALUES);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: (error) => {
      setStatusMessage(null);
      setErrorMessage(extractApiErrorMessage(error));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateEventPayload }) =>
      eventsApi.update(id, payload),
    onSuccess: (updated) => {
      setErrorMessage(null);
      setStatusMessage(`Event "${updated.name}" updated.`);
      setEditingEvent(null);
      reset(DEFAULT_FORM_VALUES);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: (error) => {
      setStatusMessage(null);
      setErrorMessage(extractApiErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: () => {
      setErrorMessage(null);
      setStatusMessage('Event deleted successfully.');
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: (error) => {
      setStatusMessage(null);
      setErrorMessage(extractApiErrorMessage(error));
    },
  });

  const handleStartEdit = (event: EventDto) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setEditingEvent(event);
    reset({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: toDateTimeLocalValue(event.startsAt),
      ticketPrice: event.ticketPrice,
      seatsAvailable: event.seatsAvailable,
    });
  };

  const handleCancelEdit = () => {
    setEditingEvent(null);
    setErrorMessage(null);
    reset(DEFAULT_FORM_VALUES);
  };

  const onSubmit = (values: EventFormValues) => {
    const payload = toEventApiPayload(values);
    if (editingEvent) {
      updateMutation.mutate({ id: editingEvent.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900">
            {editingEvent ? `Edit Event (${editingEvent.eventCode})` : 'Add New Event'}
          </h2>
          {editingEvent && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="admin-event-code"
                className="block text-xs font-semibold text-slate-600"
              >
                Event Code
              </label>
              <input
                id="admin-event-code"
                type="text"
                placeholder="e.g. CONF-2027"
                {...register('eventCode')}
                className={INPUT_CLASS}
              />
              {errors.eventCode && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.eventCode.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-event-name"
                className="block text-xs font-semibold text-slate-600"
              >
                Event Name
              </label>
              <input
                id="admin-event-name"
                type="text"
                placeholder="e.g. TypeScript Summit"
                {...register('name')}
                className={INPUT_CLASS}
              />
              {errors.name && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-event-venue"
                className="block text-xs font-semibold text-slate-600"
              >
                Venue
              </label>
              <input
                id="admin-event-venue"
                type="text"
                placeholder="e.g. Grand Hall"
                {...register('venue')}
                className={INPUT_CLASS}
              />
              {errors.venue && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.venue.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-event-category"
                className="block text-xs font-semibold text-slate-600"
              >
                Category
              </label>
              <select id="admin-event-category" {...register('category')} className={INPUT_CLASS}>
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.category.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-event-starts"
                className="block text-xs font-semibold text-slate-600"
              >
                Date & Time
              </label>
              <input
                id="admin-event-starts"
                type="datetime-local"
                {...register('startsAt')}
                className={INPUT_CLASS}
              />
              {errors.startsAt && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.startsAt.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-event-price"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Ticket Price ($)
                </label>
                <input
                  id="admin-event-price"
                  type="number"
                  min={0}
                  step="0.01"
                  {...register('ticketPrice', { valueAsNumber: true })}
                  className={INPUT_CLASS}
                />
                {errors.ticketPrice && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.ticketPrice.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-event-seats"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Seats Available
                </label>
                <input
                  id="admin-event-seats"
                  type="number"
                  min={0}
                  step={1}
                  {...register('seatsAvailable', { valueAsNumber: true })}
                  className={INPUT_CLASS}
                />
                {errors.seatsAvailable && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.seatsAvailable.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </section>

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
                          onClick={() => handleStartEdit(event)}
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
