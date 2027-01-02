/** @file First question: name, GST number and GST rate of the business. It is saved here. */
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useUpdateBusinessMutation } from '../../api/businessApi';
import { Button, Card, Field, Input, Notice, SegmentedControl } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { Business, SetupEdit } from '../../types';
import { readGstin } from '../../utils/gstin';
import { copiedSettings, taxRates } from '../onboarding/billingChoices';
import { useAddBusiness } from '../onboarding/useAddBusiness';
import { Screen } from './Screen';
import { useTalk } from './talkContext';
import styles from './Talk.module.css';

const RATES = [
  { value: '0', label: 'No GST' },
  { value: '5', label: '5%' },
  { value: '18', label: '18%' },
  { value: 'other', label: 'Other' },
];
type Answers = { name: string; gst: string; rate: string; other: boolean };

const answersOf = (b?: Business): Answers => {
  const rate = String(b ? (b.settings?.defaultTaxRate ?? 18) : 18);
  return { name: b?.name ?? '', gst: b?.gst ?? '', rate, other: !['0', '5', '18'].includes(rate) };
};

/** `onCreated` opens the talk of the business that was just made */
export function BusinessStep({ onCreated }: { onCreated?: (business: Business) => void }) {
  const { business, go } = useTalk();
  const { currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState(() => answersOf(business));
  const [errors, setErrors] = useState<{ name?: string; gst?: string; rate?: string }>({});
  const [error, setError] = useState<string>();
  const [told, setTold] = useState(false);
  const [add, isAdding] = useAddBusiness();
  const [update, { isLoading: isUpdating }] = useUpdateBusinessMutation();
  const gst = readGstin(form.gst);

  const change = (part: Partial<Answers>) => {
    setForm(f => ({ ...f, ...part }));
    setErrors({});
  };

  const apply = (edits: SetupEdit[]) => {
    const before = form;
    for (const e of edits) {
      if (e.do !== 'set') continue;
      if (e.field === 'gstPercent')
        change({ rate: e.value, other: !['0', '5', '18'].includes(e.value) });
      else change({ [e.field]: e.value });
    }
    return () => setForm(before);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const rate = Number(form.rate);
    const wrong = {
      ...(!form.name.trim() && { name: 'Type the name of your business' }),
      ...(form.gst.trim() && !gst && { gst: 'Check the GST number: 15 letters and digits' }),
      ...(!(form.rate.trim() && rate >= 0 && rate <= 100) && { rate: 'Type a rate from 0 to 100' }),
    };
    setErrors(wrong);
    if (Object.keys(wrong).length) return;
    setError(undefined);
    const taxes = taxRates(rate);
    // Another business bills like the one that is open, except what is asked here
    const from = currentBusiness?.settings;
    const data = { name: form.name.trim(), gst: gst?.gstin ?? '', stateCode: gst?.stateCode };
    try {
      if (business) {
        await update({
          businessId: business._id,
          data: { ...data, settings: { ...business.settings, ...taxes } },
        }).unwrap();
        go('files');
      } else {
        const made = await add({
          ...data,
          gst: data.gst || undefined,
          settings: { ...(from && copiedSettings(from)), ...taxes },
        });
        onCreated?.(made);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Screen
      title={business ? 'Change your business' : 'First, tell me about your business'}
      text="This goes on your challans and bills. Fill it in, or just tell me below."
      asking={{ step: 'business', example: 'Kumar Scaffolding, 09ABCDE1234F1Z5, 18%', apply }}
      footer={
        <Button
          size="lg"
          variant="primary"
          type="submit"
          form="setup-business"
          loading={isAdding || isUpdating}
        >
          Continue
        </Button>
      }
    >
      <form id="setup-business" onSubmit={save} noValidate>
        <Card className={styles.card}>
          <div className={styles.form}>
            <Field label="Business name" required error={errors.name}>
              <Input
                value={form.name}
                maxLength={100}
                autoComplete="organization"
                onChange={e => change({ name: e.target.value })}
              />
            </Field>
            <div className={styles.verify}>
              <Field label="GST number (optional)" htmlFor="setup-gst" error={errors.gst}>
                <Input
                  id="setup-gst"
                  mono
                  uppercase
                  maxLength={20}
                  autoComplete="off"
                  placeholder="e.g. 09ABCDE1234F1Z5"
                  value={form.gst}
                  onChange={e => change({ gst: e.target.value })}
                />
              </Field>
              <span className={styles.tip} data-open={told || undefined}>
                <Button
                  aria-disabled="true"
                  aria-describedby="verify-tip"
                  onClick={() => setTold(true)}
                  onBlur={() => setTold(false)}
                >
                  Verify
                </Button>
                <span role="tooltip" id="verify-tip">
                  Coming soon
                </span>
              </span>
            </div>
            {gst && (
              <p className={styles.small}>
                State: {gst.state}. PAN: {gst.pan}.
              </p>
            )}
            <div className={styles.rate}>
              <span className={styles.label}>GST on your bills</span>
              <SegmentedControl
                label="GST on your bills"
                options={RATES}
                value={form.other ? 'other' : form.rate}
                onChange={v => change(v === 'other' ? { other: true } : { rate: v, other: false })}
              />
              {form.other && (
                <Field label="GST rate" error={errors.rate}>
                  <Input
                    inputMode="decimal"
                    suffix="%"
                    mono
                    value={form.rate}
                    onChange={e => change({ rate: e.target.value })}
                  />
                </Field>
              )}
            </div>
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </Card>
      </form>
    </Screen>
  );
}
