/**
 * Site-to-site transfers: a linked return and delivery, changed together
 * (docs/features/site-transfer-ui.md).
 */
import { baseApi } from './baseApi';
import { gatedTags, unwrapGated, withGate } from './changeGate';
import type {
  ApiResponse,
  ChallanTransfer,
  CreateTransferInput,
  DryRunResult,
  GateArgs,
  UpdateTransferInput,
} from '../types';

type One = { businessId: string; transferId: string };
type Result = ChallanTransfer | DryRunResult;

const url = ({ businessId, transferId }: One, action = '') =>
  `/businesses/${businessId}/challans/transfers/${transferId}${action}`;

/** Same data as a challan change, on both sites ('Challan' covers both halves' pages). */
const tags = gatedTags(() => [
  'Challan',
  'Agreement',
  'Party',
  'Bill',
  'BillNote',
  'Inventory',
  'AuditLog',
  'Dashboard',
]);

export const transferApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getTransfer: builder.query<ChallanTransfer, One>({
      query: arg => url(arg),
      transformResponse: (response: ApiResponse<ChallanTransfer>) => response.data,
      providesTags: ['Challan'],
    }),

    createTransfer: builder.mutation<
      Result,
      { businessId: string; data: CreateTransferInput } & GateArgs
    >({
      query: ({ businessId, data, ...gate }) => ({
        url: `/businesses/${businessId}/challans/transfers`,
        method: 'POST',
        ...withGate(gate, data),
      }),
      transformResponse: unwrapGated<ChallanTransfer>,
      invalidatesTags: tags,
    }),

    updateTransfer: builder.mutation<Result, One & { data: UpdateTransferInput } & GateArgs>({
      query: ({ businessId, transferId, data, ...gate }) => ({
        url: url({ businessId, transferId }),
        method: 'PUT',
        ...withGate(gate, data),
      }),
      transformResponse: unwrapGated<ChallanTransfer>,
      invalidatesTags: tags,
    }),

    confirmTransfer: builder.mutation<Result, One & { confirmedBy: string } & GateArgs>({
      query: ({ businessId, transferId, confirmedBy, ...gate }) => ({
        url: url({ businessId, transferId }, '/confirm'),
        method: 'POST',
        ...withGate(gate, { confirmedBy }),
      }),
      transformResponse: unwrapGated<ChallanTransfer>,
      invalidatesTags: tags,
    }),

    cancelTransfer: builder.mutation<Result, One & GateArgs>({
      query: ({ businessId, transferId, ...gate }) => ({
        url: url({ businessId, transferId }, '/cancel'),
        method: 'POST',
        ...withGate(gate),
      }),
      transformResponse: unwrapGated<ChallanTransfer>,
      invalidatesTags: tags,
    }),

    deleteTransfer: builder.mutation<void, One>({
      query: arg => ({ url: url(arg), method: 'DELETE' }),
      invalidatesTags: ['Challan', 'AuditLog', 'Dashboard'],
    }),
  }),
});

export const {
  useGetTransferQuery,
  useCreateTransferMutation,
  useUpdateTransferMutation,
  useConfirmTransferMutation,
  useCancelTransferMutation,
  useDeleteTransferMutation,
} = transferApi;
