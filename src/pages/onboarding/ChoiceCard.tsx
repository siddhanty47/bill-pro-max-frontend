import { Icon, type IconName } from '../../components/ui';
import styles from './Onboarding.module.css';

/** One large answer to "what do you do?" */
export function ChoiceCard({
  icon,
  title,
  detail,
  onSelect,
}: {
  icon: IconName;
  title: string;
  detail: string;
  onSelect: () => void;
}) {
  return (
    <button type="button" className={styles.choice} onClick={onSelect}>
      <span className={styles.chip}>
        <Icon name={icon} size={22} />
      </span>
      <span className={styles.choiceText}>
        <span className={styles.choiceTitle}>{title}</span>
        <span className={styles.choiceDetail}>{detail}</span>
      </span>
      <Icon name="chevron-right" size={18} />
    </button>
  );
}
