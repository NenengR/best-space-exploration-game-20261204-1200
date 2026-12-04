// Synthesised sound only (WebAudio, no files, no network): a low thrust hum while the
// engines burn, a ping for a scan, a chime for a discovery, a soft blip for a refuel.
// The context is created on the first user gesture; silent until then.
export function createAudio() {
  let context = null;
  let hum = null;
  let humGain = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
    } catch {
      return false;
    }
    return true;
  }

  function tone(frequency, duration, type, volume, when = 0) {
    if (!ensure() || context.state === 'suspended') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, context.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + when + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(context.currentTime + when);
    oscillator.stop(context.currentTime + when + duration + 0.05);
  }

  return {
    /** Call on any key or pointer gesture so the context may start. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** The thrust hum follows the engines: true while thrusting, false when coasting. */
    setThrust(on) {
      if (!ensure()) return;
      if (on && !hum) {
        hum = context.createOscillator();
        humGain = context.createGain();
        hum.type = 'sawtooth';
        hum.frequency.value = 55;
        humGain.gain.value = 0.04;
        hum.connect(humGain);
        humGain.connect(context.destination);
        hum.start();
      } else if (!on && hum) {
        hum.stop();
        hum = null;
        humGain = null;
      }
    },
    scanPing() {
      tone(880, 0.35, 'sine', 0.12);
      tone(1320, 0.3, 'sine', 0.07, 0.08);
    },
    discoveryChime() {
      tone(523, 0.25, 'triangle', 0.12);
      tone(659, 0.25, 'triangle', 0.12, 0.09);
      tone(784, 0.4, 'triangle', 0.12, 0.18);
    },
    refuelBlip() {
      tone(330, 0.15, 'sine', 0.08);
    },
  };
}
