/**
 * FormErrorSummary: after a failed save, a danger Notice at the top of the form
 * listing every problem; each line moves focus to its field.
 */
import type { FieldErrors } from 'react-hook-form';
import { errorList, openSectionOf } from '../forms/formUx';
import { Notice } from './Notice';
import styles from './FormErrorSummary.module.css';

export type FormErrorSummaryProps = {
  errors: FieldErrors;
  /** Field name (top-level or full path) → label shown in the list */
  labels: Record<string, string>;
  /** Usually `submitCount > 0` */
  show: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setFocus: (name: any) => void;
  order?: string[];
};

function labelFor(name: string, labels: Record<string, string>) {
  return labels[name] ?? labels[name.split('.')[0]] ?? name;
}

export function FormErrorSummary({ errors, labels, show, setFocus, order }: FormErrorSummaryProps) {
  const list = show ? errorList(errors, order) : [];
  if (list.length === 0) return null;
  return (
    <Notice tone="danger" title="Fix these before saving:" className={styles.summary}>
      <ul className={styles.list}>
        {list.map(e => (
          <li key={e.name}>
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                openSectionOf(e.name);
                setFocus(e.name);
              }}
            >
              {labelFor(e.name, labels)}: {e.message}
            </button>
          </li>
        ))}
      </ul>
    </Notice>
  );
}
