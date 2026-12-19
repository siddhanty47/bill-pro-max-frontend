import { useState } from 'react';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';

/** Item search box for one row: shows the picked item, typing clears the pick. */
export function ItemPicker({
  label,
  name,
  items,
  error,
  disabled,
  onPick,
  onClear,
}: {
  label: string;
  name: string;
  items: AutocompleteItem[];
  error?: string;
  disabled?: boolean;
  onPick: (item: AutocompleteItem) => void;
  onClear: () => void;
}) {
  const [search, setSearch] = useState(name);
  return (
    <CodeAutocomplete
      label=""
      aria-label={label}
      placeholder="Item code or name"
      value={search}
      error={error}
      disabled={disabled}
      items={items}
      onChange={v => {
        setSearch(v);
        onClear();
      }}
      onSelect={item => {
        setSearch(item.label);
        onPick(item);
      }}
    />
  );
}
