/** @file Learn: how the app works in five pictures, then a line about every guide of the website. */
import { useState } from 'react';
import { useGetHelpIndexQuery } from '../../api/helpApi';
import { isDocsUrl } from '../../components/assistant/linkPolicy';
import { Picture, type PictureName } from '../../components/pictures';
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
import type { HelpIndex } from '../../types';
import styles from './Learn.module.css';

/** From the first item to the bill, one drawing each */
const WAY: { picture: PictureName; title: string; text: string }[] = [
  { picture: 'items', title: 'Items', text: 'What you give on rent' },
  { picture: 'parties', title: 'Parties', text: 'Your customers and their sites' },
  { picture: 'agreement', title: 'Agreement', text: 'The rent of each item for a site' },
  { picture: 'challan', title: 'Challan', text: 'What went out and what came back' },
  { picture: 'bill', title: 'Bill', text: 'Rent for the days items were out' },
];

type Guide = HelpIndex['sections'][number]['guides'][number];

/** Every word of the search is somewhere in the guide's title, brief or headings; title hits first */
function findGuides(guides: Guide[], search: string): Guide[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (text: string) => words.filter(w => text.toLowerCase().includes(w)).length;
  return guides
    .filter(g => hits(`${g.title} ${g.brief} ${g.words}`) === words.length)
    .sort((a, b) => hits(b.title) - hits(a.title));
}

export function LearnPage() {
  const { data, error, isLoading } = useGetHelpIndexQuery();
  const [search, setSearch] = useState('');
  if (error) return <ErrorMessage error={error} />;
  if (isLoading || !data) return <Spinner message="Loading the guides…" />;

  const found = search.trim()
    ? findGuides(
        data.sections.flatMap(s => s.guides),
        search
      )
    : undefined;

  return (
    <div className={styles.page}>
      <PageHeader title="Learn" />
      <SearchInput
        label="Search guides"
        placeholder="What do you want to do?"
        value={search}
        onChange={e => setSearch(e.target.value)}
        onClear={() => setSearch('')}
      />
      {!found && (
        <Card
          title="How it works"
          actions={
            <Button size="sm" to="/?look=1">
              Look around
            </Button>
          }
        >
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
      )}
      {found?.length === 0 ? (
        <EmptyState title="No guide found" hint="Try other words, or ask the assistant." />
      ) : found ? (
        <Guides title="Found" guides={found} />
      ) : (
        data.sections.map(s => <Guides key={s.id} title={s.title} guides={s.guides} />)
      )}
    </div>
  );
}

function Guides({ title, guides }: { title: string; guides: Guide[] }) {
  return (
    <Card title={title} padded={false}>
      <ul className={styles.list} aria-label={title}>
        {guides.map(g => (
          <li key={g.slug}>
            {isDocsUrl(g.url) ? (
              <TextLink to={g.url} target="_blank" rel="noopener noreferrer">
                {g.title}
              </TextLink>
            ) : (
              g.title
            )}
            <p>{g.brief}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
