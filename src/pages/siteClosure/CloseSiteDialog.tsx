/**
 * @file Close site dialog
 * @description Close a site that will not pay (backend docs/features/site-closing.md): its
 * unbilled days get no bill and no GST, pieces at the site come back or are written off, and the
 * money it holds is set against its bills, refunded or kept. The preview reloads when the close
 * date changes; the form under it starts over for each preview.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getErrorMessage } from '../../api/baseApi';
import { useCloseSiteMutation, useGetClosurePreviewQuery } from '../../api/siteClosureApi';
import {
  Field,
  Fieldset,
  FormDialog,
  FormErrorSummary,
  Input,
  NotAdded,
  Notice,
  SegmentedControl,
  Select,
  Spinner,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Textarea,
  Tr,
  useToast,
  DateInput,
} from '../../components/ui';
import { focusFirstError, FORM_MODE } from '../../components/forms/formUx';
import { AccountSelect } from '../../components/accounts/AccountSelect';
import { useAccountChoice } from '../../components/accounts/useAccountChoice';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { todayIso } from '../../reports/params';
import { FULL_DATE, formatDate, formatMoney, formatMonth } from '../../utils/format';
import { stockTone } from '../../utils/stock';
import { dayRangeLabel } from '../bills/notBilled/notBilledFormat';
import {
  closeSiteSchema,
  piecesOf,
  PURPOSE_LABEL,
  toInput,
  type CloseSiteValues,
} from './closeSiteSchema';
import type { ClosurePreview } from '../../types';
import styles from './CloseSiteDialog.module.css';
import { FormDateInput } from '../../components/forms/FormDateInput';

const FORM_ID = 'close-site-form';
const LABELS: Record<string, string> = {
  reason: 'Reason',
  items: 'Returned',
  money: 'Set against bills',
};

const monthName = (month: string) =>
  formatMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)));

export interface CloseSiteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Any agreement of the site; the closure is for its latest one */
  agreementId: string;
  partyName: string;
  siteCode: string;
}

