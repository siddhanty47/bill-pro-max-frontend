import { Button } from '../ui';

interface ExportCsvButtonProps {
  count: number;
  onExport: () => void;
  /** A figure the file needs is still loading */
  loading?: boolean;
}

/** `Export {n} to CSV`: hands the selected rows to `onExport`; disabled with none selected. */
export function ExportCsvButton({ count, onExport, loading }: ExportCsvButtonProps) {
  return (
    <Button disabled={count === 0} loading={loading} onClick={onExport}>
      Export {count} to CSV
    </Button>
  );
}
