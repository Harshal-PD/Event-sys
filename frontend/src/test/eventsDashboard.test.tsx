import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingsApi } from '../api/bookings.api';
import { eventsApi } from '../api/events.api';
import { AuthProvider } from '../context/AuthContext';
import { EventsDashboardPage } from '../pages/EventsDashboardPage';
import { AUTH_STORAGE_KEY, BOOKING_STATUSES, USER_ROLES, type EventDto } from '../types/api';

vi.mock('../api/events.api', () => ({
  eventsApi: {
    listUpcoming: vi.fn(),
    search: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    addSeats: vi.fn(),
  },
}));

vi.mock('../api/bookings.api', () => ({
  bookingsApi: {
    book: vi.fn(),
    listMine: vi.fn(),
    cancel: vi.fn(),
  },
}));

const AVAILABLE_EVENT: EventDto = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  eventCode: 'JAZZ-2027',
  name: 'Midnight Jazz Live',
  venue: 'Blue Note Hall',
  category: 'concert',
  startsAt: '2099-05-10T20:00:00.000Z',
  ticketPrice: 50,
  seatsAvailable: 12,
  createdAt: '2026-12-13T10:00:00.000Z',
};

const SOLD_OUT_EVENT: EventDto = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  eventCode: 'SOLD-2027',
  name: 'Championship Finals',
  venue: 'City Arena',
  category: 'sports',
  startsAt: '2099-06-15T19:00:00.000Z',
  ticketPrice: 120,
  seatsAvailable: 0,
  createdAt: '2026-12-13T10:00:00.000Z',
};

const PAST_EVENT: EventDto = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  eventCode: 'PAST-2020',
  name: 'Vintage Summit',
  venue: 'Old Expo Center',
  category: 'conference',
  startsAt: '2020-01-10T09:00:00.000Z',
  ticketPrice: 80,
  seatsAvailable: 25,
  createdAt: '2020-01-01T10:00:00.000Z',
};

function renderDashboard() {
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      token: 'user-token',
      user: {
        id: '11111111-1111-4111-8111-111111111111',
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
          <EventsDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('EventsDashboardPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('displays upcoming events and disables Book buttons for sold-out or already-started events', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue([
      AVAILABLE_EVENT,
      SOLD_OUT_EVENT,
      PAST_EVENT,
    ]);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    const availableCard = screen.getByTestId(`event-card-${AVAILABLE_EVENT.id}`);
    const soldOutCard = screen.getByTestId(`event-card-${SOLD_OUT_EVENT.id}`);
    const pastCard = screen.getByTestId(`event-card-${PAST_EVENT.id}`);

    expect(within(availableCard).getByRole('button', { name: /book/i })).toBeEnabled();
    expect(within(soldOutCard).getByRole('button', { name: /sold out/i })).toBeDisabled();
    expect(within(pastCard).getByRole('button', { name: /started/i })).toBeDisabled();
  });

  it('searches and filters events via eventsApi.search and resets back to upcoming events', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue([AVAILABLE_EVENT, SOLD_OUT_EVENT]);
    vi.mocked(eventsApi.search).mockResolvedValue([AVAILABLE_EVENT]);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Championship Finals')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Jazz' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'concert' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(eventsApi.search).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Jazz',
          category: 'concert',
          maxPrice: '100',
        }),
      );
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
      expect(screen.queryByText('Championship Finals')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /reset/i }));
    await waitFor(() => {
      expect(screen.getByText('Championship Finals')).toBeInTheDocument();
    });
  });

  it('opens the booking modal, previews live total price, books tickets, and shows confirmation', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue([AVAILABLE_EVENT]);
    vi.mocked(bookingsApi.book).mockResolvedValue({
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      userId: '11111111-1111-4111-8111-111111111111',
      eventId: AVAILABLE_EVENT.id,
      tickets: 3,
      totalPrice: 150,
      bookedAt: '2026-12-13T12:00:00.000Z',
      status: BOOKING_STATUSES.CONFIRMED,
      cancelledAt: null,
      event: {
        id: AVAILABLE_EVENT.id,
        eventCode: AVAILABLE_EVENT.eventCode,
        name: AVAILABLE_EVENT.name,
        venue: AVAILABLE_EVENT.venue,
        category: AVAILABLE_EVENT.category,
        startsAt: AVAILABLE_EVENT.startsAt,
        ticketPrice: AVAILABLE_EVENT.ticketPrice,
      },
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    const card = screen.getByTestId(`event-card-${AVAILABLE_EVENT.id}`);
    fireEvent.click(within(card).getByRole('button', { name: /book/i }));

    const dialog = screen.getByRole('dialog');
    const ticketInput = within(dialog).getByLabelText(/number of tickets/i);
    fireEvent.change(ticketInput, { target: { value: '3' } });

    expect(within(dialog).getByText('$150.00')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(bookingsApi.book).toHaveBeenCalledWith(AVAILABLE_EVENT.id, { tickets: 3 });
    });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/booked 3 tickets/i);
    });
  });

  it('displays API error feedback inside the booking modal when booking is rejected', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue([AVAILABLE_EVENT]);
    vi.mocked(bookingsApi.book).mockRejectedValue(
      new AxiosError('Conflict', '409', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          error: {
            code: 'INSUFFICIENT_SEATS',
            message: 'Not enough seats available for this event.',
          },
        },
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz Live')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /book/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Not enough seats available for this event.',
      );
    });
  });
});
