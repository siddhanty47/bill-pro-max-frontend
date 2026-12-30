/**
 * @fileoverview Detail page building blocks
 * @description `DetailPageShell` (back link with optional prev/next record pager, title + status
 * chip, summary strip, primary / Edit / More actions with a phone bottom bar, optional tabs),
 * `DetailSection` (a kit Card) and `DetailField` (a read-only label/value row).
 * Rules: docs/features/detail-pages-ui.md.
 * Built on the ui kit; see the "Detail page" recipe in the frontend-design skill.
 */
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  ActionMenu,
  ActionTiles,
  BackLink,
  Button,
  Card,
  ErrorMessage,
  NotAdded,
  PageHeader,
  PhoneActionBar,
  Skeleton,
  SkeletonGroup,
  StatusChip,
  SummaryStrip,
  TabPanel,
  Tabs,
  type ActionItem,
  type IconName,
  type SummaryItem,
} from './ui';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { Tone } from './ui/status';
import { DeckContext, useCardActive } from './recordCard';
import { RecordPager } from './RecordPager';
import { RecordSwipeZone } from './RecordSwipeZone';
import styles from './DetailPageShell.module.css';

// ─── DetailPageShell ────────────────────────────────────────────────

export interface DetailTab {
  id: string;
  label: string;
  /** Shown after the label (e.g. number of bills) */
  count?: number;
}

/** The one primary action of a page (Confirm, Mark paid, Issue…). */
export interface DetailPrimaryAction {
  label: string;
  onClick: () => void;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Why it is unavailable; the button stays focusable and shows this */
  disabledReason?: string;
}

/** Page actions: one primary, Edit, the rest under More (see docs/features/detail-pages-ui.md). */
export interface DetailActions {
  primary?: DetailPrimaryAction;
  edit?: { onClick: () => void; label?: string };
  more?: ActionItem[];
  /** Phones: a phone number to ring, as a "Call" tile */
  call?: string;
}

export interface DetailPageShellProps {
  /** Page title (entity name / number) */
  title: string;
  /** Lifecycle status, rendered once as a StatusChip beside the title */
  status?: string;
  /** Only for non-lifecycle statuses; lifecycle tones come from ui/status.ts */
  statusTone?: Tone;
  /** Path to navigate back to (e.g. "/inventory") */
  backTo: string;
  /** Label for the back link (e.g. "Inventory") */
  backLabel: string;
  /** Singular noun (e.g. "challan"). When set, a prev/next RecordPager renders right of the back link. */
  recordNoun?: string;
  /** Whether data is loading */
  isLoading?: boolean;
  /** Spinner message while loading (default "Loading…") */
  loadingLabel?: string;
  /** Error object from RTK Query (rendered via ErrorMessage) */
  error?: unknown;
  /** Retry callback for error state */
  onRetry?: () => void;
  /** Primary + Edit + More. Phones: primary in the bottom bar, the rest as labelled tiles. */
  actions?: DetailActions;
  /** 3–5 key facts under the header */
  summary?: SummaryItem[];
  /** Why the record cannot be edited; shows a Locked chip and hides Edit */
  locked?: string;
  /** Tabs under the header; `children` is the active tab's content */
  tabs?: DetailTab[];
  /** Active tab id. Omit it for uncontrolled tabs (start on the first, switch internally). */
  activeTab?: string;
  /** Called with the new tab id (controlled or not) */
  onTabChange?: (id: string) => void;
  /** Unique per page; wires tabs to the panel (default "detail") */
  idPrefix?: string;
  /** Main column content */
  children?: ReactNode;
}

