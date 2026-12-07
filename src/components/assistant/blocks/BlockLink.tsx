import type { ReactNode } from 'react';
import { TextLink } from '../../ui';
import { isInAppPath } from '../linkPolicy';

/** A block's in-app link; any other target renders its label as plain text. */
export function BlockLink({
  to,
  onNavigate,
  children,
}: {
  to: string;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  if (!isInAppPath(to)) return <>{children}</>;
  return (
    <TextLink to={to} onClick={onNavigate}>
      {children}
    </TextLink>
  );
}
