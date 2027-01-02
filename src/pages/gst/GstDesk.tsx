/**
 * @file Home of the CA (role `viewer`): pick a month, download its GST papers, open the records
 * behind them. Everything is read-only; the papers are the normal reports (`reports/registry`).
 */
import { useState } from 'react';
import { useGetPurchasesPageQuery } from '../../api/purchaseApi';
import { useLazyDownloadReportQuery } from '../../api/reportApi';
import { getErrorMessage } from '../../api/baseApi';
import { BusinessCard, BusinessTitleMenu } from '../../components/shell/BusinessSwitch';
import { Button, Card, Field, PageHeader, Select, TextLink, useToast } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { reportUrl } from '../../reports/params';
import { reportUi } from '../../reports/registry';
import type { ReportFileFormat, ReportParams, ReportType } from '../../types';
import { formatMoney } from '../../utils/format';
import { monthEnd, monthLabel, monthOptions } from '../bills/notBilled/notBilledFormat';
import styles from './GstDesk.module.css';

/** The papers a filing needs, in the order they are used */
const PAPERS: { type: ReportType; what: string }[] = [
  { type: 'sales-register', what: 'Every bill and note with its GST' },
  { type: 'collections-register', what: 'Money received from parties' },
  { type: 'challan-register', what: 'Deliveries and returns' },
];
const FORMATS: { format: ReportFileFormat; label: string }[] = [
  { format: 'xlsx', label: 'Excel' },
  { format: 'pdf', label: 'PDF' },
];

export function GstDesk({ businessId }: { businessId: string }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const toast = useToast();
  const { currentBusiness } = useCurrentBusiness();
  const options = monthOptions();
  const [month, setMonth] = useState(options[0].value);
  const params: ReportParams = { from: `${month}-01`, to: monthEnd(month) };
  const purchases = useGetPurchasesPageQuery({
    businessId,
    page: 1,
    pageSize: 1,
    from: params.from,
    to: params.to,
  });
  const [download] = useLazyDownloadReportQuery();
  const [busy, setBusy] = useState<string | null>(null);

  const get = async (type: ReportType, format: ReportFileFormat) => {
    setBusy(`${type}:${format}`);
    try {
      const fileName = reportUi[type].fileName(params, format);
      await download({ businessId, type, params, format, fileName }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        title={currentBusiness?.name || 'Home'}
        titleContent={currentBusiness ? <BusinessTitleMenu /> : undefined}
      />
      {phone && <BusinessCard compact />}
      <div className={styles.page}>
        <Field label="Month" className={styles.month}>
          <Select value={month} onChange={e => setMonth(e.target.value)}>
            {options.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>

        <Card title={`GST papers for ${monthLabel(month)}`}>
          <ul className={styles.papers}>
            {PAPERS.map(({ type, what }) => (
              <li key={type} className={styles.paper}>
                <div className={styles.text}>
                  <TextLink to={reportUrl(type, params)}>{reportUi[type].title}</TextLink>
                  <span className={styles.what}>{what}</span>
                </div>
                <div className={styles.buttons}>
                  {FORMATS.map(({ format, label }) => (
                    <Button
                      key={format}
                      size="sm"
                      icon="download"
                      aria-label={`${reportUi[type].title}, ${label}`}
                      loading={busy === `${type}:${format}`}
                      disabled={busy !== null}
                      onClick={() => void get(type, format)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={`Purchases in ${monthLabel(month)}`}>
          {purchases.currentData ? (
            <p className={styles.purchases}>
              <span className="mono">{purchases.currentData.total}</span>{' '}
              {purchases.currentData.total === 1 ? 'supplier bill' : 'supplier bills'} ·{' '}
              <span className="mono">{formatMoney(purchases.currentData.totalCost)}</span>
            </p>
          ) : (
            <p className={styles.purchases}>{purchases.isError ? "Couldn't load" : '…'}</p>
          )}
          <TextLink to="/purchases">All purchases</TextLink>
        </Card>
      </div>
    </div>
  );
}
