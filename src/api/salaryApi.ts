/**
 * Salary API: an employee month (Paid / Part paid / Due) and its salary payments
 * (backend docs/features/transactions.md, "Salary").
 */
import { baseApi } from './baseApi';
import type {
  ApiResponse,
  Payment,
  PaySalaryInput,
  SalaryMonth,
  UpdateSalaryPaymentInput,
} from '../types';

type EmployeeArgs = { businessId: string; employeeId: string };

export const salaryApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getSalaryMonth: builder.query<SalaryMonth, EmployeeArgs & { month: string }>({
      query: ({ businessId, employeeId, month }) =>
        `/businesses/${businessId}/employees/${employeeId}/salary?month=${month}`,
      transformResponse: (response: ApiResponse<SalaryMonth>) => response.data,
      // Attendance or rate edits change what was earned; any payment change, what was paid
      providesTags: (_r, _e, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
        { type: 'Employee' as const, id: employeeId },
        'Payment',
      ],
    }),

    paySalary: builder.mutation<Payment, EmployeeArgs & { data: PaySalaryInput }>({
      query: ({ businessId, employeeId, data }) => ({
        url: `/businesses/${businessId}/employees/${employeeId}/salary/payments`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: ['Payment', 'Account', 'Dashboard', 'AuditLog'],
    }),

    updateSalaryPayment: builder.mutation<
      Payment,
      EmployeeArgs & { paymentId: string; data: UpdateSalaryPaymentInput }
    >({
      query: ({ businessId, employeeId, paymentId, data }) => ({
        url: `/businesses/${businessId}/employees/${employeeId}/salary/payments/${paymentId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: (_r, _e, { paymentId }) => [
        { type: 'Payment', id: paymentId },
        'Payment',
        'Account',
        'Dashboard',
        'AuditLog',
      ],
    }),
  }),
});

export const { useGetSalaryMonthQuery, usePaySalaryMutation, useUpdateSalaryPaymentMutation } =
  salaryApi;
