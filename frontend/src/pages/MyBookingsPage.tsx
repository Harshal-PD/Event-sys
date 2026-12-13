import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/bookings.api';
import { extractApiErrorMessage } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { CategoryBadge } from '../components/CategoryBadge';
import { QUERY_KEYS } from '../constants/queryKeys';
import { BOOKING_STATUSES, type BookingDto } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/formatters';

function canCancelBooking(booking: BookingDto): boolean {
  return booking.status === BOOKING_STATUSES.CONFIRMED && !isEventStarted(booking.event.startsAt);
}

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: QUERY_KEYS.MY_BOOKINGS,
    queryFn: () => bookingsApi.listMine(),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: (cancelled) => {
      setErrorMessage(null);
      setStatusMessage(
        `Booking for "${cancelled.event.name}" was cancelled and ${cancelled.tickets} seat${cancelled.tickets === 1 ? '' : 's'} returned.`,
      );
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MY_BOOKINGS });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
    },
    onError: (error) => {
      setStatusMessage(null);
      setErrorMessage(extractApiErrorMessage(error));
    },
  });

  const bookings = bookingsQuery.data ?? [];
  const confirmedCount = bookings.filter((b) => b.status === BOOKING_STATUSES.CONFIRMED).length;
  const cancelledCount = bookings.filter((b) => b.status === BOOKING_STATUSES.CANCELLED).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">My Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your confirmed reservations, locked-in prices, and cancellations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-center shadow-2xs">
            <span className="block text-xs text-slate-400">Confirmed</span>
            <span className="text-lg font-bold text-emerald-700">{confirmedCount}</span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-center shadow-2xs">
            <span className="block text-xs text-slate-400">Cancelled</span>
            <span className="text-lg font-bold text-slate-500">{cancelledCount}</span>
          </div>
        </div>
      </div>

      {statusMessage && <AlertBanner variant="success" message={statusMessage} />}
      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {bookingsQuery.isError && (
        <AlertBanner variant="error" message={extractApiErrorMessage(bookingsQuery.error)} />
      )}

      {bookingsQuery.isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }, (_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-slate-100/80"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-lg font-semibold text-slate-800">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming events and reserve your first seats.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const cancellable = canCancelBooking(booking);
            const isCancelled = booking.status === BOOKING_STATUSES.CANCELLED;
            const started = isEventStarted(booking.event.startsAt);

            return (
              <article
                key={booking.id}
                data-testid={`booking-card-${booking.id}`}
                className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={booking.event.category} />
                    <span className="font-mono text-xs text-slate-400">
                      {booking.event.eventCode}
                    </span>
                    <span
                      className={[
                        'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize',
                        isCancelled ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700',
                      ].join(' ')}
                    >
                      {booking.status}
                    </span>
                    {!isCancelled && started && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        Event started
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">{booking.event.name}</h2>

                  <p className="text-sm text-slate-600">
                    {booking.event.venue} · {formatDateTime(booking.event.startsAt)}
                  </p>

                  <p className="text-xs text-slate-400">
                    Booked {formatDateTime(booking.bookedAt)}
                    {booking.cancelledAt
                      ? ` · Cancelled ${formatDateTime(booking.cancelledAt)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-400">
                      {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'}
                    </p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(booking.totalPrice)}
                    </p>
                  </div>

                  {cancellable && (
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(booking.id)}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
