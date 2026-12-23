// Asks the browser to keep the learner's data (IndexedDB) when the disk runs short; without it the
// browser may clear it. Chrome decides by itself, silently, from how much the site is used, and may
// say yes to a later ask. Firefox asks the learner (Allow or Block), with no click needed first. It
// is asked once per browser there, or an unanswered prompt could come back after every session.
// Sources: MDN, StorageManager.persist(); web.dev/articles/persistent-storage; Firefox's
// PermissionUI.sys.mjs (PersistentStoragePermissionPrompt).

import { detectBrowser } from '../input/midi/browser.ts'

/** In localStorage, not the settings: a backup imported elsewhere mustn't carry it. */
const ASKED = 'keyflow.storageAsked'

export async function keepStorage(): Promise<void> {
  try {
    if (!navigator.storage?.persist || (await navigator.storage.persisted())) return
    if (detectBrowser(navigator.userAgent) === 'firefox') {
      if (localStorage.getItem(ASKED)) return
      localStorage.setItem(ASKED, 'yes')
    }
    await navigator.storage.persist()
  } catch {
    // storage blocked or without a shelf (MDN's TypeError): the app carries on as before
  }
}
