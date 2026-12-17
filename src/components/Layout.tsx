/**
 * @file App shell: header (brand, global search, business menu, assistant,
 * notifications, account menu) and the grouped sidebar navigation.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../theme/useTheme';
import { THEME_PREFERENCES, type ThemePreference } from '../theme/theme';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { IosInstallSheet } from './pwa/IosInstallSheet';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { NotificationBell } from './NotificationBell';
import { WebSocketProvider } from '../context/WebSocketContext';
import { useGetNavCountsQuery } from '../api/dashboardApi';
import type { NavCounts } from '../types';
import { useSearchIndexSync } from '../hooks/useSearchIndexSync';
import AssistantPanel from './assistant/AssistantPanel';
import AssistantPageContextProvider from './assistant/AssistantPageContextProvider';
import AssistantChatProvider from './assistant/AssistantChatProvider';
import EmbedBridge from './assistant/EmbedBridge';
import { isEmbedded } from '../lib/embed';
import AiWorkspace from './assistant/AiWorkspace';
import type { AppFrameHandle } from './assistant/AppFrame';
import { AppNavigateContext } from './appNavigate';
import { useAssistantMode } from '../hooks/useAssistantMode';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { AssistantPageContext } from '../types';
import { GlobalSearch } from './GlobalSearch/GlobalSearch';
import {
  Avatar,
  Brand,
  Switch,
  Button,
  Icon,
  IconButton,
  Menu,
  MenuDivider,
  MenuItem,
  MenuLabel,
  NavCount,
  type IconName,
} from './ui';
import styles from './Layout.module.css';

type NavCountSpec = {
  value?: number;
  label?: string;
  tone?: 'neutral' | 'danger';
  description?: string;
};
type NavItem = {
  path: string;
  label: string;
  icon: IconName;
  count?: (c: NavCounts) => NavCountSpec | undefined;
};
type NavGroup = { label?: string; items: NavItem[] };

/** Sidebar badge refresh interval. */
const NAV_COUNTS_POLL_MS = 5 * 60_000;

/** Sidebar navigation. Add a page here (and its route in App.tsx). */
const navGroups: NavGroup[] = [
  { items: [{ path: '/', label: 'Dashboard', icon: 'dashboard' }] },
  {
    label: 'Yard',
    items: [
      {
        path: '/inventory',
        label: 'Inventory',
        icon: 'inventory',
        count: c => ({ value: c.inventory }),
      },
      { path: '/parties', label: 'Parties', icon: 'parties', count: c => ({ value: c.parties }) },
      {
        path: '/agreements',
        label: 'Agreements',
        icon: 'agreements',
        count: c => ({ value: c.agreements }),
      },
    ],
  },
  {
    label: 'Paperwork',
    items: [
      {
        path: '/challans',
        label: 'Challans',
        icon: 'challans',
        count: c => ({ value: c.draftChallans, label: 'draft', description: 'draft challans' }),
      },
      {
        path: '/bills',
        label: 'Bills',
        icon: 'bills',
        count: c => ({
          value: c.overdueBills,
          label: 'overdue',
          tone: 'danger',
          description: 'overdue bills',
        }),
      },
      {
        path: '/bill-notes',
        label: 'Notes',
        icon: 'notes',
        count: c => ({ value: c.draftNotes, label: 'draft', description: 'draft notes' }),
      },
      { path: '/payments', label: 'Payments', icon: 'payments' },
    ],
  },
  {
    label: 'Business',
    items: [
      { path: '/reports', label: 'Reports', icon: 'reports' },
      { path: '/team', label: 'Team', icon: 'team' },
      { path: '/year-close', label: 'Year close', icon: 'lock' },
    ],
  },
];

/** Mounts the search-index sync hook inside WebSocketProvider (Layout itself sits outside it). */
function SearchIndexSync() {
  useSearchIndexSync();
  return null;
}

const THEME_LABEL: Record<ThemePreference, string> = {
  system: 'Same as device',
  light: 'Light',
  dark: 'Dark',
};

/** The app inside AI mode's right panel: no assistant of its own, only the bridge to the parent. */
function EmbeddedScope({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <EmbedBridge />
    </>
  );
}

