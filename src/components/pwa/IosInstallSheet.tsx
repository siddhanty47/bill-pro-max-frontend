/** iPhone/iPad Safari has no install prompt: explain the Share → Add to Home Screen steps. */
import { BottomSheet, Button } from '../ui';
import styles from './IosInstallSheet.module.css';

export function IosInstallSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Install BillProMax">
      <div className={styles.body}>
        <p>Tap the Share button, then &quot;Add to Home Screen&quot;.</p>
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      </div>
    </BottomSheet>
  );
}
