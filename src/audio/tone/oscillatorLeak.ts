// Fixes a leak in Tone 15.1.22, for the live engine: imported for its effect, before any sound.
//
// Every start of a Tone.Oscillator (a kick, a metal hat's twelve, an FM keys note's two) makes a new
// native oscillator and connects the frequency and detune signals into it, and Tone never
// disconnects them. In Firefox each ended oscillator went on costing audio time: measured with a
// groove playing (2026-12-22), the audio thread went from 25% to 95% of a core in 25 s, and after a
// minute the audio clock was 6 s behind. With them disconnected it stayed near 33%, on time.
// shortcut: patches a private method, as Tone's own fix does (in its 15.5 pre-releases, for its
// issue 1379); delete this file once the pinned Tone has it (Oscillator._cleanUpConnections).

import * as Tone from 'tone'

interface Internals {
  _start(time: number): void
  _oscillator: Tone.ToneOscillatorNode
  readonly context: Tone.BaseContext
  readonly disposed: boolean
  readonly frequency: Tone.Signal<'frequency'>
  readonly detune: Tone.Signal<'cents'>
}

const oscillator = Tone.Oscillator.prototype as unknown as Internals
const start = oscillator._start
if (typeof start !== 'function') throw new Error('Tone.Oscillator has no _start to patch')
// both cutting would throw in Tone's timeout loop, and stop the transport
if ('_cleanUpConnections' in oscillator) throw new Error('Tone has its own fix: delete this file')

oscillator._start = function (time) {
  start.call(this, time)
  // an offline render runs its whole clock before it renders: a cut there would silence the note
  if (this.context.isOffline) return
  const node = this._oscillator
  const { onended } = node
  node.onended = (source) => {
    // disposed, its signals have let go of everything already, and a second cut would throw
    if (!this.disposed) {
      // `.input`, the native param: given a Tone Param, disconnect() cuts the signal from everything
      this.frequency.disconnect(node.frequency.input)
      this.detune.disconnect(node.detune.input)
    }
    onended(source)
  }
}
