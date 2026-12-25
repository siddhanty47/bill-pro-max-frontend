/**
 * Lets a `TabPanel` find its `Tabs` (same `idPrefix`): their order for the slide direction and
 * swipe, and `onChange` to move to a neighbour. `Tabs` registers while mounted.
 */
export type TabsEntry = { ids: string[]; onChange: (id: string) => void };

const registry = new Map<string, TabsEntry>();

/** Registers the tabs under `prefix`; returns the unregister function. */
export function registerTabs(prefix: string, entry: TabsEntry): () => void {
  registry.set(prefix, entry);
  return () => {
    if (registry.get(prefix) === entry) registry.delete(prefix);
  };
}

export function tabsFor(prefix: string): TabsEntry | undefined {
  return registry.get(prefix);
}
