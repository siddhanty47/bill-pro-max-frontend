import { useMemo, type ComponentProps } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TextLink } from '../ui';
import styles from './AssistantMarkdown.module.css';

const DOCS_PREFIX = 'https://billpromax.com/docs/';

interface AssistantMarkdownProps {
  text: string;
  /** Fires after an in-app link is clicked (e.g. close the panel on mobile). */
  onNavigate?: () => void;
}

/**
 * Assistant reply text as markdown. Raw HTML is never rendered. Link policy:
 * in-app paths (`/...`) become router links, billpromax.com/docs opens in a
 * new tab, every other URL is shown as plain text.
 */
export default function AssistantMarkdown({ text, onNavigate }: AssistantMarkdownProps) {
  const components = useMemo(
    () => ({
      a({ href, children }: ComponentProps<'a'>) {
        if (href?.startsWith('/') && !href.startsWith('//')) {
          return (
            <TextLink to={href} onClick={onNavigate}>
              {children}
            </TextLink>
          );
        }
        if (href?.startsWith(DOCS_PREFIX)) {
          return (
            <a href={href} target="_blank" rel="noopener noreferrer" className={styles.docLink}>
              {children}
            </a>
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
