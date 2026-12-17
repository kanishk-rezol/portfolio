export function createAudio() {
  let context: AudioContext | undefined
  let noise: AudioBuffer | undefined
  let ambient: AudioBufferSourceNode | undefined
  let master: GainNode | undefined
  function resume() {
    try {
      if (!context) {
        context = new AudioContext()
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
        master = context.createGain()
        master.gain.value = .7
        master.connect(context.destination)
        ambient = context.createBufferSource()
        ambient.buffer = noise; ambient.loop = true
        const low = context.createBiquadFilter()
        low.type = 'lowpass'; low.frequency.value = 250
        const gain = context.createGain()
        gain.gain.value = .1
        ambient.connect(low).connect(gain).connect(master)
        ambient.start()
      }
      void context.resume().catch(() => {})
    } catch { /* audio remains optional */ }
  }
  function burst(duration: number, volume: number, frequency: number, type: BiquadFilterType = 'lowpass') {
    if (!context || !noise || !master || context.state !== 'running') return
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = type; filter.frequency.value = frequency
    const gain = context.createGain()
    const now = context.currentTime
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(.001, now + duration)
    source.connect(filter).connect(gain).connect(master)
    source.start(now, Math.random() * .6)
    source.stop(now + duration)
  }
  function tone(from: number, to: number, duration: number, volume: number, type: OscillatorType = 'triangle') {
    if (!context || !master || context.state !== 'running') return
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const now = context.currentTime
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(.001, now + duration)
    oscillator.connect(gain).connect(master)
    oscillator.start(now); oscillator.stop(now + duration)
  }
  return {
    resume,
    shot() { burst(.17, .32, 2350); tone(115, 36, .18, .27, 'sine'); tone(680, 180, .08, .07, 'sawtooth') },
    infected(dog: boolean) { burst(.3, .13, dog ? 680 : 350); tone(dog ? 190 : 110, dog ? 75 : 45, .29, .09, 'sawtooth') },
    acid() { burst(.32, .18, 1870, 'bandpass'); tone(390, 95, .28, .055, 'sawtooth') },
    explosion() { burst(.65, .48, 1100); tone(80, 23, .7, .36, 'sine') },
    impact() { burst(.16, .12, 1400, 'bandpass'); tone(830, 380, .095, .07) },
    kill() { burst(.4, .2, 450); tone(130, 33, .4, .17, 'sine') },
    damage() { burst(.12, .16, 650); tone(85, 35, .16, .1) },
    reload() { burst(.09, .12, 2200, 'highpass'); tone(220, 75, .11, .08) },
    step() { burst(.11, .09, 470) },
    pause(value: boolean) { if (context) { if (value) void context.suspend().catch(() => {}); else resume() } },
    dispose() { ambient?.stop(); if (context) void context.close().catch(() => {}) },
  }
}
