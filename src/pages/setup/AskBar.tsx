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

export function AskBar({ asking }: { asking: Asking }) {
  const [say, { isLoading }] = useSaySetupMutation();
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<Answer>();
  const box = useRef<HTMLInputElement>(null);

  const send = async (said: string) => {
    setAnswer({ said, reply: '' });
    try {
      const { step, rows = [], parties } = asking;
      const result = await say({ step, text: said.slice(0, 600), rows, parties }).unwrap();
      const undo = result.edits.length ? asking.apply?.(result.edits) : undefined;
      setAnswer({ said, reply: result.reply, undo });
      setText('');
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
    if (text.trim() && !busy) void send(text.trim());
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
          value={text}
          onChange={e => setText(e.target.value)}
        />
        <IconButton icon="send" label="Send" type="submit" disabled={busy || !text.trim()} />
      </form>
    </div>
  );
}