export function Layout() {
  const location = useLocation();
  const { user, logout } = useAuth();
  const installPrompt = useInstallPrompt();
  const [isInstallSheetOpen, setIsInstallSheetOpen] = useState(false);
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();
  const { businesses, currentBusiness, currentBusinessId, selectBusiness, hasMultipleBusinesses } =
    useCurrentBusiness();
  // Polls so badges catch up with other members' changes (no refetch-on-focus listeners).
  const { data: navCounts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
    pollingInterval: NAV_COUNTS_POLL_MS,
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const embedded = isEmbedded();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [assistantMode, setAssistantMode] = useAssistantMode();
  const aiMode = !embedded && assistantMode === 'ai';
  const frameRef = useRef<AppFrameHandle>(null);
  const [frameContext, setFrameContext] = useState<AssistantPageContext | null>(null);
  const toFrame = useCallback((to: string) => frameRef.current?.navigate(to), []);
  const invalidateFrame = useCallback((tags: string[]) => frameRef.current?.invalidate(tags), []);

  // Close sidebar on route change (mobile) — adjust state during render.
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    setIsSidebarOpen(false);
  }

  const userInitials = (() => {
    if (user?.firstName && user?.lastName) {
      return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
    }
    if (user?.name) {
      const parts = user.name.trim().split(/\s+/);
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return parts[0][0].toUpperCase();
    }
    if (user?.email) return user.email[0].toUpperCase();
    return '?';
  })();

  const otherBusinesses = businesses.filter(b => b._id !== currentBusiness?._id);

  const shell = (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerBrand}>
          <IconButton
            label="Toggle navigation"
            icon="menu"
            className={styles.hamburger}
            aria-expanded={isSidebarOpen}
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          />
          <Brand collapseName />
          {!embedded && !isPhone && (
            <Switch
              label="Assistant mode"
              icon="spark"
              tone="ai"
              className={styles.modeSwitch}
              checked={aiMode}
              onChange={on => setAssistantMode(on ? 'ai' : 'classic')}
            />
          )}
        </div>

        <div className={styles.headerSearch}>
          <GlobalSearch />
        </div>

        <div className={styles.headerActions}>
          {currentBusiness && !embedded && (
            <Menu
              className={styles.businessControl}
              aria-label="Business"
              trigger={props => (
                <Button
                  variant="ghost"
                  className={styles.businessTrigger}
                  aria-label={currentBusiness.name}
                  {...props}
                >
                  <Avatar
                    initials={currentBusiness.name.trim().charAt(0).toUpperCase()}
                    size="sm"
                    variant="business"
                  />
                  <span className={styles.businessName}>{currentBusiness.name}</span>
                  <Icon
                    name="chevron-down"
                    size={12}
                    className={
                      props['aria-expanded'] ? styles.businessChevronOpen : styles.businessChevron
                    }
                  />
                </Button>
              )}
            >
              <MenuLabel>{currentBusiness.name}</MenuLabel>
              {aiMode ? (
                <MenuItem onSelect={() => toFrame('/business')}>Settings</MenuItem>
              ) : (
                <MenuItem to="/business">Settings</MenuItem>
              )}
              {hasMultipleBusinesses && otherBusinesses.length > 0 && (
                <>
                  <MenuDivider />
                  <MenuLabel>Switch business</MenuLabel>
                  {otherBusinesses.map(b => (
                    <MenuItem key={b._id} onSelect={() => selectBusiness(b._id)}>
                      {b.name}
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
          )}

          {!embedded && !aiMode && (
            <Button
              variant="ai"
              icon="spark"
              collapseLabel
              aria-pressed={isAssistantOpen}
              onClick={() => setIsAssistantOpen(v => !v)}
            >
              Assistant
            </Button>
          )}

          <NotificationBell />

          <Menu
            className={styles.profileControl}
            aria-label="Account"
            trigger={props => (
              <IconButton label="Account" {...props}>
                <Avatar initials={userInitials} />
              </IconButton>
            )}
          >
            {user?.email && <MenuLabel>{user.email}</MenuLabel>}
            {user?.email && <MenuDivider />}
            <MenuLabel>Theme</MenuLabel>
            {THEME_PREFERENCES.map(pref => (
              <MenuItem
                key={pref}
                unread={pref === themePreference}
                aria-current={pref === themePreference ? 'true' : undefined}
                onSelect={() => setThemePreference(pref)}
              >
                {THEME_LABEL[pref]}
              </MenuItem>
            ))}
            <MenuDivider />
            {installPrompt.mode !== 'none' && (
              <MenuItem
                onSelect={() =>
                  installPrompt.mode === 'ios'
                    ? setIsInstallSheetOpen(true)
                    : void installPrompt.install()
                }
              >
                Install app
              </MenuItem>
            )}
            <MenuItem onSelect={() => void logout()}>Log out</MenuItem>
          </Menu>
          <IosInstallSheet
            isOpen={isInstallSheetOpen}
            onClose={() => setIsInstallSheetOpen(false)}
          />
        </div>
      </header>

      <div className={styles.mainContainer}>
        {aiMode ? (
          <AiWorkspace frameRef={frameRef} onPageContext={setFrameContext} />
        ) : (
          <>
            {isSidebarOpen && (
              <div className={styles.sidebarOverlay} onClick={() => setIsSidebarOpen(false)} />
            )}
            <nav
              aria-label="Main"
              className={`${styles.sidebar} ${isSidebarOpen ? styles.sidebarOpen : ''}`}
            >
              {navGroups.map((group, i) => (
                <div key={group.label ?? i} className={styles.navGroup}>
                  {group.label && <div className={styles.navLabel}>{group.label}</div>}
                  <ul>
                    {group.items.map(item => (
                      <li key={item.path}>
                        <NavLink
                          to={item.path}
                          end={item.path === '/'}
                          className={({ isActive }) =>
                            isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <Icon
                                name={item.icon}
                                size={17}
                                className={isActive ? styles.navIconActive : undefined}
                              />
                              {item.label}
                              {navCounts && item.count && <NavCount {...item.count(navCounts)} />}
                            </>
                          )}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>

            <main className={styles.content}>
              <Outlet />
            </main>

            {!embedded && (
              <AssistantPanel open={isAssistantOpen} onClose={() => setIsAssistantOpen(false)} />
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <WebSocketProvider>
      <SearchIndexSync />
      <AssistantPageContextProvider>
        {embedded ? (
          <EmbeddedScope>{shell}</EmbeddedScope>
        ) : (
          <AssistantChatProvider
            {...(aiMode
              ? { pageContextOverride: frameContext, onInvalidate: invalidateFrame }
              : {})}
          >
            <AppNavigateContext.Provider value={aiMode ? toFrame : null}>
              {shell}
            </AppNavigateContext.Provider>
          </AssistantChatProvider>
        )}
      </AssistantPageContextProvider>
    </WebSocketProvider>
  );
}
