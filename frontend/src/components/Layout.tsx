import { useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContextValue';

function navLinkClasses(isActive: boolean): string {
  return [
    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive
      ? 'bg-indigo-600 text-white shadow-sm'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  ].join(' ');
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const handleLogout = () => {
    // Clear cached user-specific queries so switching accounts never flashes stale data.
    queryClient.clear();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
                SP
              </span>
              <div>
                <span className="block text-base font-bold tracking-tight text-slate-900">
                  StagePass
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  Event Ticket Booking
                </span>
              </div>
            </Link>

            <nav aria-label="Main navigation" className="flex items-center gap-1.5">
              <NavLink to="/" end className={({ isActive }) => navLinkClasses(isActive)}>
                Events
              </NavLink>
              <NavLink to="/bookings" className={({ isActive }) => navLinkClasses(isActive)}>
                My Bookings
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin/events" className={({ isActive }) => navLinkClasses(isActive)}>
                  Admin Events
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold text-slate-800">{user.name}</p>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
            )}
            <span
              className={[
                'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize',
                isAdmin ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700',
              ].join(' ')}
            >
              {isAdmin ? 'Admin' : 'Member'}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
