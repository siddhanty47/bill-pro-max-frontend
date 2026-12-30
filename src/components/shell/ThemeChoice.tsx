/** The colour theme as a three-way switch (phone Menu, Profile page). */
import { THEME_PREFERENCES, type ThemePreference } from '../../theme/theme';
import { useTheme } from '../../theme/useTheme';
import { SegmentedControl } from '../ui';

const LABEL: Record<ThemePreference, string> = { system: 'Device', light: 'Light', dark: 'Dark' };

export function ThemeChoice() {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedControl
      size="sm"
      label="Theme"
      value={preference}
      onChange={setPreference}
      options={THEME_PREFERENCES.map(p => ({ value: p, label: LABEL[p] }))}
    />
  );
}
