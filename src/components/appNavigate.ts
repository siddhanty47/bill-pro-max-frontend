/**
 * @file appNavigate
 * @description Where app-wide navigation (e.g. a global search result) goes. Classic mode:
 * the router. AI mode provides a function that opens the path in the app frame instead,
 * so the chat stays on screen.
 */
import { createContext, useContext } from 'react';
import { useNavigate } from 'react-router-dom';

export const AppNavigateContext = createContext<((to: string) => void) | null>(null);

export function useAppNavigate(): (to: string) => void {
  const navigate = useNavigate();
  const override = useContext(AppNavigateContext);
  return override ?? navigate;
}
