import type { AuthResponseDto } from '../types/api';
import { apiClient } from './client';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export const authApi = {
  async login(payload: LoginRequest): Promise<AuthResponseDto> {
    const { data } = await apiClient.post<AuthResponseDto>('/auth/login', payload);
    return data;
  },

  async register(payload: RegisterRequest): Promise<AuthResponseDto> {
    const { data } = await apiClient.post<AuthResponseDto>('/auth/register', payload);
    return data;
  },
};