export function CloseSiteDialog({
  isOpen,
  onClose,
  agreementId,
  partyName,
  siteCode,
}: CloseSiteDialogProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const [closeDate, setCloseDate] = useState(todayIso);
  const [dirty, setDirty] = useState(false);
  const [serverError, setServerError] = useState<string | undefined>();
  const {
    data: preview,
    error,
    isFetching,
  } = useGetClosurePreviewQuery(
    { businessId: currentBusinessId ?? '', agreementId, closeDate },
    { skip: !isOpen || !currentBusinessId || !closeDate }
  );
  const [closeSite, { isLoading: isSaving }] = useCloseSiteMutation();
  const shown = error ? undefined : preview;

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Close ${partyName} · ${siteCode}`}
      formId={FORM_ID}
      submitLabel="Close site"
      isSaving={isSaving}
      isDirty={dirty}
      error={serverError}
    >
      <div className={styles.body}>
        <Field label="Close date" required hint="The day the pieces came back or were given up">
          <DateInput
            value={closeDate}
            max={todayIso()}
            onChange={iso => {
              setCloseDate(iso);
              setServerError(undefined);
            }}
            clearable
          />
        </Field>
        {error ? (
          <Notice tone="danger">{getErrorMessage(error)}</Notice>
        ) : !shown || isFetching ? (
          <Spinner message="" />
        ) : (
          <CloseSiteForm
            key={`${shown.agreementId}|${shown.closeDate}`}
            preview={shown}
            businessId={currentBusinessId ?? ''}
            onDirtyChange={setDirty}
            onSubmit={async (input, failed) => {
              setServerError(undefined);
              try {
                const closure = await closeSite({
                  businessId: currentBusinessId ?? '',
                  data: input,
                }).unwrap();
                failed(closure.money);
                onClose();
              } catch (err) {
                setServerError(getErrorMessage(err));
              }
            }}
          />
        )}
      </div>
    </FormDialog>
  );
}

interface CloseSiteFormProps {
  preview: ClosurePreview;
  businessId: string;
  onDirtyChange: (dirty: boolean) => void;
  onSubmit: (
    input: ReturnType<typeof toInput>,
    report: (money: Array<{ purpose: string; action: string; status: string }>) => void
  ) => Promise<void>;
}

function CloseSiteForm({ preview, businessId, onDirtyChange, onSubmit }: CloseSiteFormProps) {
  const toast = useToast();
  const schema = useMemo(() => closeSiteSchema(preview), [preview]);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<CloseSiteValues>({
    ...FORM_MODE,
    resolver: zodResolver(schema) as never,
    defaultValues: {
      items: preview.items.map(i => ({ returned: Math.max(0, i.atSite) })),
      money: preview.money.map(() => ({ adjust: undefined as unknown as number, rest: 'keep' })),
      refundDate: preview.closeDate,
      refundMethod: 'cash',
      refundReference: '',
      reason: '',
    },
  });
  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const items = useWatch({ control, name: 'items' });
  const money = useWatch({ control, name: 'money' });
  const method = useWatch({ control, name: 'refundMethod' });
  const refunding = money.some(m => m?.rest === 'refund');
  const account = useAccountChoice(refunding ? businessId : null, method);

  const pieces = preview.items.map((item, i) => ({
    item,
    ...piecesOf(item.atSite, Number(items[i]?.returned)),
  }));
  const returnedCount = pieces.reduce((n, p) => n + p.returned, 0);
  const lostCount = pieces.reduce((n, p) => n + p.lost, 0);
  const lostValue = pieces.reduce((n, p) => n + p.lost * p.item.unitValue, 0);

  const busy = useRef(false);
  const submit = async (values: CloseSiteValues) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const accountId = account.available && account.accountId ? account.accountId : undefined;
      await onSubmit(toInput(preview, values, refunding ? accountId : undefined), report => {
        const failed = report.find(m => m.status === 'failed');
        if (failed) {
          const who = failed.purpose === 'advance' ? 'Advance' : 'Security';
          const what = failed.action === 'adjust' ? 'adjustment' : 'refund';
          toast.show(`Site closed. ${who} ${what} failed: record it from Deposits.`, 'danger');
        } else {
          toast.show('Site closed');
        }
      });
      if (refunding && accountId) account.remember(accountId);
    } finally {
      busy.current = false;
    }
  };

  return (
    <form
      id={FORM_ID}
      className={styles.form}
      onSubmit={handleSubmit(submit, e => focusFirstError(e, setFocus))}
      noValidate
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <section className={styles.section} aria-labelledby="close-lost-rent">
        <h3 id="close-lost-rent" className={styles.heading}>
          Lost rent
        </h3>
        {preview.lostRent.length === 0 ? (
          <p className={styles.muted}>Nothing unbilled</p>
        ) : (
          <Table dense aria-label="Lost rent">
            <THead>
              <Tr>
                <Th>Month</Th>
                <Th>Days</Th>
                <Th align="right">Amount</Th>
              </Tr>
            </THead>
            <TBody>
              {preview.lostRent.map(r => (
                <Tr key={`${r.agreementId}|${r.from}`}>
                  <Td nowrap>{monthName(r.month)}</Td>
                  <Td nowrap>{dayRangeLabel(r)}</Td>
                  <Td align="right" mono>
                    {formatMoney(r.amount)}
                  </Td>
                </Tr>
              ))}
              <Tr variant="total">
                <Td colSpan={2}>Total</Td>
                <Td align="right" mono>
                  {formatMoney(preview.lostRentTotal)}
                </Td>
              </Tr>
            </TBody>
          </Table>
        )}
        <p className={styles.muted}>Not billed, not counted in profit</p>
        {preview.drafts.length > 0 && (
          <Notice tone="info">
            Draft bills {preview.drafts.map(d => d.billNumber).join(', ')} will be deleted.
          </Notice>
        )}
      </section>

      <section className={styles.section} aria-labelledby="close-pieces">
        <h3 id="close-pieces" className={styles.heading}>
          Pieces at site
        </h3>
        {preview.items.length === 0 ? (
          <p className={styles.muted}>Nothing at the site</p>
        ) : (
          <Table dense aria-label="Pieces at site">
            <THead>
              <Tr className={styles.pieceHead}>
                <Th>Item</Th>
                <Th align="right">At site</Th>
                <Th align="right">Returned</Th>
                <Th align="right">Lost</Th>
                <Th align="right">Value</Th>
              </Tr>
            </THead>
            <TBody>
              {pieces.map(({ item, lost }, i) => (
                <Tr key={item.itemId} stackOnMobile className={styles.pieceRow}>
                  <Td className={styles.cellItem}>{item.itemName}</Td>
                  <Td align="right" mono tone={stockTone(item.atSite)} className={styles.cellAt}>
                    {item.atSite}
                  </Td>
                  <Td align="right" className={styles.cellReturned}>
                    {item.atSite > 0 ? (
                      <Field
                        label=""
                        error={errors.items?.[i]?.returned?.message}
                        className={styles.inline}
                      >
                        <Input
                          mono
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={item.atSite}
                          aria-label={`Returned ${item.itemName}`}
                          {...register(`items.${i}.returned`, { valueAsNumber: true })}
                        />
                      </Field>
                    ) : (
                      <span className="mono">0</span>
                    )}
                  </Td>
                  <Td align="right" mono className={styles.cellLost}>
                    <span aria-label={`Lost ${item.itemName}`}>{lost}</span>
                  </Td>
                  <Td align="right" mono className={styles.cellValue}>
                    {item.noCost ? (
                      <NotAdded>No cost set</NotAdded>
                    ) : (
                      formatMoney(lost * item.unitValue)
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </section>

      {preview.money.length > 0 && (
        <section className={styles.section} aria-labelledby="close-money">
          <h3 id="close-money" className={styles.heading}>
            Money held
          </h3>
          {preview.money.map((m, i) => (
            <Fieldset key={m.purpose} legend={PURPOSE_LABEL[m.purpose]} className={styles.money}>
              <p className={styles.facts}>
                <span>
                  Held <span className="mono">{formatMoney(m.held)}</span>
                </span>
                <span>
                  Bills owe <span className="mono">{formatMoney(m.billsOwe)}</span>
                </span>
              </p>
              <Field label="Set against bills (₹)" error={errors.money?.[i]?.adjust?.message}>
                <Input
                  mono
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  {...register(`money.${i}.adjust`, { valueAsNumber: true })}
                />
              </Field>
              <SegmentedControl
                label={`Rest of the ${PURPOSE_LABEL[m.purpose].toLowerCase()}`}
                value={money[i]?.rest ?? 'keep'}
                onChange={v => setValue(`money.${i}.rest`, v, { shouldDirty: true })}
                options={[
                  { value: 'keep', label: 'Keep' },
                  { value: 'refund', label: 'Refund' },
                ]}
              />
            </Fieldset>
          ))}
          {refunding && (
            <div className={styles.refund}>
              <div className={styles.pair}>
                <Field label="Refund date" required>
                  <FormDateInput control={control} name="refundDate" clearable />
                </Field>
                <Field label="Method" required>
                  <Select {...register('refundMethod')}>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
              </div>
              <Field label="Reference" error={errors.refundReference?.message}>
                <Input autoComplete="off" {...register('refundReference')} />
              </Field>
              {account.available && (
                <AccountSelect
                  accounts={account.accounts}
                  value={account.accountId}
                  onChange={account.pick}
                />
              )}
            </div>
          )}
        </section>
      )}

      <Field label="Reason" required error={errors.reason?.message}>
        <Textarea rows={2} maxLength={500} {...register('reason')} />
      </Field>

      <Fieldset legend="Summary">
        <ul className={styles.summary}>
          <li>Closes on {formatDate(preview.closeDate, FULL_DATE)}</li>
          <li>
            Lost rent <span className="mono">{formatMoney(preview.lostRentTotal)}</span>
          </li>
          <li>
            Returned <span className="mono">{returnedCount}</span> · Written off{' '}
            <span className="mono">{lostCount}</span> (
            <span className="mono">{formatMoney(lostValue)}</span>)
          </li>
          {preview.money.map((m, i) => {
            const raw = Number(money[i]?.adjust);
            const adjust = Number.isFinite(raw) ? raw : 0;
            const rest = Math.max(0, m.held - adjust);
            return (
              <li key={m.purpose}>
                {PURPOSE_LABEL[m.purpose]}:{' '}
                {adjust > 0 && (
                  <>
                    <span className="mono">{formatMoney(adjust)}</span> against bills,{' '}
                  </>
                )}
                <span className="mono">{formatMoney(rest)}</span>{' '}
                {money[i]?.rest === 'refund' ? 'refunded' : 'kept, owed to the client'}
              </li>
            );
          })}
        </ul>
      </Fieldset>
    </form>
  );
}
