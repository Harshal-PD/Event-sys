import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingsApi } from '../api/bookings.api';
import { AuthProvider } from '../context/AuthContext';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import { AUTH_STORAGE_KEY, BOOKING_STATUSES, USER_ROLES, type BookingDto } from '../types/api';

vi.mock('../api/bookings.api', () => ({
  bookingsApi: {
    book: vi.fn(),
    listMine: vi.fn(),
    cancel: vi.fn(),
  },
}));

const CANCELLABLE_BOOKING: BookingDto = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '99999999-9999-4999-8999-999999999999',
  eventId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  tickets: 2,
  totalPrice: 120,
  bookedAt: '2026-12-13T10:00:00.000Z',
  status: BOOKING_STATUSES.CONFIRMED,
  cancelledAt: null,
  event: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    eventCode: 'JAZZ-2099',
    name: 'Midnight Jazz Live',
    venue: 'Blue Note Hall',
    category: 'concert',
    startsAt: '2099-05-10T20:00:00.000Z',
    ticketPrice: 60,
  },
};

const ALREADY_CANCELLED_BOOKING: BookingDto = {
  id: '22222222-2222-4222-8222-222222222222',
  userId: '99999999-9999-4999-8999-999999999999',
  eventId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  tickets: 1,
  totalPrice: 80,
  bookedAt: '2026-12-12T10:00:00.000Z',
  status: BOOKING_STATUSES.CANCELLED,
  cancelledAt: '2026-12-12T15:00:00.000Z',
  event: {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    eventCode: 'TECH-2099',
    name: 'Cloud Summit',
    venue: 'Metro Center',
    category: 'conference',
    startsAt: '2099-06-01T09:00:00.000Z',
    ticketPrice: 80,
  },
};

const PAST_EVENT_BOOKING: BookingDto = {
  id: '33333333-3333-4333-8333-333333333333',
  userId: '99999999-9999-4999-8999-999999999999',
  eventId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  tickets: 3,
  totalPrice: 90,
  bookedAt: '2020-01-01T10:00:00.000Z',
  status: BOOKING_STATUSES.CONFIRMED,
  cancelledAt: null,
  event: {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    eventCode: 'PAST-2020',
    name: 'Historic Concert',
    venue: 'Old Amphitheatre',
    category: 'concert',
    startsAt: '2020-01-15T19:00:00.000Z',
    ticketPrice: 30,
  },
};

function renderBookingsPage() {
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      token: 'user-jwt',
      user: {
        id: '99999999-9999-4999-8999-999999999999',
        name: 'Alice',
        email: 'alice@example.com',
        role: USER_ROLES.USER,
        createdAt: '2026-12-13T10:00:00.000Z',
      },
    }),
  );

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <MyBookingsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('MyBookingsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('lists bookings and shows Cancel button only on upcoming confirmed bookings', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue([
      CANCELLABLE_BOOKING,
      ALREADY_CANCELLED_BOOKING,
      PAST_EVENT_BOOKING,
    ]);

    renderBookingsPage();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    const cancellableCard = screen.getByTestId(`booking-card-${CANCELLABLE_BOOKING.id}`);
    const cancelledCard = screen.getByTestId(`booking-card-${ALREADY_CANCELLED_BOOKING.id}`);
    const pastCard = screen.getByTestId(`booking-card-${PAST_EVENT_BOOKING.id}`);

    expect(within(cancellableCard).getByText('$120.00')).toBeInTheDocument();
    expect(within(cancellableCard).getByRole('button', { name: /cancel booking/i })).toBeEnabled();

    expect(
      within(cancelledCard).queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
    expect(
      within(pastCard).queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it('cancels a booking when clicking Cancel Booking and displays confirmation', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue([CANCELLABLE_BOOKING]);
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      ...CANCELLABLE_BOOKING,
      status: BOOKING_STATUSES.CANCELLED,
      cancelledAt: '2026-12-13T18:00:00.000Z',
    });

    renderBookingsPage();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));

    await waitFor(() => {
      expect(bookingsApi.cancel).toHaveBeenCalledWith(CANCELLABLE_BOOKING.id);
      expect(screen.getByRole('status')).toHaveTextContent(/cancelled/i);
    });
  });

  it('surfaces backend error alert when cancellation fails', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue([CANCELLABLE_BOOKING]);
    vi.mocked(bookingsApi.cancel).mockRejectedValue(
      new AxiosError('Conflict', '409', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          error: {
            code: 'BOOKING_ALREADY_CANCELLED',
            message: 'Booking has already been cancelled.',
          },
        },
      }),
    );

    renderBookingsPage();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Booking has already been cancelled.');
    });
  });
});
