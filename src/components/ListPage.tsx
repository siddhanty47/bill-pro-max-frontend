/**
 * @fileoverview The frame of every list page (rules: docs/features/list-pages-ui.md)
 * @description Desktop: title, labelled menus (Tools, Reports), the create button; the page's
 * figures; tabs if it has any; the list. Phones: the title and "New" sit in the top bar, the
 * list comes first, and the figures and every tool and report are written out on an Overview
 * tab, the last one, so nothing hides behind a ⋯.
 */
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import {
  ActionList,
  ActionMenu,
  PageHeader,
  TabPanel,
  Tabs,
  type ActionItem,
  type CreateButtonProps,
  type Tab,
} from './ui';
import styles from './ListPage.module.css';

const OVERVIEW = 'overview';

export type ListPageProps = {
  title: string;
  /** Phones: the "New" button in the top bar */
  create?: CreateButtonProps;
  /** Desktop: the create button(s), last in the header */
  primary?: ReactNode;
  /** The page's other actions, in named groups ("Tools", "Reports"); empty groups are dropped */
  menus?: { label: string; items: ActionItem[] }[];
  /** Key figures: above the list on desktop, on the Overview tab on phones */
  figures?: ReactNode;
  /** Unique per page; wires tabs to panels */
  idPrefix: string;
  /** The page's own tabs (first = the list itself). Without them phones name the list tab `title`. */
  tabs?: Tab[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  /** The active tab's content */
  children: ReactNode;
};

export function ListPage({
  title,
  create,
  primary,
  menus = [],
  figures,
  idPrefix,
  tabs = [],
  activeTab,
  onTabChange,
  children,
}: ListPageProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [searchParams, setSearchParams] = useSearchParams();
  const groups = menus.filter(m => m.items.length > 0);

  const hasOverview = phone && (!!figures || groups.length > 0);
  const ownTabs = tabs.length > 0 ? tabs : [{ id: 'list', label: title }];
  const shownTabs = hasOverview
    ? [...ownTabs, { id: OVERVIEW, label: 'Overview' }]
    : tabs.length > 0
      ? tabs
      : [];
  const onOverview = hasOverview && searchParams.get('tab') === OVERVIEW;
  const active = onOverview ? OVERVIEW : (activeTab ?? ownTabs[0].id);

  const changeTab = (id: string) => {
    if (id === OVERVIEW) setSearchParams({ tab: OVERVIEW }, { replace: true });
    else if (onTabChange) onTabChange(id);
    else setSearchParams({}, { replace: true });
  };

  return (
    <div className={shownTabs.length > 0 ? styles.page : undefined}>
      <PageHeader
        title={title}
        create={create}
        primary={primary}
        actions={
          !phone && groups.length > 0 ? (
            <>
              {groups.map(g => (
                <ActionMenu key={g.label} label={g.label} items={g.items} showLabel />
              ))}
            </>
          ) : undefined
        }
      />
      {!phone && figures}
      {shownTabs.length > 0 ? (
        <>
          <Tabs idPrefix={idPrefix} tabs={shownTabs} activeTab={active} onChange={changeTab} />
          <TabPanel idPrefix={idPrefix} tabId={active}>
            {onOverview ? (
              <div className={styles.overview}>
                {figures && <div>{figures}</div>}
                {groups.map(g => (
                  <ActionList key={g.label} title={g.label} items={g.items} />
                ))}
              </div>
            ) : (
              children
            )}
          </TabPanel>
        </>
      ) : (
        children
      )}
    </div>
  );
}