export function DetailPageShell({
  title,
  status,
  statusTone,
  backTo,
  backLabel,
  recordNoun,
  isLoading,
  loadingLabel,
  error,
  onRetry,
  actions,
  summary,
  locked,
  tabs,
  activeTab,
  onTabChange,
  idPrefix: pagePrefix = 'detail',
  children,
}: DetailPageShellProps) {
  const [ownTab, setOwnTab] = useState(tabs?.[0]?.id);
  const phone = useMediaQuery(PHONE_QUERY);
  const deck = useContext(DeckContext);
  // A page behind the open record: its tabs keep their own ids and leave the slide alone
  const active = useCardActive();
  const idPrefix = active ? pagePrefix : `${pagePrefix}-behind`;
  const showBar = phone && !!actions?.primary && !isLoading && !error;

  const topRow = (
    <div className={styles.topRow}>
      <BackLink to={backTo} label={backLabel} />
      {recordNoun && !phone && <RecordPager noun={recordNoun} />}
    </div>
  );

  if (isLoading) {
    return (
      <div className={styles.page}>
        {topRow}
        <RecordSwipeZone>
          <PageHeader title={title} />
          <SkeletonGroup label={loadingLabel ?? 'Loading…'} className={styles.loading}>
            <Card>
              <div className={styles.boneFacts}>
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className={styles.boneFact}>
                    <Skeleton className={styles.boneLabel} />
                    <Skeleton className={styles.boneValue} />
                  </div>
                ))}
              </div>
            </Card>
            <div className={styles.boneTabs}>
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </div>
            <Card>
              <div className={styles.boneRows}>
                {[0, 1, 2, 3, 4].map(i => (
                  <div key={i} className={styles.boneRow}>
                    <Skeleton className={styles.boneLabel} />
                    <Skeleton className={styles.boneValue} />
                  </div>
                ))}
              </div>
            </Card>
          </SkeletonGroup>
        </RecordSwipeZone>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        {topRow}
        <RecordSwipeZone>
          <PageHeader title={title} />
          <ErrorMessage error={error} onRetry={onRetry} />
        </RecordSwipeZone>
      </div>
    );
  }

  const currentTab = activeTab ?? (tabs?.some(t => t.id === ownTab) ? ownTab : tabs?.[0]?.id);
  const changeTab = (id: string) => {
    setOwnTab(id);
    onTabChange?.(id);
  };

  const edit = locked ? undefined : actions?.edit;
  const primary = actions?.primary;
  const primaryButton = primary && (
    <Button
      variant="primary"
      icon={primary.icon}
      loading={primary.loading}
      aria-disabled={primary.disabled || undefined}
      title={primary.disabled ? primary.disabledReason : undefined}
      onClick={() => {
        if (!primary.disabled) primary.onClick();
      }}
    >
      {primary.label}
    </Button>
  );
  const editButton = edit && (
    <Button icon="edit" onClick={edit.onClick}>
      {edit.label ?? 'Edit'}
    </Button>
  );
  const moreMenu = actions?.more && actions.more.length > 0 && <ActionMenu items={actions.more} />;
  // Phones write the actions out under the key facts; the primary stays in the bottom bar.
  const tiles: ActionItem[] = [
    ...(edit
      ? [
          {
            id: 'edit',
            label: edit.label ?? 'Edit',
            icon: 'edit' as const,
            onSelect: edit.onClick,
          },
        ]
      : []),
    ...(actions?.call
      ? [
          {
            id: 'call',
            label: 'Call',
            icon: 'phone' as const,
            onSelect: () => window.location.assign(`tel:${actions.call!.replace(/\s+/g, '')}`),
          },
        ]
      : []),
    ...(actions?.more ?? []),
  ];

  const headerContent =
    !phone && (primaryButton || editButton || moreMenu) ? (
      <>
        {primaryButton}
        {editButton}
        {moreMenu}
      </>
    ) : undefined;

  const badge =
    status || locked ? (
      <>
        {status && <StatusChip status={status} tone={statusTone} />}
        {locked && (
          <StatusChip status="locked" tone="neutral" title={locked}>
            Locked
          </StatusChip>
        )}
      </>
    ) : undefined;

  return (
    <div className={styles.page}>
      {topRow}

      <RecordSwipeZone>
        {phone ? (
          <>
            <PageHeader title={title} />
            <div className={styles.state}>
              <div className={styles.chips}>{badge}</div>
              {recordNoun && !deck?.ownsPager && <RecordPager noun={recordNoun} hideWithoutList />}
            </div>
            {locked && <p className={styles.locked}>{locked}</p>}
          </>
        ) : (
          <PageHeader title={title} badge={badge} subtitle={locked} actions={headerContent} />
        )}

        {summary && summary.length > 0 && (
          <SummaryStrip items={summary} aria-label={`${title} summary`} lead />
        )}

        {phone && tiles.length > 0 && (
          <div className={styles.tiles}>
            <ActionTiles items={tiles} />
          </div>
        )}
      </RecordSwipeZone>

      {tabs && currentTab ? (
        <>
          <Tabs idPrefix={idPrefix} tabs={tabs} activeTab={currentTab} onChange={changeTab} />
          <TabPanel idPrefix={idPrefix} tabId={currentTab} className={styles.main} swipe={active}>
            {children}
          </TabPanel>
        </>
      ) : (
        <div className={styles.main}>{children}</div>
      )}

      {showBar && (
        <PhoneActionBar reason={primary?.disabled ? primary.disabledReason : undefined}>
          {primaryButton}
        </PhoneActionBar>
      )}
    </div>
  );
}

