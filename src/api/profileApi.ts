/**
 * The signed-in user's own details. The user lives in `authSlice` (not the cache), so each answer
 * is put there with `setUser`.
 */
import { setUser } from '../store/authSlice';
import type { ApiResponse, User } from '../types';
import { baseApi } from './baseApi';

/** Multipart body with one picture, as `/auth/photo` and `/businesses/:id/logo` take it */
export function imageForm(image: File): FormData {
  const form = new FormData();
  form.append('image', image);
  return form;
}

type Started = { dispatch: (action: ReturnType<typeof setUser>) => unknown };

const keepUser = async (
  _arg: unknown,
  { dispatch, queryFulfilled }: Started & { queryFulfilled: Promise<{ data: User }> }
) => {
  try {
    dispatch(setUser((await queryFulfilled).data));
  } catch {
    // The caller shows the error
  }
};

const user = (response: ApiResponse<User>) => response.data;

export const profileApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    updateProfile: builder.mutation<User, { name?: string; phone?: string }>({
      query: body => ({ url: '/auth/profile', method: 'PATCH', body }),
      transformResponse: user,
      onQueryStarted: keepUser,
      // Team lists show the name
      invalidatesTags: ['Member'],
    }),
    setPhoto: builder.mutation<User, File>({
      query: image => ({ url: '/auth/photo', method: 'PUT', body: imageForm(image) }),
      transformResponse: user,
      onQueryStarted: keepUser,
    }),
    removePhoto: builder.mutation<User, void>({
      query: () => ({ url: '/auth/photo', method: 'DELETE' }),
      transformResponse: user,
      onQueryStarted: keepUser,
    }),
  }),
});

export const { useUpdateProfileMutation, useSetPhotoMutation, useRemovePhotoMutation } = profileApi;
