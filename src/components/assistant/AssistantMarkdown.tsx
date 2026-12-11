import { useMemo, type ComponentProps } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TextLink } from '../ui';
import { isAppRoute, isDocsUrl } from './linkPolicy';
import styles from './AssistantMarkdown.module.css';

interface AssistantMarkdownProps {
  text: string;
  /** Fires after an in-app link is clicked (e.g. close the panel on mobile). */
  onNavigate?: () => void;
}

/**
 * Assistant reply text as markdown. Raw HTML is never rendered. Link policy:
 * paths of known app routes (`APP_ROUTE_PATTERNS`) become router links, billpromax.com/docs opens in a
 * new tab, every other URL is shown as plain text.
 */
export default function AssistantMarkdown({ text, onNavigate }: AssistantMarkdownProps) {
  const components = useMemo(
    () => ({
      a({ href, children }: ComponentProps<'a'>) {
        if (isAppRoute(href)) {
          return (
            <TextLink to={href} onClick={onNavigate}>
              {children}
            </TextLink>
          );
        }
        if (isDocsUrl(href)) {
          return (
            <TextLink to={href} target="_blank" rel="noopener noreferrer">
              {children}
            </TextLink>
          );
        }
        return <>{children}</>;
      },
      // Images would fetch external URLs: show the alt text only.
      img({ alt }: ComponentProps<'img'>) {
        return <>{alt}</>;
      },
      table({ children }: ComponentProps<'table'>) {
        return (
          <div className={styles.tableWrap}>
            <table>{children}</table>
          </div>
        );
      },
    }),
    [onNavigate]
  );

  return (
    <div className={styles.markdown}>
      <Markdown skipHtml remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  );
}
