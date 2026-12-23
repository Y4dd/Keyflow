import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { useRoute, useShellStore, type JamPanel, type Route } from './state/route.ts'
import { useDrillStage } from './state/session.ts'
import { useTakesStore } from './state/takes.ts'
import { today, useTodayStore } from './state/today.ts'
import { CalibrationPanel } from './ui/CalibrationPanel.tsx'
import { ChordAlong } from './ui/ChordAlong.tsx'
import { DataPanel } from './ui/DataPanel.tsx'
import { DayNote } from './ui/DayNote.tsx'
import { Dock } from './ui/Dock.tsx'
import { DrillPanel } from './ui/DrillPanel.tsx'
import { Boundary, Failed } from './ui/Failed.tsx'
import { GrooveNote, Mix, StopGroove } from './ui/GroovePanel.tsx'
import { JamChart } from './ui/JamChart.tsx'
import { KeysHelp } from './ui/KeysHelp.tsx'
import { LicksPanel } from './ui/LicksPanel.tsx'
import { MidiPanel } from './ui/MidiPanel.tsx'
import { MoreBelow } from './ui/MoreBelow.tsx'
import { SetupSticker } from './ui/SetupSteps.tsx'
import { SoundStatus } from './ui/SoundPanel.tsx'
import { SongNote, TakesPanel } from './ui/TakesPanel.tsx'
import { Welcome } from './ui/Welcome.tsx'

// A literal false in production builds, so the inspector isn't bundled there.
const Inspector = __KEYFLOW_DEV_TOOLS__
  ? lazy(() => import('./dev/Inspector.tsx').then((m) => ({ default: m.Inspector })))
  : null
// Dev tools only too: a screen made to throw as it draws (e2e).
const Break = __KEYFLOW_DEV_TOOLS__
  ? lazy(() => import('./dev/Break.tsx').then((m) => ({ default: m.Break })))
  : null
const breakable = (at: string) =>
  Break && (
    <Suspense fallback={null}>
      <Break at={at} />
    </Suspense>
  )

// A view's file may not load (offline, or a tab left open across a deploy, whose old files are
// gone): it says so, and a reload gets the current ones.
const view = (
  load: () => Promise<ComponentType>,
  box = 'card load-failed',
  line = 'This didn’t load. Check your connection, then reload the page.',
) =>
  lazy<ComponentType>(() =>
    load().then(
      (Loaded) => ({ default: Loaded }),
      () => ({
        default: () => <Failed box={box} line={line} />,
      }),
    ),
  )

// On demand: progress reads the curriculum, which loads the FSRS scheduler (like backup.ts). It
// sits inside Practice's card, so its line has no card of its own.
const ProgressPanel = view(
  () => import('./ui/ProgressPanel.tsx').then((m) => m.ProgressPanel),
  'load-failed',
  'The progress charts didn’t load. Check your connection, then reload the page.',
)

// On demand too: the library's vocabulary is the curriculum's.
const LearnPanel = view(() => import('./ui/LearnPanel.tsx').then((m) => m.LearnPanel))

// On demand too: only the Song view (P5-T1) needs it.
const SongPanel = view(() => import('./ui/SongPanel.tsx').then((m) => m.SongPanel))

// On demand too: the sound lab (P6-T1), which takes the keys while it shows.
const LabPanel = view(() => import('./ui/LabPanel.tsx').then((m) => m.LabPanel))

const VIEWS: { route: Route; label: string }[] = [
  { route: 'jam', label: 'Jam' },
  { route: 'comp', label: 'Comp' },
  { route: 'practice', label: 'Practice' },
  { route: 'learn', label: 'Learn' },
  { route: 'song', label: 'Song' },
]

const gear = (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path
      d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8 4.6v-2.2l-2.3-.5a6 6 0 0 0-.6-1.5l1.3-2-1.6-1.6-2 1.3a6 6 0 0 0-1.5-.6L12.9 4h-2.2l-.5 2.3a6 6 0 0 0-1.5.6l-2-1.3-1.6 1.6 1.3 2a6 6 0 0 0-.6 1.5L3.5 11v2.2l2.3.5c.1.5.3 1 .6 1.5l-1.3 2 1.6 1.6 2-1.3c.5.3 1 .5 1.5.6l.5 2.3h2.2l.5-2.3c.5-.1 1-.3 1.5-.6l2 1.3 1.6-1.6-1.3-2c.3-.5.5-1 .6-1.5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)

