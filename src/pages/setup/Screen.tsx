/**
 * @file One step of the setup talk: where we are, what was said before (with Change), what the
 * assistant asks now, and the bar to tell it something.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Guide, Picture, type GuideMood, type PictureName } from '../../components/pictures';
import { Brand, Button } from '../../components/ui';
import { AskBar, type Asking } from './AskBar';
import { useTalk } from './talkContext';
import { TALK_STEPS, type TalkState, type TalkStep } from './talkState';
import { countOf } from './words';
import styles from './Talk.module.css';

const WAY: { step: TalkStep; label: string; picture: PictureName }[] = [
  { step: 'items', label: 'Inventory', picture: 'items' },
  { step: 'parties', label: 'Parties', picture: 'parties' },
  { step: 'challans', label: 'Challans', picture: 'challan' },
  { step: 'agreements', label: 'Agreements', picture: 'agreement' },
];

const place = (step: TalkStep) => TALK_STEPS.indexOf(step);

/** What the owner answered before, one line each */
function answers(state: TalkState): { step: TalkStep; asked: string; answer: string }[] {
  const { items, parties } = state.saved;
  return [
    {
      step: 'files' as const,
      asked: 'Your papers',
      answer: state.counts.files ? countOf(state.counts.files, 'file') : 'No files',
    },
    {
      step: 'items' as const,
      asked: 'Your inventory',
      answer: items?.count ? countOf(items.count, 'item') : 'Later',
    },
    {
      step: 'parties' as const,
      asked: 'Your parties',
      answer: parties?.count ? countOf(parties.count, 'party') : 'Later',
    },
    {
      step: 'challans' as const,
      asked: 'Your challans',
      answer: state.counts.challans ? countOf(state.counts.challans, 'challan') : 'Nothing out now',
    },
  ].filter(
    a => place(a.step) < place(state.step) && !(a.step === 'files' && state.step === 'reading')
  );
}

type ScreenProps = {
  title: string;
  text?: ReactNode;
  mood?: GuideMood;
  asking?: Asking;
  /** The step's buttons, kept in reach */
  footer?: ReactNode;
  /** It is being saved: what was said before cannot be changed now */
  locked?: boolean;
  children?: ReactNode;
};

export function Screen({
  title,
  text,
  mood = 'calm',
  asking,
  footer,
  locked,
  children,
}: ScreenProps) {
  const { business, state, go, leave } = useTalk();
  const now = useRef<HTMLElement>(null);
  const at = place(state.step);

  // What was said before stays above, in reach of a scroll
  useEffect(() => {
    now.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        <Brand />
        <ol className={styles.way} aria-label="Setup steps">
          {WAY.map(({ step, label, picture }) => (
            <li
              key={step}
              data-state={place(step) < at ? 'done' : step === state.step ? 'now' : 'todo'}
              aria-current={step === state.step ? 'step' : undefined}
            >
              <Picture name={picture} className={styles.wayPicture} />
              {label}
            </li>
          ))}
        </ol>
        <Button variant="ghost" className={styles.leave} onClick={leave}>
          {business ? 'Finish later' : 'Back'}
        </Button>
      </header>
      <main className={styles.main}>
        <div className={styles.column}>
          {business && (
            <ul className={styles.past} aria-label="Answered">
              <li>
                <span className={styles.asked}>Your business</span>
                <span className={styles.answered}>
                  {business.name}
                  {at > place('business') && !locked && (
                    <button
                      type="button"
                      aria-label="Change your business"
                      onClick={() => go('business')}
                    >
                      Change
                    </button>
                  )}
                </span>
              </li>
              {answers(state).map(a => (
                <li key={a.step}>
                  <span className={styles.asked}>{a.asked}</span>
                  <span className={styles.answered}>
                    {a.answer}
                    {!locked && (
                      <button
                        type="button"
                        aria-label={`Change ${a.asked.toLowerCase()}`}
                        onClick={() => go(a.step)}
                      >
                        Change
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <section className={styles.now} ref={now}>
            <div className={styles.say}>
              <Guide mood={mood} className={styles.sayGuide} />
              <div className={styles.sayText}>
                <h1>{title}</h1>
                {text && <p>{text}</p>}
              </div>
            </div>
            {children}
            {footer && <div className={styles.footer}>{footer}</div>}
          </section>
        </div>
      </main>
      {asking && <AskBar asking={asking} />}
    </div>
  );
}
