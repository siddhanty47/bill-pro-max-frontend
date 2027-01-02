/**
 * @file OpenLinkedChat
 * @description Opens the chat a WhatsApp message links to (`/?business=<id>&chat=<id>`): switches
 * to its business, loads the conversation and shows the assistant. The marker leaves the address,
 * so going back or reloading does not open it again.
 */
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useAssistantChat } from './assistantChatContext';

export interface OpenLinkedChatProps {
  /** The assistant is a phone panel (`?panel=assistant`), not the side panel */
  phone: boolean;
  /** Shows the side panel */
  onOpen: () => void;
}

export function OpenLinkedChat({ phone, onOpen }: OpenLinkedChatProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { businesses, currentBusinessId, selectBusiness } = useCurrentBusiness();
  const { loadConversation } = useAssistantChat();
  const params = new URLSearchParams(search);
  const chat = params.get('chat');
  const business = params.get('business');
  const mine = businesses.some(b => b._id === business);

  const open = () => {
    void loadConversation(chat!);
    navigate({ pathname, search: phone ? '?panel=assistant' : '' }, { replace: true });
    if (!phone) onOpen();
  };
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });

  useEffect(() => {
    if (!chat || !business || !mine) return;
    if (business !== currentBusinessId) return selectBusiness(business);
    // After the chat's own reset for a changed business, which runs in the same round of effects
    const timer = setTimeout(() => openRef.current(), 0);
    return () => clearTimeout(timer);
  }, [chat, business, mine, currentBusinessId, selectBusiness]);

  return null;
}
