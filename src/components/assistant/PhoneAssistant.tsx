/**
 * @file PhoneAssistant
 * @description The assistant on phones: a full-screen chat above the bottom bar, laid out like
 * other phone chat apps. Header: past chats (a drawer from the left) and New chat. While the
 * keyboard is open the chat shrinks to the space above it and the header stays put
 * (`useKeyboardFrame`). Stays mounted while closed, so drafts and the reading position survive.
 */
import { useEffect, useRef, useState } from 'react';
import { Guide } from '../pictures';
import { IconButton } from '../ui';
import { useKeyboardFrame } from '../../hooks/useKeyboardFrame';
import AssistantChat from './AssistantChat';
import ChatHistory from './ChatHistory';
import { loadMarkdown, useAssistantChat } from './assistantChatContext';
import styles from './PhoneAssistant.module.css';

export interface PhoneAssistantProps {
  open: boolean;
  onClose: () => void;
}

export default function PhoneAssistant({ open, onClose }: PhoneAssistantProps) {
  const { newChat } = useAssistantChat();
  const [historyOpen, setHistoryOpen] = useState(false);
  const showHistory = open && historyOpen;
  const screenRef = useRef<HTMLElement>(null);
  useKeyboardFrame(open, screenRef);

  // Leaving the screen closes the drawer (adjusted during render).
  if (!open && historyOpen) setHistoryOpen(false);

  useEffect(() => {
    if (open) void loadMarkdown();
  }, [open]);

  return (
    <section
      ref={screenRef}
      className={`${styles.screen} ${open ? '' : styles.closed}`}
      aria-hidden={!open}
      aria-label="AI assistant"
    >
      <div className={styles.frame}>
        <div className={styles.main} inert={showHistory}>
          <header className={styles.header}>
            <IconButton icon="menu" label="Chat history" onClick={() => setHistoryOpen(true)} />
            <h2 className={styles.title}>
              <Guide mood="still" className={styles.titleGuide} />
              Assistant
            </h2>
            <IconButton icon="edit" label="New chat" onClick={newChat} />
          </header>
          <AssistantChat variant="phone" visible={open} onNavigate={onClose} />
        </div>
        {showHistory && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
      </div>
    </section>
  );
}

function HistoryDrawer({ onClose }: { onClose: () => void }) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    drawerRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      previousFocus?.focus?.();
    };
  }, []);

  return (
    <>
      <div className={styles.backdrop} data-testid="history-backdrop" onClick={onClose} />
      <div
        ref={drawerRef}
        className={styles.drawer}
        role="dialog"
        aria-label="Chat history"
        tabIndex={-1}
      >
        <ChatHistory onPick={onClose} />
      </div>
    </>
  );
}
