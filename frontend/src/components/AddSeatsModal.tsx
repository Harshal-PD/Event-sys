import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { extractApiErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { QUERY_KEYS } from '../constants/queryKeys';
import type { EventDto } from '../types/api';
import { addSeatsFormSchema, type AddSeatsFormValues } from '../validators/eventSchemas';
import { AlertBanner } from './AlertBanner';

interface AddSeatsModalProps {
  event: EventDto;
  onClose: () => void;
  onAdded: (updatedEvent: EventDto, seatsAdded: number) => void;
}

export function AddSeatsModal({ event, onClose, onAdded }: AddSeatsModalProps) {
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddSeatsFormValues>({
    resolver: zodResolver(addSeatsFormSchema),
    defaultValues: { seats: 10 },
  });

  const addSeatsMutation = useMutation({
    mutationFn: (seats: number) => eventsApi.addSeats(event.id, seats),
    onSuccess: (updated, seats) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EVENTS });
      onAdded(updated, seats);
    },
  });

  const onSubmit = (values: AddSeatsFormValues) => {
    addSeatsMutation.mutate(values.seats);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-seats-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-medium text-indigo-600">{event.eventCode}</span>
            <h2 id="add-seats-modal-title" className="text-xl font-bold text-slate-900">
              Add Seats
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {event.name} · currently {event.seatsAvailable} available
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add seats dialog"
            className="rounded-lg px-2 py-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        {addSeatsMutation.isError && (
          <div className="mt-4">
            <AlertBanner variant="error" message={extractApiErrorMessage(addSeatsMutation.error)} />
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
          <div>
            <label htmlFor="add-seats-input" className="block text-sm font-medium text-slate-700">
              Seats to add
            </label>
            <input
              id="add-seats-input"
              type="number"
              min={1}
              step={1}
              {...register('seats', { valueAsNumber: true })}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.seats && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.seats.message}</p>
            )}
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
              disabled={addSeatsMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {addSeatsMutation.isPending ? 'Adding...' : 'Confirm Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
