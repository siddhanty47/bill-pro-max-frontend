/**
 * Assistant feedback of every business, for the people who run BillProMax (`user.platformAdmin`;
 * the backend refuses anyone else). A row has the question and answer only when its user sent
 * the feedback form.
 */
import { useState } from 'react';
import { useListAssistantFeedbackQuery } from '../api/assistantApi';
import { ListPage } from '../components/ListPage';
import { FEEDBACK_REASONS } from '../components/assistant/feedbackReasons';
import {
  Card,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Pagination,
  Spinner,
  StatusChip,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import type { AssistantFeedbackRow, AssistantRating } from '../types';
import { formatDateTime } from '../utils/format';
import styles from './AssistantFeedbackPage.module.css';

const NOUN = { one: 'answer', many: 'answers' };
const PAGE_SIZE = 20;

export function AssistantFeedbackPage() {
  const { user } = useAuth();
  const [rating, setRating] = useState<AssistantRating | ''>('down');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useListAssistantFeedbackQuery(
    { ...(rating ? { rating } : {}), page, limit: PAGE_SIZE },
    { skip: !user?.platformAdmin, refetchOnMountOrArgChange: true }
  );

  if (!user?.platformAdmin) return <EmptyState title="This page is not available" />;

  const withCount = (label: string, n?: number) => (n === undefined ? label : `${label} (${n})`);

  return (
    <ListPage idPrefix="assistant-feedback" title="Assistant feedback">
      <ListToolbar
        noun={NOUN}
        count={data?.pagination.total}
        filters={[
          {
            id: 'rating',
            label: 'Rating',
            quick: true,
            value: rating,
            onChange: v => {
              setRating(v as AssistantRating | '');
              setPage(1);
            },
            options: [
              { value: '', label: 'All' },
              { value: 'down', label: withCount('Bad', data?.counts.down) },
              { value: 'up', label: withCount('Good', data?.counts.up) },
            ],
          },
        ]}
      />
      {error ? (
        <ErrorMessage error={error} onRetry={refetch} />
      ) : isLoading || !data ? (
        <Spinner message="Loading feedback…" />
      ) : data.items.length === 0 ? (
        <EmptyState title="No feedback yet" />
      ) : (
        <div className={styles.list}>
          {data.items.map(row => (
            <FeedbackCard key={row._id} row={row} />
          ))}
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={data.pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </ListPage>
  );
}

function FeedbackCard({ row }: { row: AssistantFeedbackRow }) {
  const { shared } = row;
  const when = formatDateTime(row.updatedAt);
  return (
    <Card
      title={row.businessName}
      subtitle={shared?.userName ? `${shared.userName}, ${when}` : when}
      actions={
        <StatusChip status={row.rating} tone={row.rating === 'up' ? 'success' : 'danger'}>
          {row.rating === 'up' ? 'Good' : 'Bad'}
        </StatusChip>
      }
    >
      {shared ? (
        <dl className={styles.facts}>
          {shared.reasons.length > 0 && (
            <Fact label="Reasons" text={shared.reasons.map(r => FEEDBACK_REASONS[r]).join(', ')} />
          )}
          {shared.comment && <Fact label="Comment" text={shared.comment} />}
          <Fact label="Question" text={shared.prompt || 'No text (a photo or a button)'} />
          <Fact label="Answer" text={shared.answer} />
          {shared.tools.length > 0 && (
            <Fact
              label="Tools"
              text={shared.tools.map(t => (t.failed ? `${t.name} (failed)` : t.name)).join(', ')}
            />
          )}
          {shared.page && <Fact label="Page" text={shared.page} />}
        </dl>
      ) : (
        <p className={styles.ratingOnly}>Rating only. The user did not share the chat.</p>
      )}
    </Card>
  );
}

function Fact({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.text}>{text}</dd>
    </div>
  );
}
