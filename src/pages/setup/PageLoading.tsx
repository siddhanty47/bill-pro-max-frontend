import { CoinLoader } from '../../components/ui';
import styles from './Stock.module.css';

/** What the assistant is busy with, in the place of the step */
export function PageLoading({ text }: { text: string }) {
  return (
    <div className={styles.saving} role="status">
      <CoinLoader />
      {text}
    </div>
  );
}
