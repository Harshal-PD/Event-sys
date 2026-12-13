import type { FormEvent } from 'react';
import { EVENT_CATEGORIES, type SearchEventsParams } from '../types/api';

interface EventSearchBarProps {
  filters: SearchEventsParams;
  onChange: (next: SearchEventsParams) => void;
  onApply: (event: FormEvent) => void;
  onReset: () => void;
}

const FILTER_INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

export function EventSearchBar({ filters, onChange, onApply, onReset }: EventSearchBarProps) {
  const updateField = <K extends keyof SearchEventsParams>(key: K, value: string) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <section
      aria-label="Search and filter events"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <form onSubmit={onApply} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="block text-xs font-semibold text-slate-600">
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              placeholder="Search by name..."
              value={filters.name ?? ''}
              onChange={(e) => updateField('name', e.target.value)}
              className={FILTER_INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold text-slate-600">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              placeholder="Search by venue..."
              value={filters.venue ?? ''}
              onChange={(e) => updateField('venue', e.target.value)}
              className={FILTER_INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-600">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category ?? ''}
              onChange={(e) => updateField('category', e.target.value)}
              className={FILTER_INPUT_CLASS}
            >
              <option value="">All categories</option>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-min-price"
                className="block text-xs font-semibold text-slate-600"
              >
                Min Price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                step="0.01"
                placeholder="0"
                value={filters.minPrice ?? ''}
                onChange={(e) => updateField('minPrice', e.target.value)}
                className={FILTER_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="block text-xs font-semibold text-slate-600"
              >
                Max Price ($)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min={0}
                step="0.01"
                placeholder="500"
                value={filters.maxPrice ?? ''}
                onChange={(e) => updateField('maxPrice', e.target.value)}
                className={FILTER_INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="filter-start-date"
                className="block text-xs font-semibold text-slate-600"
              >
                From Date
              </label>
              <input
                id="filter-start-date"
                type="date"
                value={filters.startDate ?? ''}
                onChange={(e) => updateField('startDate', e.target.value)}
                className={FILTER_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="filter-end-date"
                className="block text-xs font-semibold text-slate-600"
              >
                To Date
              </label>
              <input
                id="filter-end-date"
                type="date"
                value={filters.endDate ?? ''}
                onChange={(e) => updateField('endDate', e.target.value)}
                className={FILTER_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
