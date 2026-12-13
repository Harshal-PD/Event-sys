import type { BookingDto } from '../types/api';
import { apiClient } from './client';

export interface BookTicketsRequest {
  tickets: number;
}

export const bookingsApi = {
  async book(eventId: string, payload: BookTicketsRequest): Promise<BookingDto> {
    const { data } = await apiClient.post<{ booking: BookingDto }>(
      `/events/${eventId}/book`,
      payload,
    );
    return data.booking;
  },

  async listMine(): Promise<BookingDto[]> {
    const { data } = await apiClient.get<{ bookings: BookingDto[] }>('/bookings/me');
    return data.bookings;
  },

  async cancel(bookingId: string): Promise<BookingDto> {
    const { data } = await apiClient.post<{ booking: BookingDto }>(`/bookings/${bookingId}/cancel`);
    return data.booking;
  },
};
