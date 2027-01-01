/** Parties and items from an Excel or CSV file (backend `docs/features/import.md`). */
import { baseApi } from './baseApi';
import type {
  AddImportInput,
  ApiResponse,
  ImportCheck,
  ImportKind,
  ImportResult,
  ImportRowsInput,
  ImportSummary,
  ImportTable,
  ImportUndone,
} from '../types';

type Of = { businessId: string; kind: ImportKind };
const url = ({ businessId, kind }: Of, path = '') =>
  `/businesses/${businessId}/imports/${kind}${path}`;
const changed = (_r: unknown, _e: unknown, { kind }: Of) =>
  [
    kind === 'parties' ? 'Party' : 'Inventory',
    'Import',
    'AuditLog',
    'SearchIndex',
    'Dashboard',
  ] as const;

export const importApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** The file as a table. Stores nothing. */
    readImport: builder.mutation<ImportTable, Of & { file: File; sheet?: string }>({
      query: ({ file, sheet, ...of }) => {
        const body = new FormData();
        if (sheet) body.append('sheet', sheet);
        body.append('file', file);
        return { url: url(of, '/read'), method: 'POST', body };
      },
      transformResponse: (r: ApiResponse<ImportTable>) => r.data,
    }),

    /** What adding these rows would do. Stores nothing. */
    checkImport: builder.mutation<ImportCheck, Of & { input: ImportRowsInput }>({
      query: ({ input, ...of }) => ({ url: url(of, '/check'), method: 'POST', body: input }),
      transformResponse: (r: ApiResponse<ImportCheck>) => r.data,
    }),

    addImport: builder.mutation<ImportResult, Of & { input: AddImportInput }>({
      query: ({ input, ...of }) => ({ url: url(of), method: 'POST', body: input }),
      transformResponse: (r: ApiResponse<ImportResult>) => r.data,
      invalidatesTags: changed,
    }),

    getImports: builder.query<ImportSummary[], Of>({
      query: of => url(of),
      transformResponse: (r: ApiResponse<ImportSummary[]>) => r.data,
      providesTags: ['Import'],
    }),

    undoImport: builder.mutation<ImportUndone, Of & { importId: string }>({
      query: ({ importId, ...of }) => ({ url: url(of, `/${importId}/undo`), method: 'POST' }),
      transformResponse: (r: ApiResponse<ImportUndone>) => r.data,
      invalidatesTags: changed,
    }),
  }),
});

export const {
  useReadImportMutation,
  useCheckImportMutation,
  useAddImportMutation,
  useGetImportsQuery,
  useUndoImportMutation,
} = importApi;
