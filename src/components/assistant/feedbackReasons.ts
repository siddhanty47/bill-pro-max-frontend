/** @file What a user can say was wrong with an answer, in words. */
import type { AssistantFeedbackReason } from '../../types';

export const FEEDBACK_REASONS: Record<AssistantFeedbackReason, string> = {
  wrong_answer: 'Wrong answer',
  not_done: "Didn't do it",
  wrong_change: 'Changed the wrong thing',
  too_slow: 'Too slow',
  other: 'Something else',
};

export const REASON_IDS = Object.keys(FEEDBACK_REASONS) as AssistantFeedbackReason[];
