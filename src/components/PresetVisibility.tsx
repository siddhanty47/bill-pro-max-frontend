/**
 * Who can see a preset: only the business that made it (the default) or every business.
 * Used when a preset is made, and later on the preset itself.
 */
import { Field, SegmentedControl } from './ui';

type PresetVisibilityProps = {
  isPublic: boolean;
  onChange: (isPublic: boolean) => void;
  disabled?: boolean;
};

type ChoiceProps = PresetVisibilityProps & {
  /** Set by `Field`: its label and the id of its hint */
  sheetTitle?: string;
  'aria-describedby'?: string;
};

function Choice({
  isPublic,
  onChange,
  disabled,
  sheetTitle = '',
  'aria-describedby': describedBy,
}: ChoiceProps) {
  return (
    <SegmentedControl
      label={sheetTitle}
      value={isPublic ? 'public' : 'private'}
      onChange={value => onChange(value === 'public')}
      options={[
        { value: 'private', label: 'Only this business' },
        { value: 'public', label: 'All businesses' },
      ]}
      disabled={disabled}
      fill
      aria-describedby={describedBy}
    />
  );
}
/** `fieldControl` tells `Field` to pass its label and hint to this control. */
const VisibilityChoice = Object.assign(Choice, { fieldControl: true as const });

export function PresetVisibility(props: PresetVisibilityProps) {
  return (
    <Field
      label="Who can see it"
      hint={
        props.isPublic
          ? 'Everyone on Bill Pro Max can see and copy these items and rates.'
          : undefined
      }
    >
      <VisibilityChoice {...props} />
    </Field>
  );
}
