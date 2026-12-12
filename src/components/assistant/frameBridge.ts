/**
 * @file frameBridge
 * @description Typed messages between AI mode (the parent window) and the app embedded in
 * its right panel (a same-origin iframe). Every message is checked: the sender must be this
 * origin (and, for the parent, the frame it embeds), and the payload must match its schema;
 * anything else is ignored. Messages are always posted to this origin, never `'*'`.
 */
import { z } from 'zod';
import type { AssistantPageContext } from '../../types';

/**
 * An in-app path: starts with one `/`, never `//host` or `/\host` (browsers read both as
 * another origin), with no backslash or control character anywhere.
 */
const appPath = z
  .string()
  .max(2000)
  // eslint-disable-next-line no-control-regex
  .regex(/^\/(?![/\\])[^\\\u0000-\u001f]*$/);

const RECORD_TYPES = [
  'party',
  'agreement',
  'quotation',
  'challan',
  'bill',
  'billNote',
  'payment',
  'item',
] as const;

const pageContextSchema = z.object({
  path: appPath,
  tab: z.string().max(40).optional(),
  record: z
    .object({ type: z.enum(RECORD_TYPES), id: z.string().max(64), label: z.string().max(120) })
    .optional(),
  list: z
    .object({
      entity: z.string().max(40),
      filters: z.record(z.string(), z.string().max(60)).optional(),
      search: z.string().max(100).optional(),
    })
    .optional(),
  selected: z
    .object({
      entity: z.string().max(40),
      items: z.array(z.object({ id: z.string().max(64), label: z.string().max(120) })).max(50),
    })
    .optional(),
});

const parentToFrame = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bpm:navigate'), to: appPath }),
  z.object({ type: z.literal('bpm:invalidate'), tags: z.array(z.string().max(40)).max(50) }),
  z.object({ type: z.literal('bpm:business'), businessId: z.string().min(1).max(64) }),
]);

const frameToParent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bpm:ready') }),
  z.object({ type: z.literal('bpm:location'), path: appPath }),
  z.object({ type: z.literal('bpm:pageContext'), context: pageContextSchema.nullable() }),
]);

export type ParentToFrame = z.infer<typeof parentToFrame>;
export type FrameToParent =
  | { type: 'bpm:ready' }
  | { type: 'bpm:location'; path: string }
  | { type: 'bpm:pageContext'; context: AssistantPageContext | null };

/** A message from the parent, inside the frame; null unless same origin and well formed. */
export function parseParentMessage(e: MessageEvent): ParentToFrame | null {
  if (e.origin !== window.location.origin) return null;
  const parsed = parentToFrame.safeParse(e.data);
  return parsed.success ? parsed.data : null;
}

/** A message from `frame`, in the parent; null unless it comes from that frame, same origin. */
export function parseFrameMessage(e: MessageEvent, frame: Window | null): FrameToParent | null {
  if (!frame || e.source !== frame || e.origin !== window.location.origin) return null;
  const parsed = frameToParent.safeParse(e.data);
  return parsed.success ? (parsed.data as FrameToParent) : null;
}

export function postToFrame(frame: Window, msg: ParentToFrame): void {
  frame.postMessage(msg, window.location.origin);
}

export function postToParent(msg: FrameToParent): void {
  window.parent.postMessage(msg, window.location.origin);
}
