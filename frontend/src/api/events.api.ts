import type {
  CreateEventPayload,
  EventDto,
  SearchEventsParams,
  UpdateEventPayload,
} from '../types/api';
import { apiClient } from './client';

function cleanSearchParams(params: SearchEventsParams): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && value.trim().length > 0) {
      cleaned[key] = value.trim();
    }
  }
  return cleaned;
}

export const eventsApi = {
  async listUpcoming(): Promise<EventDto[]> {
    const { data } = await apiClient.get<{ events: EventDto[] }>('/events');
    return data.events;
  },

  async search(params: SearchEventsParams): Promise<EventDto[]> {
    const { data } = await apiClient.get<{ events: EventDto[] }>('/events/search', {
      params: cleanSearchParams(params),
    });
    return data.events;
  },

  async create(payload: CreateEventPayload): Promise<EventDto> {
    const { data } = await apiClient.post<{ event: EventDto }>('/events', payload);
    return data.event;
  },

  async update(id: string, payload: UpdateEventPayload): Promise<EventDto> {
    const { data } = await apiClient.put<{ event: EventDto }>(`/events/${id}`, payload);
    return data.event;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/events/${id}`);
  },

  async addSeats(id: string, seats: number): Promise<EventDto> {
    const { data } = await apiClient.post<{ event: EventDto }>(`/events/${id}/add-seats`, {
      seats,
    });
    return data.event;
  },
};
