import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { EVENT_CATEGORIES, type CreateEventPayload, type EventDto } from '../types/api';
import { toDateTimeLocalValue } from '../utils/formatters';
import { eventFormSchema, type EventFormValues } from '../validators/eventSchemas';

interface AdminEventFormProps {
  editingEvent: EventDto | null;
  isSubmitting: boolean;
  onSubmitPayload: (payload: CreateEventPayload) => void;
  onCancelEdit: () => void;
}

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

export function AdminEventForm({
  editingEvent,
  isSubmitting,
  onSubmitPayload,
  onCancelEdit,
}: AdminEventFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });

  useEffect(() => {
    if (editingEvent) {
      reset({
        eventCode: editingEvent.eventCode,
        name: editingEvent.name,
        venue: editingEvent.venue,
        category: editingEvent.category,
        startsAt: toDateTimeLocalValue(editingEvent.startsAt),
        ticketPrice: editingEvent.ticketPrice,
        seatsAvailable: editingEvent.seatsAvailable,
      });
    } else {
      reset(DEFAULT_FORM_VALUES);
    }
  }, [editingEvent, reset]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-slate-900">
          {editingEvent ? `Edit Event (${editingEvent.eventCode})` : 'Add New Event'}
        </h2>
        {editingEvent && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit((values) => onSubmitPayload(toEventApiPayload(values)))}
        noValidate
        className="space-y-4"
      >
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
            disabled={isSubmitting}
            className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </form>
    </section>
  );
}
