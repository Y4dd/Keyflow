import { useEffect, useRef, useState } from 'react'
import { exportBackup, importBackup, readBackup } from '../state/backup.ts'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** "keyflow-backup-2026-11-27.json", in local time. */
function fileName() {
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `keyflow-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`
}

/** True on the page an import reloaded (importBackup). */
const justImported = () => (history.state as { imported?: boolean } | null)?.imported === true

// Under 1208px the card wraps below the fold, and a reload starts at the top.
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest' })

/** Export all user data to one file, or replace it all from one (P2-T8). */
export function DataPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [imported, setImported] = useState(justImported)
  useEffect(() => {
    if (justImported()) history.replaceState(null, '')
  }, [])

  async function onExport() {
    setBusy(true)
    setMessage(null)
    setImported(false)
    try {
      const url = URL.createObjectURL(await exportBackup())
      const a = document.createElement('a')
      a.href = url
      a.download = fileName()
      a.click()
      // After the click has started the download.
      setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch {
      setMessage('Your data couldn’t be read from the browser, so there’s nothing to export.')
    } finally {
      setBusy(false)
    }
  }

  async function onImport(file: File) {
    setBusy(true)
    setMessage(null)
    setImported(false)
    try {
      const data = await readBackup(file)
      if (typeof data === 'string') {
        setMessage(data)
        return
      }
      const counts = [
        plural(data.items.length, 'practice item'),
        plural(data.reviewLogs.length, 'logged attempt'),
        plural(data.takes.length, 'take'),
        ...(data.songs ? [plural(data.songs.length, 'song')] : []),
        ...(data.sounds ? [plural(data.sounds.length, 'saved sound')] : []),
        ...(data.licks ? [plural(data.licks.length, 'lick')] : []),
      ]
      const what = `${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}`
      if (
        !window.confirm(
          // a file from before backups held songs, sounds or licks leaves those here as they are
          `Replace everything Keyflow keeps in this browser with this backup (${what}, and its settings)? What’s here now is lost unless you export it first.${data.songs ? '' : ' Each song’s key and chords stay as they are.'}${data.sounds ? '' : ' Your saved sounds stay as they are.'}${data.licks ? '' : ' Your licks stay as they are.'}`,
        )
      )
        return
      await importBackup(data) // reloads the page
    } catch {
      setMessage('The import couldn’t be saved in the browser, so your data is as it was.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" aria-labelledby="data-tab" data-testid="data">
      <h2 className="tab" id="data-tab">
        Your data
      </h2>
      {/* first in the card, so it's in sight on a short screen */}
      {imported && (
        <p className="title" role="status" ref={reveal}>
          Backup imported
        </p>
      )}
      <p className="blurb">
        Your settings, takes, practice history, each song’s key and chords, your saved sounds and
        your licks live only in this browser. Export a copy to keep or move; importing one replaces
        what’s here.
      </p>
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => void onExport()}>
          Export backup
        </button>
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Backup file to import"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = '' // so picking the same file again still fires
            if (file) void onImport(file)
          }}
        />
      </div>
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
