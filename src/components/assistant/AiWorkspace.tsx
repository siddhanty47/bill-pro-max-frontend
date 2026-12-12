/**
 * @file AiWorkspace
 * @description AI mode's body: chat history (left), the chat as the main stage (center)
 * and the app in a frame (right), with drag bars between them. Widths are saved in
 * localStorage `bpm.aiMode.widths`. Links in answers open in the frame; the frame's page is
 * mirrored into the parent URL (replace), so a reload or a switch back to classic keeps it.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ResizeHandle } from '../ui';
import { useCssVarWidth, usePanelWidth } from '../../hooks/usePanelWidth';
import type { AssistantPageContext } from '../../types';
import AssistantChat from './AssistantChat';
import AppFrame, { type AppFrameHandle } from './AppFrame';
import ChatHistory from './ChatHistory';
import { loadMarkdown } from './assistantChatContext';
import styles from './AiWorkspace.module.css';

/** The path without the frame's `embed` flag: the top window must never load embedded. */
function withoutEmbed(path: string): string {
  const url = new URL(path, window.location.origin);
  url.searchParams.delete('embed');
  return `${url.pathname}${url.search}${url.hash}`;
}

const HISTORY_WIDTH = { defaultValue: 260, min: 200, max: 360 };
const APP_WIDTH = { defaultValue: 420, min: 360, max: 640 };

export interface AiWorkspaceProps {
  frameRef: RefObject<AppFrameHandle | null>;
  onPageContext: (context: AssistantPageContext | null) => void;
}

export default function AiWorkspace({ frameRef, onPageContext }: AiWorkspaceProps) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const current = `${pathname}${search}`;
  const currentRef = useRef(current);
  useLayoutEffect(() => {
    currentRef.current = current;
  }, [current]);
  // The frame's first page; later moves go through the bridge.
  const [initialPath] = useState(current);

  const rootRef = useRef<HTMLDivElement>(null);
  const [historyWidth, setHistoryWidth] = usePanelWidth('bpm.aiMode.widths#history', HISTORY_WIDTH);
  const [appWidth, setAppWidth] = usePanelWidth('bpm.aiMode.widths#app', APP_WIDTH);
  useCssVarWidth(rootRef, '--ai-history-w', historyWidth);
  useCssVarWidth(rootRef, '--ai-app-w', appWidth);

  useEffect(() => {
    void loadMarkdown();
  }, []);

  const onLocation = useCallback(
    (path: string) => {
      const next = withoutEmbed(path);
      if (next !== currentRef.current) navigate(next, { replace: true });
    },
    [navigate]
  );

  const openInFrame = useCallback((to: string) => frameRef.current?.navigate(to), [frameRef]);

  return (
    <div ref={rootRef} className={styles.workspace}>
      <aside className={styles.history} aria-label="Chat history panel">
        <ChatHistory />
      </aside>
      <ResizeHandle
        {...HISTORY_WIDTH}
        value={historyWidth}
        onChange={setHistoryWidth}
        edge="right"
        label="Resize chat history"
      />
      <section className={styles.stage} aria-label="AI assistant">
        <AssistantChat variant="stage" onAppLink={openInFrame} />
      </section>
      <ResizeHandle
        {...APP_WIDTH}
        value={appWidth}
        onChange={setAppWidth}
        edge="left"
        label="Resize app"
      />
      <section className={styles.app} aria-label="App">
        <AppFrame
          ref={frameRef}
          initialPath={initialPath}
          onLocation={onLocation}
          onPageContext={onPageContext}
        />
      </section>
    </div>
  );
}
