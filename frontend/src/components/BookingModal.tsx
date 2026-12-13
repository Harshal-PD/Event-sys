import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { bookingsApi } from '../api/bookings.api';
import { extractApiErrorMessage } from '../api/client';
import { QUERY_KEYS } from '../constants/queryKeys';
import type { BookingDto, EventDto } from '../types/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { AlertBanner } from './AlertBanner';

interface BookingModalProps {
  event: EventDto;
  onClose: () => void;
  onBooked: (booking: BookingDto) => void;
}

interface BookingFormValues {
  tickets: number;
}

export function BookingModal({ event, onClose, onBooked }: BookingModalProps) {
  const queryClient = useQueryClient();

  const schema = useMemo(
    () =>
      z.object({
        tickets: z
          .number({ message: 'Please enter a valid number of tickets' })
          .int('Ticket count must be a whole number')
          .min(1, 'Select at least 1 ticket')
          .max(event.seatsAvailable, `Only ${event.seatsAvailable} seats available`),
      }),
    [event.seatsAvailable],
  );

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { tickets: 1 },
  });

  const watchedTickets = useWatch({ control, name: 'tickets' });
  const safeTickets =
    typeof watchedTickets === 'number' && Number.isFinite(watchedTickets) && watchedTickets > 0
      ? watchedTickets
      : 0;
  const totalPrice = safeTickets * event.ticketPrice;

  const bookMutation = useMutation({
    mutationFn: (tickets: number) => bookingsApi.book(event.id, { tickets }),
    onSuccess: (booking) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MY_BOOKINGS });
      onBooked(booking);
    },
  });

  const adjustTickets = (delta: number) => {
    const next = Math.min(event.seatsAvailable, Math.max(1, (safeTickets || 1) + delta));
    setValue('tickets', next, { shouldValidate: true });
  };

  const onSubmit = (values: BookingFormValues) => {
    bookMutation.mutate(values.tickets);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-medium text-indigo-600">{event.eventCode}</span>
            <h2 id="booking-modal-title" className="text-xl font-bold text-slate-900">
              Book Tickets
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">{event.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg px-2 py-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
          <p className="font-medium text-slate-800">{event.venue}</p>
          <p className="mt-0.5">{formatDateTime(event.startsAt)}</p>
          <p className="mt-1 font-semibold text-indigo-700">
            {formatCurrency(event.ticketPrice)} per ticket · {event.seatsAvailable} available
          </p>
        </div>

        {bookMutation.isError && (
          <div className="mt-4">
            <AlertBanner variant="error" message={extractApiErrorMessage(bookMutation.error)} />
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
          <div>
            <label htmlFor="booking-tickets" className="block text-sm font-medium text-slate-700">
              Number of tickets
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustTickets(-1)}
                aria-label="Decrease tickets"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 text-lg font-semibold text-slate-700 hover:bg-slate-50"
              >
                −
              </button>
              <input
                id="booking-tickets"
                type="number"
                min={1}
                max={event.seatsAvailable}
                step={1}
                {...register('tickets', { valueAsNumber: true })}
                className="block h-10 w-full rounded-xl border border-slate-300 px-3.5 text-center text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="button"
                onClick={() => adjustTickets(1)}
                aria-label="Increase tickets"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 text-lg font-semibold text-slate-700 hover:bg-slate-50"
              >
                +
              </button>
            </div>
            {errors.tickets && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.tickets.message}</p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3">
            <span className="text-sm font-medium text-indigo-900">Total Price</span>
            <span className="text-xl font-bold text-indigo-700">{formatCurrency(totalPrice)}</span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={bookMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
