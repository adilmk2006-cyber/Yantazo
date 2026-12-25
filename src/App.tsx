import { Suspense, lazy, useEffect } from 'react';
import { GameProvider, useGame } from './ui/GameContext';
import { href, useRoute } from './ui/router';
import { ScreenBoundary } from './ui/components/ScreenBoundary';
import { Icon } from './ui/components/Icon';
import { Home } from './ui/screens/Home';
import { EndlessSetup } from './ui/screens/EndlessSetup';
import { WingSetup } from './ui/screens/WingSetup';
import { EndlessSession } from './ui/screens/EndlessSession';
import { DailyScreen } from './ui/screens/Daily';
import { Dashboard } from './ui/screens/Dashboard';
import { HeistScreen } from './ui/screens/Heist';
import { HistoryScreen } from './ui/screens/History';
import { ReplayScreen } from './ui/screens/Replay';
import { ReviewScreen } from './ui/screens/Review';
import { ChallengeScreen, SharedPuzzleScreen } from './ui/screens/Shared';
import { SettingsScreen } from './ui/screens/Settings';
import { TourScreen } from './ui/screens/Tour';
import { openWingRooms } from './ui/sessionConfig';
import { TabBar, TopNav } from './ui/components/Navigation';
import { ShortcutsDialog } from './ui/components/ShortcutsDialog';
import { setShortcutsOpen } from './ui/shortcuts';
import type { NavItem } from './ui/components/Navigation';
import { NARROW, useMediaQuery } from './ui/hooks';

const MysteryList = lazy(() => import('./ui/mysteries/MysteryList'));
const CaseScreen = lazy(() => import('./ui/mysteries/CaseScreen'));

const HOME: NavItem = { path: '/', label: 'Home', icon: 'home' };
const ENDLESS: NavItem = { path: '/endless', label: 'Endless', icon: 'infinity' };
const WING: NavItem = { path: '/curiosities', label: 'Curiosity Wing', short: 'Wing', icon: 'curios' };
const MYSTERIES: NavItem = { path: '/mysteries', label: 'Mysteries', icon: 'mystery' };
const DAILY: NavItem = { path: '/daily', label: 'Daily', icon: 'calendar' };
const HEIST: NavItem = { path: '/heist', label: 'Heist', icon: 'vault' };
const PROGRESS: NavItem = { path: '/dashboard', label: 'Progress', icon: 'chart' };
const HISTORY: NavItem = { path: '/history', label: 'History', icon: 'history' };
const SETTINGS: NavItem = { path: '/settings', label: 'Settings', icon: 'gear' };

function Shell() {
  const route = useRoute();
  const game = useGame();
  const { settings } = game;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.textSize = settings.textSize;
    root.dataset.contrast = settings.highContrast ? 'high' : 'normal';
    root.dataset.palette = settings.palette;
    const reduce = settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    root.dataset.motion = reduce ? 'reduced' : 'full';
  }, [settings.textSize, settings.highContrast, settings.palette, settings.reducedMotion]);

  const first = route.segments[0] ?? '';
  const wingOpen = openWingRooms().length > 0;
  const active = (p: string) => (p === '/' ? first === '' : `/${first}` === p || (p === '/endless' && first === 'play') || (p === '/history' && first === 'replay'));
  const narrow = useMediaQuery(NARROW);
  useEffect(() => {
    document.documentElement.dataset.layout = narrow ? 'narrow' : 'wide';
  }, [narrow]);
  const sections = [HOME, ENDLESS, ...(wingOpen ? [WING] : []), MYSTERIES];

  let screen: React.ReactNode;
  switch (first) {
    case '':
      screen = <Home />;
      break;
    case 'endless':
      screen = <EndlessSetup preset={route.query.get('focus')} />;
      break;
    case 'play':
      screen = <EndlessSession />;
      break;
    case 'curiosities':
      screen = route.segments[1] === 'play' ? <EndlessSession section="wing" /> : <WingSetup preset={route.query.get('focus')} />;
      break;
    case 'daily':
      screen = <DailyScreen />;
      break;
    case 'heist':
      screen = <HeistScreen segments={route.segments} />;
      break;
    case 'dashboard':
      screen = <Dashboard />;
      break;
    case 'history':
      screen = <HistoryScreen />;
      break;
    case 'replay':
      screen = <ReplayScreen refKey={route.segments[1] ?? ''} />;
      break;
    case 'p':
      screen = <SharedPuzzleScreen key={route.segments[1]} code={route.segments[1] ?? ''} />;
      break;
    case 'challenge':
      screen = <ChallengeScreen key={route.segments[1] ?? ''} code={route.segments[1] ?? null} />;
      break;
    case 'review':
      screen = <ReviewScreen />;
      break;
    case 'tour':
      screen = <TourScreen />;
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    case 'mysteries':
      screen = route.segments[1] ? <CaseScreen caseId={route.segments[1]} /> : <MysteryList />;
      break;
    default:
      screen = (
        <div className="screen narrow">
          <h1>Page not found</h1>
          <p>
            <a href={href('/')}>Return to the vault entrance</a>
          </p>
        </div>
      );
  }

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className={`topbar${narrow ? ' is-narrow' : ''}`}>
        <a className="brand" href={href('/')} aria-label="MINDVAULT home">
          <Icon name="vault" size={22} />
          <span>
            MIND<span className="brand-vault">VAULT</span>
          </span>
        </a>
        {!narrow && <TopNav primary={[...sections, DAILY, HEIST, PROGRESS]} more={[HISTORY, SETTINGS]} isActive={active} />}
      </header>
      {game.storageWarning && (
        <div className="banner banner-warning" role="status">
          {game.storageWarning}
        </div>
      )}
      <main id="main" tabIndex={-1}>
        <ScreenBoundary routeKey={route.segments.join('/')}>
          <Suspense fallback={<div className="screen loading">Opening the case files…</div>}>{screen}</Suspense>
        </ScreenBoundary>
      </main>
      <div className="toasts" aria-live="polite" aria-atomic="false">
        {game.toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`} role="status">
            <Icon name={t.tone === 'success' ? 'trophy' : t.tone === 'warning' ? 'flame' : 'bulb'} className="toast-icon" />
            <div>
              <strong>{t.title}</strong>
              {t.body && <p>{t.body}</p>}
            </div>
            <button type="button" className="icon-btn" onClick={() => game.dismissToast(t.id)} aria-label="Dismiss notification">
              <Icon name="cross" size={16} />
            </button>
          </div>
        ))}
      </div>
      {narrow && <TabBar tabs={sections} challenges={[DAILY, HEIST]} more={[PROGRESS, HISTORY, SETTINGS]} isActive={active} />}
      <footer className="footer">
        <p>MINDVAULT generates every endless puzzle locally from verified rule systems. Statistics are for practice and fun — they are not an IQ score or a validated measure of intelligence.</p>
        <button type="button" className="link-btn" onClick={() => setShortcutsOpen(true)}>
          Keyboard shortcuts
        </button>
      </footer>
      {/* after the footer, so the bar at the bottom never covers its last line */}
      {narrow && <div className="tabbar-spacer" aria-hidden="true" />}
      <ShortcutsDialog />
    </>
  );
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  );
}
