import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsApi } from '../api/events.api';
import { AuthProvider } from '../context/AuthContext';
import { AdminEventsPage } from '../pages/AdminEventsPage';
import { AUTH_STORAGE_KEY, USER_ROLES, type EventDto } from '../types/api';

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

const EXISTING_EVENT: EventDto = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  eventCode: 'CONF-2027',
  name: 'TypeScript Summit',
  venue: 'Grand Convention Hall',
  category: 'conference',
  startsAt: '2027-06-15T14:30:00.000Z',
  ticketPrice: 150,
  seatsAvailable: 100,
  createdAt: '2026-12-13T10:00:00.000Z',
};

function renderAdminPage() {
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      token: 'admin-jwt',
      user: {
        id: '99999999-9999-4999-8999-999999999999',
        name: 'System Admin',
        email: 'admin@eventsys.local',
        role: USER_ROLES.ADMIN,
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
          <AdminEventsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminEventsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('creates a new event and displays duplicate eventCode 409 errors cleanly', async () => {
    vi.mocked(eventsApi.search).mockResolvedValue([EXISTING_EVENT]);
    vi.mocked(eventsApi.create)
      .mockRejectedValueOnce(
        new AxiosError('Conflict', '409', undefined, undefined, {
          status: 409,
          statusText: 'Conflict',
          headers: {},
          config: { headers: new AxiosHeaders() },
          data: {
            error: {
              code: 'EVENT_CODE_ALREADY_EXISTS',
              message: 'An event with code "CONF-2027" already exists.',
            },
          },
        }),
      )
      .mockResolvedValueOnce({
        ...EXISTING_EVENT,
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        eventCode: 'ROCK-2027',
        name: 'Rock Arena Night',
      });

    renderAdminPage();

    await waitFor(() => {
      expect(screen.getByText('TypeScript Summit')).toBeInTheDocument();
    });

    fireEvent.input(screen.getByLabelText(/event code/i), { target: { value: 'CONF-2027' } });
    fireEvent.input(screen.getByLabelText(/event name/i), {
      target: { value: 'Rock Arena Night' },
    });
    fireEvent.input(screen.getByLabelText(/venue/i), { target: { value: 'Main Stadium' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'concert' } });
    fireEvent.input(screen.getByLabelText(/date & time/i), {
      target: { value: '2027-08-20T19:00' },
    });
    fireEvent.input(screen.getByLabelText(/ticket price/i), { target: { value: '95' } });
    fireEvent.input(screen.getByLabelText(/seats available/i), { target: { value: '250' } });

    fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'An event with code "CONF-2027" already exists.',
      );
    });

    fireEvent.input(screen.getByLabelText(/event code/i), { target: { value: 'ROCK-2027' } });
    fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(eventsApi.create).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('status')).toHaveTextContent(/created/i);
    });
  });

  it('edits an existing event, adds seats, and deletes an event', async () => {
    vi.mocked(eventsApi.search).mockResolvedValue([EXISTING_EVENT]);
    vi.mocked(eventsApi.update).mockResolvedValue({
      ...EXISTING_EVENT,
      venue: 'Updated Grand Hall',
    });
    vi.mocked(eventsApi.addSeats).mockResolvedValue({
      ...EXISTING_EVENT,
      seatsAvailable: 150,
    });
    vi.mocked(eventsApi.remove).mockResolvedValue(undefined);

    renderAdminPage();

    await waitFor(() => {
      expect(screen.getByText('TypeScript Summit')).toBeInTheDocument();
    });

    const row = screen.getByTestId(`admin-event-row-${EXISTING_EVENT.id}`);

    // Edit flow
    fireEvent.click(within(row).getByRole('button', { name: /edit/i }));
    fireEvent.input(screen.getByLabelText(/venue/i), { target: { value: 'Updated Grand Hall' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(eventsApi.update).toHaveBeenCalledWith(
        EXISTING_EVENT.id,
        expect.objectContaining({ venue: 'Updated Grand Hall' }),
      );
    });

    // Add seats flow
    fireEvent.click(within(row).getByRole('button', { name: /add seats/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/seats to add/i), { target: { value: '50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /confirm add seats/i }));

    await waitFor(() => {
      expect(eventsApi.addSeats).toHaveBeenCalledWith(EXISTING_EVENT.id, 50);
    });

    // Delete flow
    fireEvent.click(within(row).getByRole('button', { name: /delete/i }));
    await waitFor(() => {
      expect(eventsApi.remove).toHaveBeenCalledWith(EXISTING_EVENT.id);
    });
  });

  it('marks already-started events with a Past badge so admins know they are hidden from Upcoming Events', async () => {
    const pastEvent: EventDto = {
      ...EXISTING_EVENT,
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      eventCode: 'OLD-2020',
      name: 'Past Expo',
      startsAt: '2020-01-10T10:00:00.000Z',
    };
    vi.mocked(eventsApi.search).mockResolvedValue([EXISTING_EVENT, pastEvent]);

    renderAdminPage();

    await waitFor(() => {
      expect(screen.getByText('Past Expo')).toBeInTheDocument();
    });

    const upcomingRow = screen.getByTestId(`admin-event-row-${EXISTING_EVENT.id}`);
    const pastRow = screen.getByTestId(`admin-event-row-${pastEvent.id}`);

    expect(within(upcomingRow).queryByText(/^past$/i)).not.toBeInTheDocument();
    expect(within(pastRow).getByText(/^past$/i)).toBeInTheDocument();
  });
});
