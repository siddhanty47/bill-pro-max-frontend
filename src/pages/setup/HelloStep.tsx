import { Guide } from '../../components/pictures';
import { Brand, Button } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useTalk } from './talkContext';
import styles from './Talk.module.css';

export function HelloStep() {
  const { go, leave } = useTalk();
  const { user } = useAuth();
  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        <Brand />
      </header>
      <main className={styles.main}>
        <div className={styles.middle}>
          <Guide mood="wave" className={styles.bigGuide} />
          <h1>{user?.firstName ? `Namaste, ${user.firstName}` : 'Namaste'}</h1>
          <p>
            I am your assistant. Let us set up your business together. You bring your papers, I do
            the typing.
          </p>
          <div className={styles.buttons}>
            <Button size="lg" variant="ghost" onClick={leave}>
              Back
            </Button>
            <Button size="lg" variant="primary" onClick={() => go('business')}>
              Let us start
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
