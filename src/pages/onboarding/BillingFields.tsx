import { Field, Input, SegmentedControl } from '../../components/ui';
import { BILLING_CYCLES } from '../../components/forms/billingCycles';
import type { BillingChoices, GstChoice } from './billingChoices';
import styles from './Onboarding.module.css';

const GST: { value: GstChoice; label: string }[] = [
  { value: '18', label: 'Yes, 18%' },
  { value: 'other', label: 'Other rate' },
  { value: 'none', label: 'No' },
];
const DUE = ['7', '15', '30'];

/** GST, billing cycle and due days as large tap buttons */
export function BillingFields({
  value,
  onChange,
}: {
  value: BillingChoices;
  onChange: (next: BillingChoices) => void;
}) {
  const set = (part: Partial<BillingChoices>) => onChange({ ...value, ...part });
  const due = String(value.dueDays);
  const dueOptions = DUE.includes(due) ? DUE : [...DUE, due].sort((a, b) => +a - +b);
  return (
    <>
      <div className={styles.question}>
        <p className={styles.questionText}>Do you charge GST?</p>
        <SegmentedControl
          fill
          label="Do you charge GST?"
          options={GST}
          value={value.gst}
          onChange={gst => set({ gst })}
        />
      </div>
      {value.gst === 'other' && (
        <Field label="GST rate">
          <Input
            mono
            type="number"
            inputMode="decimal"
            suffix="%"
            min={0}
            max={100}
            value={Number.isNaN(value.rate) ? '' : value.rate}
            onChange={e => set({ rate: e.target.valueAsNumber })}
          />
        </Field>
      )}
      <div className={styles.question}>
        <p className={styles.questionText}>How often do you send bills?</p>
        <SegmentedControl
          fill
          label="How often do you send bills?"
          options={BILLING_CYCLES}
          value={value.cycle}
          onChange={cycle => set({ cycle: cycle as BillingChoices['cycle'] })}
        />
      </div>
      <div className={styles.question}>
        <p className={styles.questionText}>Customers pay within</p>
        <SegmentedControl
          fill
          label="Customers pay within"
          options={dueOptions.map(d => ({ value: d, label: `${d} days` }))}
          value={due}
          onChange={d => set({ dueDays: Number(d) })}
        />
      </div>
    </>
  );
}
