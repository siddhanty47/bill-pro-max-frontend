/** @file One help topic: the text, and a button that opens the page it is about. */
import { lazy, Suspense } from 'react';
import { useParams } from 'react-router-dom';
import { useGetHelpTopicQuery } from '../../api/helpApi';
import { isAppRoute, isDocsUrl } from '../../components/assistant/linkPolicy';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  Spinner,
  TextLink,
} from '../../components/ui';
import { Picture, type PictureName } from '../../components/pictures';
import styles from './Learn.module.css';

// The markdown reader is large and shared with the assistant
const AssistantMarkdown = lazy(() => import('../../components/assistant/AssistantMarkdown'));

const AREA_PICTURES: Record<string, PictureName> = {
  stock: 'items',
  parties: 'parties',
  challans: 'challan',
  bills: 'bill',
};

/** Agreements have no area of their own: their guides are under parties */
const pictureOf = (area: string, name: string) =>
  name.includes('agreement') ? 'agreement' : AREA_PICTURES[area];

export function HelpTopicPage() {
  const { area = '', name = '' } = useParams();
  const { currentData: topic, error, isLoading } = useGetHelpTopicQuery(`${area}/${name}`);
  if (error) {
    if ('status' in error && error.status === 404) {
      return (
        <EmptyState
          title="This guide is not here"
          action={<Button to="/learn">All guides</Button>}
        />
      );
    }
    return <ErrorMessage error={error} />;
  }
  if (isLoading || !topic) return <Spinner message="Loading the guide…" />;
  const picture = pictureOf(area, name);
  return (
    <div className={styles.page}>
      <PageHeader title={topic.title} />
      <Card>
        {picture && <Picture name={picture} play className={styles.topicPicture} />}
        {/* The top bar of a phone cuts a long title off */}
        <p className={styles.fullTitle} aria-hidden="true">
          {topic.title}
        </p>
        <Suspense fallback={<Spinner message="Loading the guide…" />}>
          <AssistantMarkdown text={topic.body} />
        </Suspense>
      </Card>
      <div className={styles.actions}>
        {isAppRoute(topic.link) && (
          <Button variant="primary" to={topic.link}>
            Open this page
          </Button>
        )}
        {isDocsUrl(topic.guideUrl) && (
          <TextLink to={topic.guideUrl} target="_blank" rel="noopener noreferrer">
            Full guide on the website
          </TextLink>
        )}
        <TextLink to={`/learn?area=${topic.area}`}>More: {topic.areaTitle}</TextLink>
      </div>
    </div>
  );
}
