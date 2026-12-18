/**
 * Security deposit API: a party's deposit entries and per-site summary, record received /
 * refunded, adjust against dues (creates a payment), edit and delete.
 */
import { baseApi } from './baseApi';
import type {
  AdjustDepositInput,
  ApiResponse,
  Deposit,
  PartyDeposits,
  Payment,
  RecordDepositInput,
  UpdateDepositInput,
} from '../types';

interface PartyArgs {
  businessId: string;
  partyId: string;
}

const base = ({ businessId, partyId }: PartyArgs): string =>
  `/businesses/${businessId}/parties/${partyId}/deposits`;

/** Adjusting, editing or deleting can move a payment, so dues and payments refresh too */
const MONEY_TAGS = [
  'Deposit',
  'Payment',
  'Bill',
  'Party',
  'AuditLog',
  'Dashboard',
  'YearClose',
] as const;

export const depositApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getPartyDeposits: builder.query<PartyDeposits, PartyArgs>({
      query: args => base(args),
      transformResponse: (response: ApiResponse<PartyDeposits>) => response.data,
      providesTags: (_r, _e, { partyId }) => [{ type: 'Deposit', id: partyId }, 'Deposit'],
    }),

    recordDeposit: builder.mutation<Deposit, PartyArgs & { data: RecordDepositInput }>({
      query: ({ data, ...args }) => ({ url: base(args), method: 'POST', body: data }),
      transformResponse: (response: ApiResponse<Deposit>) => response.data,
      invalidatesTags: ['Deposit', 'AuditLog', 'Dashboard'],
    }),

    adjustDeposit: builder.mutation<
      { deposit: Deposit; payment: Payment },
      PartyArgs & { data: AdjustDepositInput }
    >({
      query: ({ data, ...args }) => ({ url: `${base(args)}/adjust`, method: 'POST', body: data }),
      transformResponse: (response: ApiResponse<{ deposit: Deposit; payment: Payment }>) =>
        response.data,
      invalidatesTags: [...MONEY_TAGS],
    }),

    updateDeposit: builder.mutation<
      Deposit,
      PartyArgs & { depositId: string; data: UpdateDepositInput }
    >({
      query: ({ depositId, data, ...args }) => ({
        url: `${base(args)}/${depositId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Deposit>) => response.data,
      invalidatesTags: [...MONEY_TAGS],
    }),

    deleteDeposit: builder.mutation<void, PartyArgs & { depositId: string }>({
      query: ({ depositId, ...args }) => ({ url: `${base(args)}/${depositId}`, method: 'DELETE' }),
      invalidatesTags: [...MONEY_TAGS],
    }),
  }),
});

export const {
  useGetPartyDepositsQuery,
  useRecordDepositMutation,
  useAdjustDepositMutation,
  useUpdateDepositMutation,
  useDeleteDepositMutation,
} = depositApi;
