import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth.api';
import { extractApiErrorMessage } from '../api/client';
import { Layout } from '../components/Layout';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { USER_ROLES } from '../types/api';

vi.mock('../api/auth.api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
  },
}));

function renderWithProviders(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<div>Events Dashboard</div>} />
              <Route path="/bookings" element={<div>My Bookings View</div>} />
            </Route>
            <Route element={<ProtectedRoute requireAdmin />}>
              <Route path="/admin/events" element={<div>Admin Events Console</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

function makeAxiosError(status: number, code: string, message: string): AxiosError {
  return new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    statusText: 'Error',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { code, message } },
  });
}

describe('extractApiErrorMessage', () => {
  it('extracts the structured { error: { code, message } } message from Axios errors', () => {
    const err = makeAxiosError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    expect(extractApiErrorMessage(err)).toBe('Invalid email or password.');
  });

  it('returns a safe fallback for non-API errors', () => {
    expect(extractApiErrorMessage(new Error('Network down'))).toBe('Network down');
    expect(extractApiErrorMessage('unknown')).toBe('Something went wrong. Please try again.');
  });
});

describe('Auth Forms & Protected Routing', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('redirects unauthenticated users from protected routes to /login', () => {
    renderWithProviders('/bookings');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('validates LoginPage inputs with Zod, submits valid credentials, and redirects to dashboard', async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      token: 'jwt-token-123',
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Alice',
        email: 'alice@example.com',
        role: USER_ROLES.USER,
        createdAt: '2026-12-13T10:00:00.000Z',
      },
    });

    renderWithProviders('/login');

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => {
      expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    });
    expect(authApi.login).not.toHaveBeenCalled();

    fireEvent.input(screen.getByLabelText(/email/i), { target: { value: 'alice@example.com' } });
    fireEvent.input(screen.getByLabelText(/password/i), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Events Dashboard')).toBeInTheDocument();
    });
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'Password123!',
    });
  });

  it('shows structured backend error message when login fails', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      makeAxiosError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'),
    );

    renderWithProviders('/login');

    fireEvent.input(screen.getByLabelText(/email/i), { target: { value: 'alice@example.com' } });
    fireEvent.input(screen.getByLabelText(/password/i), { target: { value: 'WrongPass!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    });
  });

  it('validates RegisterPage fields and submits registration without any role field', async () => {
    vi.mocked(authApi.register).mockResolvedValue({
      token: 'jwt-new-user',
      user: {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Bob Builder',
        email: 'bob@example.com',
        role: USER_ROLES.USER,
        createdAt: '2026-12-13T10:00:00.000Z',
      },
    });

    renderWithProviders('/register');

    fireEvent.input(screen.getByLabelText(/full name/i), { target: { value: 'Bob Builder' } });
    fireEvent.input(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
    fireEvent.input(screen.getByLabelText(/password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    });
    expect(authApi.register).not.toHaveBeenCalled();

    fireEvent.input(screen.getByLabelText(/password/i), { target: { value: 'SecurePass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText('Events Dashboard')).toBeInTheDocument();
    });
    expect(authApi.register).toHaveBeenCalledWith({
      name: 'Bob Builder',
      email: 'bob@example.com',
      password: 'SecurePass123!',
    });
  });

  it('blocks non-admin authenticated users from /admin/events', () => {
    localStorage.setItem(
      'event_sys_auth',
      JSON.stringify({
        token: 'user-jwt',
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Regular User',
          email: 'user@example.com',
          role: USER_ROLES.USER,
          createdAt: '2026-12-13T10:00:00.000Z',
        },
      }),
    );

    renderWithProviders('/admin/events');

    expect(screen.getByText('Events Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Admin Events Console')).not.toBeInTheDocument();
  });

  it('clears both auth storage and TanStack Query cache on Sign Out', async () => {
    localStorage.setItem(
      'event_sys_auth',
      JSON.stringify({
        token: 'user-jwt',
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Regular User',
          email: 'user@example.com',
          role: USER_ROLES.USER,
          createdAt: '2026-12-13T10:00:00.000Z',
        },
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(['bookings', 'me'], [{ id: 'stale-booking' }]);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route element={<Layout />}>
                <Route path="/" element={<div>Dashboard</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(localStorage.getItem('event_sys_auth')).toBeNull();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
  });
});