// ─── DetailSection ──────────────────────────────────────────────────

export interface DetailSectionProps {
  /** Card title (sentence case) */
  title: string;
  /** Count pill after the title */
  count?: number;
  /** Right of the title, e.g. an "Add site" Button */
  actions?: ReactNode;
  /** Default true. Pass false when the body is a table. */
  padded?: boolean;
  children: ReactNode;
}

/** True inside a section body that is one shared `<dl>` of DetailField rows. */
const InFieldList = createContext(false);

/** Children flattened through fragments, without null/false/true. */
function flatChildren(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap(child =>
    isValidElement(child) && child.type === Fragment
      ? flatChildren((child as ReactElement<{ children?: ReactNode }>).props.children)
      : [child]
  );
}

function isFieldList(children: ReactNode) {
  const items = flatChildren(children);
  return (
    items.length > 0 &&
    items.every(
      item =>
        isValidElement(item) &&
        item.type === DetailField &&
        !!(item as ReactElement<DetailFieldProps>).props.label
    )
  );
}

/**
 * A detail-page section: a kit Card whose body fits DetailField rows. When every
 * child is a labelled DetailField the body is a single `<dl>` of rows.
 */
export function DetailSection({
  title,
  count,
  actions,
  padded = true,
  children,
}: DetailSectionProps) {
  return (
    <Card title={title} count={count} actions={actions} padded={false}>
      {!padded ? (
        <InFieldList.Provider value={false}>{children}</InFieldList.Provider>
      ) : isFieldList(children) ? (
        <dl className={styles.sectionBody}>
          <InFieldList.Provider value>{children}</InFieldList.Provider>
        </dl>
      ) : (
        <div className={styles.sectionBody}>
          <InFieldList.Provider value={false}>{children}</InFieldList.Provider>
        </div>
      )}
    </Card>
  );
}

// ─── DetailField ────────────────────────────────────────────────────

export interface DetailFieldProps {
  /** Field label (sentence case). Empty → the value spans the full row. */
  label: string;
  /** Field value — any renderable content */
  value?: ReactNode;
  /** Text shown when value is nullish or empty string (default: "Not added") */
  emptyText?: string;
  /** Monospace value: codes, phone, GST, amounts, quantities */
  mono?: boolean;
  /** Short muted line under the value (e.g. what a setting does and its default) */
  hint?: string;
}

const isEmptyValue = (value: ReactNode) => value === undefined || value === null || value === '';

/**
 * A label/value row: a `<div>` group inside a DetailSection's `<dl>`, or its own
 * `<dl>` elsewhere.
 */
export function DetailField({
  label,
  value,
  emptyText = 'Not added',
  mono = false,
  hint,
}: DetailFieldProps) {
  const inList = useContext(InFieldList);
  const isEmpty = isEmptyValue(value);

  const content = isEmpty ? <NotAdded>{emptyText}</NotAdded> : value;

  const valueClass = [styles.value, mono ? `mono ${styles.monoValue}` : '']
    .filter(Boolean)
    .join(' ');

  // A DetailField nested inside this value (or inside a section in it) is not a row
  // of this list: reset the context so it renders its own <dl>.
  const body = (
    <InFieldList.Provider value={false}>
      {content}
      {hint && <p className={styles.hint}>{hint}</p>}
    </InFieldList.Provider>
  );

  if (!label) {
    return <div className={`${styles.field} ${styles.bare} ${valueClass}`}>{body}</div>;
  }

  const Row = inList ? 'div' : 'dl';
  return (
    <Row className={styles.field}>
      <dt className={styles.label}>{label}</dt>
      <dd className={valueClass}>{body}</dd>
    </Row>
  );
}
