/**
 * @file AssistantPanel
 * @description The assistant docked as a right-hand side panel (VS Code style) that shifts
 * the page content rather than overlaying it: header (New chat, close), a resize bar on its
 * left edge, and the shared `AssistantChat` view. The chat's state lives in
 * `AssistantChatProvider` (mounted in the Layout), so it survives closing the panel.
 * Controlled by the Layout header toggle. Phones use `PhoneAssistant` instead.
 */
import { useEffect, useRef } from 'react';
import { Guide } from '../pictures';
import { ResizeHandle } from '../ui';
import { useCssVarWidth, usePanelWidth } from '../../hooks/usePanelWidth';
import AssistantChat from './AssistantChat';
import { loadMarkdown, useAssistantChat } from './assistantChatContext';
import styles from './AssistantPanel.module.css';

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
}

/** Classic panel width in px: default, and the drag range. */
const PANEL_WIDTH = { defaultValue: 400, min: 320, max: 640 };

export default function AssistantPanel({ open, onClose }: AssistantPanelProps) {
  const { newChat } = useAssistantChat();
  const panelRef = useRef<HTMLElement>(null);
  const [width, setWidth] = usePanelWidth('bpm.assistantPanel.width', PANEL_WIDTH);
  useCssVarWidth(panelRef, '--assistant-panel-w', width);

  useEffect(() => {
    if (open) void loadMarkdown();
  }, [open]);

  return (
    <aside
      ref={panelRef}
      className={`${styles.panel} ${open ? '' : styles.closed}`}
      aria-hidden={!open}
      aria-label="AI assistant"
    >
      <ResizeHandle
        {...PANEL_WIDTH}
        value={width}
        onChange={setWidth}
        edge="left"
        label="Resize assistant"
        className={styles.resize}
      />
      <header className={styles.header}>
        <span className={styles.title}>
          <Guide mood="still" className={styles.titleGuide} />
          Assistant
        </span>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={newChat}
            title="New conversation"
          >
            New chat
          </button>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={onClose}
            aria-label="Close assistant"
            title="Close"
          >
            ✕
          </button>
        </div>
      </header>
      <AssistantChat variant="panel" />
    </aside>
  );
}
