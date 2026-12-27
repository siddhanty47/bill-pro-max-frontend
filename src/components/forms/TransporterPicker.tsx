/**
 * @fileoverview Pick one of the business's transporters
 * @description Sits above free-text "Transporter" and "Vehicle number" fields and fills both, so
 * a transporter from outside the employee list can still be typed. Not shown when there are none.
 */
import { useGetTransportersQuery } from '../../api/employeeApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { Field, Select } from '../ui';

export interface TransporterPickerProps {
  /** Current transporter name; a listed one shows as picked */
  name: string;
  /** Current vehicle number, to tell two transporters of the same name apart */
  vehicle: string;
  onPick: (name: string, vehicleNumber: string) => void;
  disabled?: boolean;
}

export function TransporterPicker({ name, vehicle, onPick, disabled }: TransporterPickerProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { data: transporters = [] } = useGetTransportersQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  if (!transporters.length) return null;

  const same = transporters.filter(t => t.name === name.trim());
  const picked = same.find(t => t.details?.vehicleNumber === vehicle.trim()) ?? same[0];

  return (
    <Field label="Pick transporter">
      <Select
        value={picked?._id ?? ''}
        disabled={disabled}
        onChange={e => {
          const t = transporters.find(x => x._id === e.target.value);
          onPick(t?.name ?? '', t?.details?.vehicleNumber ?? '');
        }}
      >
        <option value="">{name.trim() ? 'Not in the list' : 'Select transporter'}</option>
        {transporters.map(t => (
          <option key={t._id} value={t._id}>
            {[t.name, t.details?.vehicleNumber].filter(Boolean).join(' · ')}
          </option>
        ))}
      </Select>
    </Field>
  );
}
