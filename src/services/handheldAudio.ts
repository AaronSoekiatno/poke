let context: AudioContext | undefined;
const sounds = new Map<string, AudioBuffer>();

function makeSound(audio: AudioContext, effect: "arrow" | "title" | "vote") {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.ceil(rate * (effect === "arrow" ? 0.041 : 0.574)), rate);
  const samples = buffer.getChannelData(0);

  function tone(start: number, hz: number, duration: number, volume: number, shape = "sine", endHz = hz) {
    const offset = Math.round(start * rate);
    let phase = 0;
    for (let i = 0; i < duration * rate && offset + i < samples.length; i++) {
      const t = i / rate;
      const progress = t / duration;
      phase += 2 * Math.PI * (hz + (endHz - hz) * progress) / rate;
      const wave = shape === "noise" ? Math.random() * 2 - 1 :
        shape === "pulse" ? Math.tanh(3 * Math.sin(phase)) :
        shape === "triangle" ? 2 * Math.asin(Math.sin(phase)) / Math.PI : Math.sin(phase);
      const envelope = Math.min(1, t / 0.0015, (1 - progress) * 12) * Math.exp(-3 * progress);
      samples[offset + i] += volume * wave * envelope;
    }
  }

  if (effect === "arrow") {
    tone(0, 0, 0.015, 0.25, "noise");
    tone(0, 670, 0.041, 0.45, "sine", 240);
    tone(0.012, 1210, 0.022, 0.14, "triangle");
  } else if (effect === "vote") {
    tone(0, 784, 0.11, 0.27, "triangle");
    tone(0.075, 1175, 0.23, 0.24, "triangle");
  } else {
    [523, 659, 784, 1047].forEach((hz, i) => {
      const start = i * 0.078;
      tone(start, hz, i === 3 ? 0.34 : 0.14, 0.24, "pulse");
      tone(start, hz / 2, 0.13, 0.12, "triangle");
    });
  }
  return buffer;
}

export function playHandheld(effect: "arrow" | "title" | "vote") {
  if (typeof AudioContext === "undefined") return;
  try {
    const audio = context ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const source = audio.createBufferSource();
    source.buffer = sounds.get(effect) ?? makeSound(audio, effect);
    sounds.set(effect, source.buffer);
    source.connect(audio.destination);
    source.start();
    return source;
  } catch {
    // Controls still work when the browser blocks audio.
    return;
  }
}
