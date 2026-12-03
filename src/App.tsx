import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { Note } from 'tonal'
import { useAudioStore } from './state/audio.ts'
import { useRoute, type Route } from './state/route.ts'
import { useDrillStage } from './state/session.ts'
import { useSettled } from './state/setup.ts'
import { useTakesStore } from './state/takes.ts'
import { CalibrationPanel } from './ui/CalibrationPanel.tsx'
import { DataPanel } from './ui/DataPanel.tsx'
import { Dock } from './ui/Dock.tsx'
import { DrillPanel } from './ui/DrillPanel.tsx'
import { GrooveNote, Mix, StopGroove } from './ui/GroovePanel.tsx'
import { KeysHelp } from './ui/KeysHelp.tsx'
import { MidiPanel } from './ui/MidiPanel.tsx'
import { Fold, SetupSticker } from './ui/SetupSteps.tsx'
import { PedalCard, SoundStatus, SplitControls } from './ui/SoundPanel.tsx'
import { TakesPanel } from './ui/TakesPanel.tsx'
import { Welcome } from './ui/Welcome.tsx'

// A literal false in production builds, so the inspector isn't bundled there.
const Inspector = __KEYFLOW_DEV_TOOLS__
  ? lazy(() => import('./dev/Inspector.tsx').then((m) => ({ default: m.Inspector })))
  : null

// On demand: progress reads the curriculum, which loads the FSRS scheduler (like backup.ts).
const ProgressPanel = lazy<ComponentType>(() =>
  // a chunk that fails to load hides only this card, not the app
  import('./ui/ProgressPanel.tsx').then(
    (m) => ({ default: m.ProgressPanel }),
    () => ({ default: () => null }),
  ),
)

// On demand too: the library's vocabulary is the curriculum's.
const LearnPanel = lazy<ComponentType>(() =>
  import('./ui/LearnPanel.tsx').then(
    (m) => ({ default: m.LearnPanel }),
    () => ({ default: () => null }),
  ),
)

const VIEWS: { route: Route; label: string }[] = [
  { route: 'jam', label: 'Jam' },
  { route: 'practice', label: 'Practice' },
  { route: 'learn', label: 'Learn' },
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
              <a href={`#/${v.route}`} aria-current={route === v.route ? 'page' : undefined}>
                {v.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {/* A view's one line (Jam's, P2-T25); empty, it keeps the right end right. */}
      <div className="topbar-line">{route === 'jam' && <GrooveNote />}</div>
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
  { id: 'mix', label: 'Mix' },
] as const

// The chosen panel filling the view, with the Takes · Mix switcher over its top right corner, so
// it never moves between them (P2-T25); Jam's line is in the top bar.
function JamView() {
  const [panel, setPanel] = useState<'takes' | 'mix'>('takes')
  // A recording that ends is saved, so show it.
  useEffect(
    () =>
      useTakesStore.subscribe((s, prev) => {
        if (prev.recording && !s.recording) setPanel('takes')
      }),
    [],
  )
  return (
    <>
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
      {panel === 'takes' ? <TakesPanel /> : <Mix />}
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

function SplitCard() {
  const split = useAudioStore((s) => s.layout.split)
  const splitNote = useAudioStore((s) => s.layout.splitNote)
  // Learning the split listens for a key, so the card stays open while it does.
  const learning = useAudioStore((s) => s.learningSplit)
  const folded = useSettled() && !learning
  return (
    <section className="card" aria-labelledby="split-tab" data-folded={folded || undefined}>
      <h2 className="tab" id="split-tab">
        Split
      </h2>
      <Fold
        folded={folded}
        name="split"
        state={split ? `Split at ${Note.fromMidiSharps(splitNote)}` : 'One sound across the keys'}
      >
        <SplitControls />
      </Fold>
    </section>
  )
}

// The keyboard and sound status, then the set-once shelf, folded once setup is done so a finished
// Setup fits the view. There's no sound crate: sounds are chosen in the dock's drawer (P2-T27).
function SetupView() {
  const settled = useSettled()
  return (
    <>
      <div className="grid setup">
        <MidiPanel />
        <SoundStatus />
      </div>
      <div className={settled ? 'grid shelf settled' : 'grid shelf'}>
        <SplitCard />
        <KeysHelp />
        <CalibrationPanel />
        <PedalCard />
        <DataPanel />
      </div>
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
        {route === 'jam' && <JamView />}
        {route === 'practice' && <PracticeView />}
        {route === 'learn' && <LearnView />}
        {route === 'setup' && <SetupView />}
      </main>
      <Dock inert={route === 'welcome'} />
      {route === 'welcome' && <Welcome />}
    </div>
  )
}
