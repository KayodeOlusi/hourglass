import Endpoints from '@/services/endpoints';
import HttpClient from '@/services/http';
import type { ApiResponse, UpdateProfileBody, UserResponse } from '@/services/types';

// Account changes need a connection; profile and settings otherwise arrive through sync.
const UserRequests = {
  updateProfile: (body: UpdateProfileBody) => HttpClient.patch<UserResponse>(Endpoints.users.me, body),
  deleteAccount: () => HttpClient.delete<ApiResponse>(Endpoints.users.me),
};

export { UserRequests };
