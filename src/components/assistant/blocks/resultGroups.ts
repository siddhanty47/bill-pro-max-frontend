import type { ChatPart } from '../useAssistantTurn';

type DisplayPart = Extract<ChatPart, { kind: 'display' }>;

/** One saved or read record: a card, maybe with its tables (a challan and its items). */
function isRecord(part: ChatPart | undefined): part is DisplayPart {
  return (
    part?.kind === 'display' &&
    part.blocks[0]?.type === 'card' &&
    part.blocks.slice(1).every(b => b.type === 'table')
  );
}

/**
 * The records shown together with the part at `index`: two or more in a row become one compact
 * list, drawn at the first. `null`: not in such a run. `[]`: already drawn by an earlier part.
 */
export function recordRun(parts: ChatPart[], index: number): DisplayPart[] | null {
  if (!isRecord(parts[index])) return null;
  if (isRecord(parts[index - 1])) return [];
  const run: DisplayPart[] = [];
  for (let i = index; isRecord(parts[i]); i++) run.push(parts[i] as DisplayPart);
  return run.length > 1 ? run : null;
}
