/** @file The end: what there is now, and the way into the app, where the assistant flies ahead. */
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useUpdateSetupMutation } from '../../api/setupApi';
import { startFlight } from '../../components/flight/flight';
import { confetti, Stars } from '../../components/flight/stars';
import { Guide, Picture, type PictureName } from '../../components/pictures';
import { Brand, Button, Notice } from '../../components/ui';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useBusinessTalk } from './talkContext';
import { forgetTalk } from './talkState';
import { countOf } from './words';
import styles from './Talk.module.css';

export function DoneStep() {
  const { business, businessId, state } = useBusinessTalk();
  const navigate = useNavigate();
  const [update, { isLoading, error }] = useUpdateSetupMutation();
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const canvas = useRef<HTMLCanvasElement>(null);
  const guide = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (still) return;
    const stars = new Stars(canvas.current!);
    const box = guide.current!.getBoundingClientRect();
    const top = canvas.current!.getBoundingClientRect().top;
    const timer = setTimeout(
      () => stars.add(confetti(box.left + box.width / 2, box.top - top + box.height / 2)),
      350
    );
    return () => {
      clearTimeout(timer);
      stars.stop();
    };
  }, [still]);

  const finish = async () => {
    const box = guide.current!.getBoundingClientRect();
    try {
      await update({ businessId, input: { talkDone: true } }).unwrap();
    } catch {
      return;
    }
    forgetTalk(businessId);
    startFlight({
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      size: box.width,
    });
    navigate('/', { replace: true });
  };

  const { items, parties } = state.saved;
  const got: { picture: PictureName; count: number; one: string }[] = [
    { picture: 'items' as const, count: items?.count ?? 0, one: 'item' },
    { picture: 'parties' as const, count: parties?.count ?? 0, one: 'party' },
    { picture: 'challan' as const, count: state.counts.challans, one: 'challan' },
    { picture: 'agreement' as const, count: state.counts.agreements, one: 'agreement' },
  ].filter(g => g.count > 0);

  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        <Brand />
      </header>
      <main className={styles.main}>
        <div className={styles.middle}>
          <div ref={guide} className={styles.bigGuide}>
            <Guide mood="happy" />
          </div>
          <h1>Congratulations! {business?.name} is ready</h1>
          {got.length > 0 && (
            <ul className={styles.got} aria-label="What is in the app now">
              {got.map(g => (
                <li key={g.picture}>
                  <Picture name={g.picture} className={styles.gotPicture} />
                  <b>{g.count.toLocaleString('en-IN')}</b>
                  {countOf(g.count, g.one).replace(/^\S+ /, '')}
                </li>
              ))}
            </ul>
          )}
          <p>
            {state.counts.challans
              ? 'Months before this one that are not billed yet are under Bills, Not billed.'
              : 'Let us go and see the app.'}
          </p>
          {error && <Notice tone="danger">{getErrorMessage(error)}</Notice>}
          <Button size="lg" variant="primary" loading={isLoading} onClick={() => void finish()}>
            Take me to the app
          </Button>
        </div>
        <canvas ref={canvas} className={styles.confetti} aria-hidden="true" />
      </main>
    </div>
  );
}
