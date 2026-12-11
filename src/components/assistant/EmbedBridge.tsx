/**
 * @file EmbedBridge
 * @description Inside the embedded app (AI mode's right panel): tells the parent it is
 * ready, where it is and what page context it has, and follows the parent's requests to
 * navigate, refresh data after an assistant write, or switch business. Renders nothing.
 */
import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { baseApi, TAG_TYPES, type TagType } from '../../api/baseApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { AppDispatch } from '../../store';
import { parseParentMessage, postToParent } from './frameBridge';
import { useCurrentPageContext } from './pageContext';

const KNOWN_TAGS = new Set<string>(TAG_TYPES);

export default function EmbedBridge() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const { selectBusiness } = useCurrentBusiness();
  const pageContext = useCurrentPageContext();
  const contextKey = JSON.stringify(pageContext ?? null);

  useEffect(() => {
    postToParent({ type: 'bpm:ready' });
  }, []);

  useEffect(() => {
    // The parent mirrors this into its own URL: it must never carry the embed flag.
    const params = new URLSearchParams(search);
    params.delete('embed');
    const query = params.toString();
    postToParent({ type: 'bpm:location', path: `${pathname}${query ? `?${query}` : ''}` });
  }, [pathname, search]);

  useEffect(() => {
    postToParent({ type: 'bpm:pageContext', context: JSON.parse(contextKey) });
  }, [contextKey]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const msg = parseParentMessage(e);
      if (!msg) return;
      if (msg.type === 'bpm:navigate') {
        navigate(msg.to);
      } else if (msg.type === 'bpm:invalidate') {
        const tags = msg.tags.filter((t): t is TagType => KNOWN_TAGS.has(t));
        if (tags.length) dispatch(baseApi.util.invalidateTags(tags));
      } else {
        selectBusiness(msg.businessId);
        navigate('/');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [navigate, dispatch, selectBusiness]);

  return null;
}