function TopBar({ route, inert }: { route: Route | null; inert: boolean }) {
  return (
    <header className="topbar" inert={inert}>
      <h1 className="wordmark">Keyflow</h1>
      <nav aria-label="Views">
        <ul className="views">
          {VIEWS.map((v) => (
            <li key={v.route}>
              <a
                href={`#/${v.route}`}
                aria-current={route === v.route ? 'page' : undefined}
                // a pointer lets go, so Enter is the view's step; a key press keeps the focus. Not
                // click's `detail`: on a link, Firefox gives a key press 1 too
                onPointerUp={(e) => e.currentTarget.blur()}
              >
                {v.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {/* A view's one line (Jam's, P2-T25; Song's, P13-T11); empty, it keeps the right end right. */}
      <div className="topbar-line">
        {(route === 'jam' || route === 'comp') && (
          <DayNote route={route}>
            <GrooveNote />
          </DayNote>
        )}
        {route === 'song' && <SongNote />}
      </div>
      <div className="topbar-end">
        <StopGroove />
        <SetupSticker here={route === 'setup'} />
        <a
          className="gear"
          href="#/setup"
          aria-label="Setup"
          aria-current={route === 'setup' ? 'page' : undefined}
        >
          {gear}
        </a>
      </div>
    </header>
  )
}

const PANELS = [
  { id: 'takes', label: 'Takes' },
  { id: 'licks', label: 'Licks' },
  { id: 'chart', label: 'Chart' },
  { id: 'mix', label: 'Mix' },
] as const

// The chosen panel filling the view, with the Takes · Mix switcher over its top right corner, so
// it never moves between them (P2-T25); Jam's line is in the top bar.
function JamView() {
  const panel = useShellStore((s) => s.panel)
  const setPanel = (p: JamPanel) => useShellStore.setState({ panel: p })
  // a Today block keeps to its own panel (P13-T7)
  const inBlock = useTodayStore((s) => today.blockIn('jam', s) !== null)
  // A recording that ends is saved, so show it: not in a block, which has no way back.
  useEffect(
    () =>
      useTakesStore.subscribe((s, prev) => {
        if (prev.recording && !s.recording && !today.blockIn('jam'))
          useShellStore.setState({ panel: 'takes' })
      }),
    [],
  )
  return (
    <>
      {!inBlock && (
        <div className="chips jam-chips" role="radiogroup" aria-label="Panel">
          {PANELS.map((p) => (
            <label key={p.id} className="chip">
              <input
                type="radio"
                name="jam-panel"
                checked={panel === p.id}
                onChange={() => setPanel(p.id)}
              />
              {p.label}
            </label>
          ))}
        </div>
      )}
      {panel === 'takes' ? (
        <TakesPanel />
      ) : panel === 'licks' ? (
        <LicksPanel />
      ) : panel === 'chart' ? (
        <JamChart />
      ) : (
        <Mix />
      )}
    </>
  )
}

function PracticeView() {
  // The start screen (Drills, then Progress, in one card without a tab, P2-T26), or the drill
  // stage, centred between its top row and the keys (P2-T33).
  const stage = useDrillStage()
  if (stage) return <DrillPanel />
  return (
    <div className="card practice-start">
      <DrillPanel />
      <Suspense fallback={null}>
        <ProgressPanel />
      </Suspense>
    </div>
  )
}

function LearnView() {
  return (
    <Suspense fallback={null}>
      <LearnPanel />
    </Suspense>
  )
}

// Setup keeps only setup (P2-T38, review D2): the Keyboard card with its two settings, Sound,
// Timing and Your data, each with its action inline and no folds. The keyboard's other settings
// are where their effect is: the split and sounds in the sound drawer, the pedal in its own.
function SetupView() {
  return (
    <>
      <div className="grid setup">
        <MidiPanel>
          <KeysHelp />
        </MidiPanel>
        <SoundStatus />
        <CalibrationPanel />
        <DataPanel />
      </div>
      <MoreBelow />
      {Inspector && (
        <Suspense fallback={null}>
          <Inspector />
        </Suspense>
      )}
    </>
  )
}

export function App() {
  const route = useRoute()
  return (
    <div className="shell">
      <TopBar route={route} inert={route === 'welcome'} />
      <main className="view" data-view={route ?? undefined} inert={route === 'welcome'}>
        {/* A view that throws leaves the top bar working; another view starts afresh. */}
        <Boundary key={route}>
          {breakable(route ?? '')}
          {route === 'jam' && <JamView />}
          {route === 'comp' && <ChordAlong />}
          {route === 'practice' && <PracticeView />}
          {route === 'learn' && <LearnView />}
          {route === 'song' && (
            <Suspense fallback={null}>
              <SongPanel />
            </Suspense>
          )}
          {route === 'lab' && (
            <Suspense fallback={null}>
              <LabPanel />
            </Suspense>
          )}
          {route === 'setup' && <SetupView />}
        </Boundary>
      </main>
      <Dock inert={route === 'welcome'} />
      {route === 'welcome' && <Welcome />}
      {breakable('shell')}
    </div>
  )
}
