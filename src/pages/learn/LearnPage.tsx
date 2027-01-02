/** @file Learn: what to do first, then every help topic by area, with a search over all of them. */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGetHelpIndexQuery } from '../../api/helpApi';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  SearchInput,
  Spinner,
  TextLink,
} from '../../components/ui';
import { Picture, type PictureName } from '../../components/pictures';
import type { HelpIndex } from '../../types';
import styles from './Learn.module.css';

/** The way to a first bill, in order */
const START = [
  'getting-started/how-it-works',
  'stock/add-items',
  'parties/add-a-party',
  'challans/delivery-and-return-challans',
  'bills/generate-a-bill',
  'payments/record-a-payment',
];

/** From the first item to the bill, one drawing each */
const WAY: { picture: PictureName; title: string; text: string }[] = [
  { picture: 'items', title: 'Items', text: 'What you give on rent' },
  { picture: 'parties', title: 'Parties', text: 'Your customers and their sites' },
  { picture: 'agreement', title: 'Agreement', text: 'The rent of each item for a site' },
  { picture: 'challan', title: 'Challan', text: 'What went out and what came back' },
  { picture: 'bill', title: 'Bill', text: 'Rent for the days items were out' },
];

type Topic = HelpIndex['topics'][number];

/** Every word of the search is somewhere in the title or its other words; title hits first */
function findTopics(topics: Topic[], search: string): Topic[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (text: string) => words.filter(w => text.toLowerCase().includes(w)).length;
  return topics
    .filter(t => hits(`${t.title} ${t.words}`) === words.length)
    .sort((a, b) => hits(b.title) - hits(a.title));
}

export function LearnPage() {
  const { data, error, isLoading } = useGetHelpIndexQuery();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  if (error) return <ErrorMessage error={error} />;
  if (isLoading || !data) return <Spinner message="Loading the guides…" />;

  const { areas, topics } = data;
  const area = areas.find(a => a.id === params.get('area'));
  const start = START.map(id => topics.find(t => t.id === id)).filter(t => t !== undefined);
  const found = search.trim() ? findTopics(topics, search) : undefined;

  return (
    <div className={styles.page}>
      <PageHeader title={area && !found ? area.title : 'Learn'} />
      <SearchInput
        label="Search guides"
        placeholder="What do you want to do?"
        value={search}
        onChange={e => setSearch(e.target.value)}
        onClear={() => setSearch('')}
      />
      {found ? (
        found.length > 0 ? (
          <Topics label="Found" topics={found} />
        ) : (
          <EmptyState title="No guide found" hint="Try other words, or ask the assistant." />
        )
      ) : area ? (
        <>
          <Topics label={area.title} topics={topics.filter(t => t.area === area.id)} />
          <div>
            <Button onClick={() => setParams({})}>All guides</Button>
          </div>
        </>
      ) : (
        <>
          <Card title="How it works">
            <ol className={styles.way} aria-label="How it works">
              {WAY.map(step => (
                <li key={step.picture}>
                  <Picture name={step.picture} className={styles.wayPicture} />
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Card
            title="Start here"
            padded={false}
            actions={
              <Button size="sm" to="/?look=1">
                Look around
              </Button>
            }
          >
            <Topics label="Start here" topics={start} numbered />
          </Card>
          <Card title="All guides" padded={false}>
            <ul className={styles.list} aria-label="All guides">
              {areas.map(a => (
                <li key={a.id} className={styles.row}>
                  <TextLink to={`/learn?area=${a.id}`}>{a.title}</TextLink>
                  <span className={styles.count}>{topics.filter(t => t.area === a.id).length}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

function Topics({
  label,
  topics,
  numbered,
}: {
  label: string;
  topics: Topic[];
  /** Steps in order, inside a card of their own */
  numbered?: boolean;
}) {
  const List = numbered ? 'ol' : 'ul';
  const list = (
    <List className={styles.list} aria-label={label}>
      {topics.map((t, i) => (
        <li key={t.id} className={styles.row}>
          <span>
            {numbered && <span className={styles.number}>{i + 1}</span>}
            <TextLink to={`/learn/${t.id}`}>{t.title}</TextLink>
          </span>
        </li>
      ))}
    </List>
  );
  return numbered ? list : <Card padded={false}>{list}</Card>;
}
