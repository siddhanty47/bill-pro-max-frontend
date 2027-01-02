/** @file "Tell me": type or say a wish or a question on any step. Changes show at once, with Undo. */
import { useRef, useState, type FormEvent } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useSaySetupMutation } from '../../api/setupTalkApi';
import { Guide } from '../../components/pictures';
import { Button, IconButton } from '../../components/ui';
import type { SetupEdit, SetupSayStep } from '../../types';
import { useVoice } from './useVoice';
import styles from './Talk.module.css';

export type Asking = {
  step: SetupSayStep;
  /** What could be said here */
  example: string;
  rows?: string[][];
  parties?: string[];
  /** Makes the changes on the screen; gives back how to undo them */
  apply?: (edits: SetupEdit[]) => () => void;
};

type Answer = { said: string; reply: string; undo?: () => void };

/** "Both", after "which clamp?": the answer goes with what was asked */
const withQuestion = (said: string, before?: Answer): string =>
  before?.said && !before.undo && /\?\s*$/.test(before.reply)
    ? `${before.said.slice(-250)}\n(You asked: ${before.reply.slice(0, 150)})\n${said}`
    : said;

export function AskBar({ asking }: { asking: Asking }) {
  const [say, { isLoading }] = useSaySetupMutation();
  const [typed, setTyped] = useState('');
  const [answer, setAnswer] = useState<Answer>();
  const box = useRef<HTMLInputElement>(null);

  const send = async (said: string) => {
    const text = withQuestion(said, answer).slice(0, 600);
    setAnswer({ said, reply: '' });
    try {
      const { step, rows = [], parties } = asking;
      const result = await say({ step, text, rows, parties }).unwrap();
      const undo = result.edits.length ? asking.apply?.(result.edits) : undefined;
      setAnswer({ said, reply: result.reply, undo });
      setTyped('');
    } catch (err) {
      setAnswer({ said, reply: getErrorMessage(err) });
    }
  };
  const voice = useVoice(
    said => void send(said),
    reply => setAnswer({ said: '', reply })
  );
  const busy = isLoading || voice.writing;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() && !busy) void send(typed.trim());
  };

  return (
    <div className={styles.ask}>
      {(answer || voice.writing) && (
        <div className={styles.answer} role="status">
          <Guide mood="still" className={styles.answerGuide} />
          <div className={styles.answerText}>
            {answer?.said && <small>{answer.said}</small>}
            {busy ? 'One moment…' : answer?.reply}
          </div>
          {answer?.undo && !busy && (
            <Button
              size="sm"
              onClick={() => {
                answer.undo?.();
                setAnswer({ said: '', reply: 'Undone.' });
              }}
            >
              Undo
            </Button>
          )}
          {!busy && (
            <IconButton icon="close" label="Close answer" onClick={() => setAnswer(undefined)} />
          )}
        </div>
      )}
      <form className={styles.askForm} onSubmit={submit}>
        <IconButton
          icon={voice.listening ? 'stop' : 'mic'}
          label={voice.listening ? 'Stop and send' : 'Speak'}
          aria-pressed={voice.listening}
          disabled={busy}
          onClick={voice.toggle}
        />
        <input
          ref={box}
          className={styles.askInput}
          aria-label="Tell me or ask me"
          placeholder={voice.listening ? 'Listening…' : `Tell me: “${asking.example}”`}
          autoComplete="off"
          maxLength={600}
          value={typed}
          onChange={e => setTyped(e.target.value)}
        />
        <IconButton icon="send" label="Send" type="submit" disabled={busy || !typed.trim()} />
      </form>
    </div>
  );
}
