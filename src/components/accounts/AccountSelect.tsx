import { Field, Select } from '../ui';
import type { Account } from '../../types';

interface AccountSelectProps {
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

/** "Account" field of a money form: where the money went in or came out */
export function AccountSelect({ accounts, value, onChange, disabled }: AccountSelectProps) {
  return (
    <Field label="Account">
      <Select value={value} onChange={e => onChange(e.target.value)} disabled={disabled}>
        {!value && <option value="">Choose account</option>}
        {accounts.map(a => (
          <option key={a._id} value={a._id}>
            {a.isActive ? a.name : `${a.name} (archived)`}
          </option>
        ))}
      </Select>
    </Field>
  );
}
