/**
 * @file AnswerFeedback
 * @description Thumbs up / down under a finished answer. A tap saves the rating alone; thumbs
 * down also opens a short form, and only sending that form shares the question and answer
 * (it says so). Tapping the same thumb again takes the rating back.
 */
import { useId, useRef, useState, type FormEvent } from 'react';
import { useRateAssistantAnswerMutation } from '../../api/assistantApi';
import { getErrorMessage } from '../../api/baseApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { AssistantFeedbackInput, AssistantFeedbackReason, AssistantRating } from '../../types';
import { Button, Field, IconButton, Textarea, useToast } from '../ui';
import { useAssistantChat } from './assistantChatContext';
import { FEEDBACK_REASONS, REASON_IDS } from './feedbackReasons';
import styles from './AnswerFeedback.module.css';

const MAX_COMMENT = 1000;

/** Brings the form into view once, as it opens (a stable ref, so typing doesn't scroll). */
const showForm = (form: HTMLFormElement | null) => form?.scrollIntoView?.({ block: 'nearest' });

export interface AnswerFeedbackProps {
  answerId: string;
  /** The rating the chat was loaded with. */
  loaded?: AssistantRating;
}

export function AnswerFeedback({ answerId, loaded }: AnswerFeedbackProps) {
  const { conversationId, ratings, setRating } = useAssistantChat();
  const { currentBusinessId } = useCurrentBusiness();
  const [rateAnswer, { isLoading }] = useRateAssistantAnswerMutation();
  const toast = useToast();
  const noticeId = useId();
  const [formOpen, setFormOpen] = useState(false);
  const [reasons, setReasons] = useState<AssistantFeedbackReason[]>([]);
  const [comment, setComment] = useState('');
  const thumbsRef = useRef<HTMLDivElement>(null);

  const rating = ratings[answerId] !== undefined ? ratings[answerId] : (loaded ?? null);

  /** Shown at once; put back if it could not be saved. */
  const save = async (
    next: AssistantRating | null,
    details?: AssistantFeedbackInput['details']
  ): Promise<boolean> => {
    if (!currentBusinessId || !conversationId || isLoading) return false;
    const before = rating;
    setRating(answerId, next);
    try {
      await rateAnswer({
        businessId: currentBusinessId,
        conversationId,
        answerId,
        rating: next,
        ...(details ? { details } : {}),
      }).unwrap();
      return true;
    } catch (err) {
      setRating(answerId, before);
      toast.show(getErrorMessage(err), 'danger');
      return false;
    }
  };

  const tap = (thumb: AssistantRating) => {
    if (isLoading) return;
    const next = rating === thumb ? null : thumb;
    setFormOpen(next === 'down');
    void save(next);
  };

  const close = () => {
    setFormOpen(false);
    thumbsRef.current?.querySelector<HTMLButtonElement>('button:last-child')?.focus();
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = comment.trim();
    if (!(await save('down', { reasons, ...(text ? { comment: text } : {}) }))) return;
    toast.show('Feedback sent');
    setReasons([]);
    setComment('');
    close();
  };

  const toggle = (reason: AssistantFeedbackReason) =>
    setReasons(prev =>
      prev.includes(reason) ? prev.filter(r => r !== reason) : [...prev, reason]
    );

  return (
    <div className={styles.feedback}>
      <div className={styles.thumbs} ref={thumbsRef}>
        <IconButton
          icon="thumb-up"
          label="Good answer"
          title="Good answer"
          aria-pressed={rating === 'up'}
          onClick={() => tap('up')}
        />
        <IconButton
          icon="thumb-down"
          label="Bad answer"
          title="Bad answer"
          aria-pressed={rating === 'down'}
          aria-expanded={formOpen}
          onClick={() => tap('down')}
        />
      </div>
      {formOpen && (
        <form
          className={styles.form}
          aria-label="What went wrong"
          aria-describedby={noticeId}
          ref={showForm}
          onSubmit={e => void send(e)}
        >
          <div className={styles.reasons} role="group" aria-label="Reasons">
            {REASON_IDS.map(id => (
              <Button
                key={id}
                size="sm"
                aria-pressed={reasons.includes(id)}
                onClick={() => toggle(id)}
              >
                {FEEDBACK_REASONS[id]}
              </Button>
            ))}
          </div>
          <Field label="What went wrong?">
            <Textarea
              rows={2}
              maxLength={MAX_COMMENT}
              value={comment}
              onChange={e => setComment(e.target.value)}
            />
          </Field>
          <p id={noticeId} className={styles.notice}>
            Send shares your question, this answer, the page you were on and your name with the
            BillProMax team.
          </p>
          <div className={styles.actions}>
            <Button size="sm" onClick={close}>
              Close
            </Button>
            <Button size="sm" variant="primary" type="submit" loading={isLoading}>
              Send
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
