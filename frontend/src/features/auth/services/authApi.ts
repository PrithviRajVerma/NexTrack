import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from '@/services/api/endpoints';
import { LoginCredentials, RegisterCredentials, AuthUserResponse } from '../types/auth.types';
import { UserProfile } from '@/types/global';

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<AuthUserResponse> => {
    const res = await apiClient.post<AuthUserResponse>(ENDPOINTS.AUTH.LOGIN, credentials);
    return res.data;
  },

  register: async (credentials: RegisterCredentials): Promise<AuthUserResponse> => {
    const res = await apiClient.post<AuthUserResponse>(ENDPOINTS.AUTH.REGISTER, credentials);
    return res.data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post(ENDPOINTS.AUTH.LOGOUT);
  },

  refreshToken: async (): Promise<AuthUserResponse> => {
    const res = await apiClient.post<AuthUserResponse>(ENDPOINTS.AUTH.REFRESH);
    return res.data;
  },

  uploadAvatar: async (file: File): Promise<UserProfile> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<UserProfile>(ENDPOINTS.USERS.AVATAR, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },
};
