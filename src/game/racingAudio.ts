export function createRacingAudio() {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let engineOsc: OscillatorNode | null = null
  let engineSub: OscillatorNode | null = null
  let engineHarm: OscillatorNode | null = null
  let engineFilter: BiquadFilterNode | null = null
  let engineGain: GainNode | null = null
  let screechGain: GainNode | null = null
  let nitroGain: GainNode | null = null
  let rumbleGain: GainNode | null = null

  function ensure() {
    if (ctx) return true
    if (!AudioCtx) return false
    try {
      const c = new AudioCtx()
      const m = c.createGain()
      m.gain.value = 0.28
      m.connect(c.destination)

      const osc = c.createOscillator()
      const sub = c.createOscillator()
      const harm = c.createOscillator()
      osc.type = 'sawtooth'
      sub.type = 'triangle'
      harm.type = 'sawtooth'
      osc.frequency.value = 78
      sub.frequency.value = 39
      harm.frequency.value = 117

      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 360
      filter.Q.value = 1.6

      const gain = c.createGain()
      gain.gain.value = 0.001

      osc.connect(filter)
      sub.connect(filter)
      harm.connect(filter)
      filter.connect(gain)
      gain.connect(m)
      osc.start()
      sub.start()
      harm.start()

      const len = c.sampleRate * 2
      const noiseBuf = c.createBuffer(1, len, c.sampleRate)
      const data = noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1
      }

      const screechSrc = c.createBufferSource()
      screechSrc.buffer = noiseBuf
      screechSrc.loop = true
      const screechFilter = c.createBiquadFilter()
      screechFilter.type = 'bandpass'
      screechFilter.frequency.value = 1380
      screechFilter.Q.value = 4.4
      const sGain = c.createGain()
      sGain.gain.value = 0
      screechSrc.connect(screechFilter)
      screechFilter.connect(sGain)
      sGain.connect(m)
      screechSrc.start()

      const nitroSrc = c.createBufferSource()
      nitroSrc.buffer = noiseBuf
      nitroSrc.loop = true
      const nitroFilter = c.createBiquadFilter()
      nitroFilter.type = 'bandpass'
      nitroFilter.frequency.value = 540
      nitroFilter.Q.value = 1.1
      const nGain = c.createGain()
      nGain.gain.value = 0
      nitroSrc.connect(nitroFilter)
      nitroFilter.connect(nGain)
      nGain.connect(m)
      nitroSrc.start()

      const rumbleSrc = c.createBufferSource()
      rumbleSrc.buffer = noiseBuf
      rumbleSrc.loop = true
      const rumbleFilter = c.createBiquadFilter()
      rumbleFilter.type = 'lowpass'
      rumbleFilter.frequency.value = 140
      const rGain = c.createGain()
      rGain.gain.value = 0
      rumbleSrc.connect(rumbleFilter)
      rumbleFilter.connect(rGain)
      rGain.connect(m)
      rumbleSrc.start()

      ctx = c
      master = m
      engineOsc = osc
      engineSub = sub
      engineHarm = harm
      engineFilter = filter
      engineGain = gain
      screechGain = sGain
      nitroGain = nGain
      rumbleGain = rGain

      return true
    } catch {
      return false
    }
  }

  function resume() {
    if (!ensure() || !ctx) return
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    if (master) master.gain.setTargetAtTime(0.28, ctx.currentTime, 0.05)
  }

  function pause(paused: boolean) {
    if (!ctx || !master) return
    master.gain.setTargetAtTime(paused ? 0.0001 : 0.28, ctx.currentTime, 0.04)
  }

  function updateEngine(
    rpmNorm: number,
    throttle: number,
    driftIntensity: number,
    boosting: boolean,
    rumbleIntensity: number,
  ) {
    if (
      !ctx ||
      ctx.state !== 'running' ||
      !engineOsc ||
      !engineSub ||
      !engineHarm ||
      !engineFilter ||
      !engineGain ||
      !screechGain ||
      !nitroGain ||
      !rumbleGain
    ) {
      return
    }
    const now = ctx.currentTime
    const r = Math.max(0.12, Math.min(1.1, rpmNorm))
    const baseHz = 56 + r * 148 + (boosting ? 32 : 0)
    engineOsc.frequency.setTargetAtTime(baseHz, now, 0.03)
    engineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03)
    engineHarm.frequency.setTargetAtTime(baseHz * 1.5, now, 0.03)
    engineFilter.frequency.setTargetAtTime(
      240 + r * 880 + throttle * 340 + (boosting ? 550 : 0),
      now,
      0.04,
    )
    engineGain.gain.setTargetAtTime(0.11 + r * 0.1 + throttle * 0.07, now, 0.04)

    screechGain.gain.setTargetAtTime(Math.min(0.17, driftIntensity * 0.17), now, 0.035)
    nitroGain.gain.setTargetAtTime(boosting ? 0.22 : 0, now, 0.04)
    rumbleGain.gain.setTargetAtTime(Math.min(0.24, rumbleIntensity * 0.24), now, 0.03)
  }

  function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.22) {
    if (!ctx || ctx.state !== 'running' || !master) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + dur)
    osc.connect(g)
    g.connect(master)
    osc.start(now)
    osc.stop(now + dur)
  }

  function gearShift() {
    if (!ctx || ctx.state !== 'running' || !engineGain) return
    const now = ctx.currentTime
    engineGain.gain.setValueAtTime(0.04, now)
    tone(95, 0.06, 'triangle', 0.1)
  }

  function countdown(go: boolean) {
    tone(go ? 880 : 440, go ? 0.38 : 0.16, 'triangle', go ? 0.28 : 0.2)
  }

  function lap() {
    tone(587, 0.14, 'triangle', 0.24)
    window.setTimeout(() => tone(880, 0.24, 'triangle', 0.24), 110)
  }

  function finish() {
    tone(523, 0.14, 'triangle', 0.24)
    window.setTimeout(() => tone(659, 0.14, 'triangle', 0.24), 110)
    window.setTimeout(() => tone(784, 0.16, 'triangle', 0.24), 220)
    window.setTimeout(() => tone(1046, 0.36, 'triangle', 0.28), 340)
  }

  function bump(intensity: number) {
    if (!ctx || ctx.state !== 'running' || !master) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(110, now)
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14)
    g.gain.setValueAtTime(Math.min(0.32, 0.08 + intensity * 0.22), now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
    osc.connect(g)
    g.connect(master)
    osc.start(now)
    osc.stop(now + 0.16)
  }

  function dispose() {
    if (ctx) {
      void ctx.close().catch(() => {})
      ctx = null
    }
  }

  return {
    resume,
    pause,
    updateEngine,
    gearShift,
    countdown,
    lap,
    finish,
    bump,
    dispose,
  }
}
