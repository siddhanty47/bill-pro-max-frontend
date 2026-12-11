/**
 * @file AppFrame
 * @description AI mode's right panel: the app itself in a same-origin iframe
 * (`<path>?embed=1`, so it renders its phone layout at panel width). The src is set once;
 * later moves go through the bridge. Messages to the frame wait until it says it is ready.
 * Reports the frame's location and page context, and tells it when the business changes.
 */
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from 'react';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { AssistantPageContext } from '../../types';
import { parseFrameMessage, postToFrame, type ParentToFrame } from './frameBridge';
import styles from './AppFrame.module.css';

export interface AppFrameHandle {
  navigate: (to: string) => void;
  invalidate: (tags: string[]) => void;
}

export interface AppFrameProps {
  ref?: Ref<AppFrameHandle>;
  /** The page to open first (path + search). */
  initialPath: string;
  onLocation: (path: string) => void;
  onPageContext: (context: AssistantPageContext | null) => void;
}

function embedSrc(path: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}embed=1`;
}

export default function AppFrame({ ref, initialPath, onLocation, onPageContext }: AppFrameProps) {
  const [src] = useState(() => embedSrc(initialPath));
  const frameRef = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const queue = useRef<ParentToFrame[]>([]);
  const { currentBusinessId } = useCurrentBusiness();

  const post = useCallback((msg: ParentToFrame) => {
    const win = frameRef.current?.contentWindow;
    if (ready.current && win) postToFrame(win, msg);
    else queue.current.push(msg);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      navigate: to => post({ type: 'bpm:navigate', to }),
      invalidate: tags => post({ type: 'bpm:invalidate', tags }),
    }),
    [post]
  );

  // Latest callbacks, so the listener below is added once.
  const handlers = useRef({ onLocation, onPageContext });
  useLayoutEffect(() => {
    handlers.current = { onLocation, onPageContext };
  }, [onLocation, onPageContext]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const win = frameRef.current?.contentWindow ?? null;
      const msg = parseFrameMessage(e, win);
      if (!msg || !win) return;
      if (msg.type === 'bpm:ready') {
        ready.current = true;
        const pending = queue.current;
        queue.current = [];
        pending.forEach(m => postToFrame(win, m));
      } else if (msg.type === 'bpm:location') {
        handlers.current.onLocation(msg.path);
      } else {
        handlers.current.onPageContext(msg.context);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const business = useRef(currentBusinessId);
  useEffect(() => {
    if (!currentBusinessId || business.current === currentBusinessId) return;
    business.current = currentBusinessId;
    post({ type: 'bpm:business', businessId: currentBusinessId });
  }, [currentBusinessId, post]);

  return <iframe ref={frameRef} title="App" src={src} className={styles.frame} />;
}
