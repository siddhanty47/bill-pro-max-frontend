/**
 * @file App shell: header (brand, global search, business menu, assistant,
 * notifications, account menu) and the grouped sidebar navigation.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useRecordNavHistory } from '../navigation/navHistory';
import { useScrollRestoration } from '../navigation/useScrollRestoration';
import { EdgeSwipeBack } from '../navigation/EdgeSwipeBack';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../theme/useTheme';
import { THEME_PREFERENCES, type ThemePreference } from '../theme/theme';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { IosInstallSheet } from './pwa/IosInstallSheet';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { NotificationBell } from './NotificationBell';
import { WebSocketProvider } from '../context/WebSocketContext';
import { useGetNavCountsQuery } from '../api/dashboardApi';
import { useSearchIndexSync } from '../hooks/useSearchIndexSync';
import AssistantPanel from './assistant/AssistantPanel';
import AssistantPageContextProvider from './assistant/AssistantPageContextProvider';
import AssistantChatProvider from './assistant/AssistantChatProvider';
import { FlightLayer } from './flight/FlightLayer';
import EmbedBridge from './assistant/EmbedBridge';
import { isEmbedded } from '../lib/embed';
import AiWorkspace from './assistant/AiWorkspace';
import type { AppFrameHandle } from './assistant/AppFrame';
import { AppNavigateContext } from './appNavigate';
import { useAssistantMode } from '../hooks/useAssistantMode';
import { LookAround } from './lookAround/LookAround';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { AssistantPageContext } from '../types';
import { GlobalSearch } from './GlobalSearch/GlobalSearch';
import { AccessGate } from '../access/AccessGate';
import { useAccess } from '../access/AccessContext';
import { RoleOutlet } from '../access/RoleOutlet';
import {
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
} from './ui';
import { NAV_COUNTS_POLL_MS } from './shell/navConfig';
import { useNavGroups } from './shell/useNavGroups';
import { PageTitleProvider } from './shell/PageTitleContext';
import { BackProvider } from './shell/BackProvider';
import { PhoneTopBar } from './shell/PhoneTopBar';
import { BottomNav } from './shell/BottomNav';
import { PhonePanels } from './shell/PhonePanels';
import { BusinessAvatar, UserAvatar } from './shell/avatars';
import styles from './Layout.module.css';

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

/** The shell, for the signed-in person's role in the open business */
export function Layout() {
  return (
    <AccessGate>
      <Shell />
    </AccessGate>
  );
}

function Shell() {
  const navGroups = useNavGroups();
  const { user, logout } = useAuth();
  const installPrompt = useInstallPrompt();
  const [isInstallSheetOpen, setIsInstallSheetOpen] = useState(false);
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();
  const { businesses, currentBusiness, currentBusinessId, selectBusiness, hasMultipleBusinesses } =
    useCurrentBusiness();
  const access = useAccess();
  // The employee role sees only its own attendance: no counts, no search
  const ownOnly = !access.can('read', 'challan');
  const hasAssistant = access.can('read', 'business');
  // Polls so badges catch up with other members' changes (no refetch-on-focus listeners).
  const { data: navCounts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || ownOnly,
    pollingInterval: NAV_COUNTS_POLL_MS,
  });
  const location = useLocation();
  // Back like a native app: remember each screen, restore scroll on back (navigation/)
  const mainRef = useRef<HTMLElement>(null);
  useRecordNavHistory();
  useScrollRestoration(mainRef);
  // Drawer: only reachable in the desktop shell at phone width (the AI-mode app frame).
  const [rolls, setRolls] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const embedded = isEmbedded();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [assistantMode, setAssistantMode] = useAssistantMode();
  const aiMode = !embedded && hasAssistant && assistantMode === 'ai';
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

  // Phones get their own shell: top bar, bottom bar and URL-tied panels (src/components/shell).
  const phoneShell = isPhone && !embedded && !aiMode;

  useEffect(() => {
    if (!phoneShell) return;
    document.body.setAttribute('data-phone-shell', '');
    return () => document.body.removeAttribute('data-phone-shell');
  }, [phoneShell]);

  const otherBusinesses = businesses.filter(b => b._id !== currentBusiness?._id);

  const phone = (
    <div className={`${styles.layout} ${styles.phoneLayout}`}>
      <PhoneTopBar />
      <div className={styles.mainContainer}>
        <main ref={mainRef} className={styles.content}>
          <RoleOutlet />
        </main>
      </div>
      <BottomNav />
      <EdgeSwipeBack />
      <PhonePanels />
    </div>
  );

  const desktop = (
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
          {!embedded && (
            <Link to="/" title="Home" className={styles.home} onClick={() => setRolls(n => n + 1)}>
              <Brand collapseName rolls={rolls} />
            </Link>
          )}
          {!embedded && !isPhone && hasAssistant && (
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

        {/* The AI-mode frame keeps only the menu button: the parent header has the rest. */}
        {!embedded && (
          <>
            <div className={styles.headerSearch} data-look="search">
              {!ownOnly && <GlobalSearch />}
            </div>

            <div className={styles.headerActions}>
              {currentBusiness && (
                <Menu
                  className={styles.businessControl}
                  aria-label="Business"
                  trigger={props => (
                    <Button
                      variant="ghost"
                      className={styles.businessTrigger}
                      data-look="business"
                      aria-label={currentBusiness.name}
                      {...props}
                    >
                      <BusinessAvatar business={currentBusiness} size="sm" />
                      <span className={styles.businessName}>{currentBusiness.name}</span>
                      <Icon
                        name="chevron-down"
                        size={12}
                        className={
                          props['aria-expanded']
                            ? styles.businessChevronOpen
                            : styles.businessChevron
                        }
                      />
                    </Button>
                  )}
                >
                  <MenuLabel>{currentBusiness.name}</MenuLabel>
                  {access.manages &&
                    (aiMode ? (
                      <MenuItem onSelect={() => toFrame('/business')}>Settings</MenuItem>
                    ) : (
                      <MenuItem to="/business">Settings</MenuItem>
                    ))}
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

              {!aiMode && hasAssistant && (
                <Button
                  variant="ai"
                  icon="spark"
                  collapseLabel
                  data-look="assistant"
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
                    <UserAvatar user={user} />
                  </IconButton>
                )}
              >
                {user?.email && <MenuLabel>{user.email}</MenuLabel>}
                {aiMode ? (
                  <MenuItem onSelect={() => toFrame('/profile')}>Profile</MenuItem>
                ) : (
                  <MenuItem to="/profile">Profile</MenuItem>
                )}
                <MenuDivider />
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
          </>
        )}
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
              data-look="menu"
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

            <main ref={mainRef} className={styles.content}>
              <RoleOutlet />
            </main>

            {!embedded && hasAssistant && (
              <AssistantPanel open={isAssistantOpen} onClose={() => setIsAssistantOpen(false)} />
            )}
          </>
        )}
      </div>
    </div>
  );

  // Only the phone shell has a top bar to show the page title (desktop and the AI-mode frame
  // keep PageHeader's own heading).
  const shell = (
    <BackProvider>
      {phoneShell ? <PageTitleProvider>{phone}</PageTitleProvider> : desktop}
      {!embedded && !aiMode && hasAssistant && <LookAround phone={phoneShell} />}
      {!embedded && !aiMode && <FlightLayer />}
    </BackProvider>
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
