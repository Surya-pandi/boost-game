'use client';
let context: AudioContext | null = null;
let music: ReturnType<typeof setInterval> | null = null;
function audioContext(): AudioContext | null {
  try {
    if (typeof AudioContext === 'undefined') return null;
    context ??= new AudioContext();
    void context.resume().catch(() => {});
    return context;
  } catch { return null; }
}
export function tone(kind: 'paper' | 'tick' | 'win' | 'click', volume: number) {
  if (!volume) return;
  const ctx = audioContext();
  if (!ctx) return;
  if (kind === 'paper') {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * .25, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
    const source = ctx.createBufferSource(); const filter = ctx.createBiquadFilter(); const gain = ctx.createGain();
    source.buffer = buffer; filter.type = 'highpass'; filter.frequency.value = 1800; gain.gain.value = volume * .16;
    source.connect(filter).connect(gain).connect(ctx.destination); source.start(); return;
  }
  const notes = kind === 'win' ? [523, 659, 784, 1047] : kind === 'tick' ? [660] : [330];
  notes.forEach((frequency, i) => { const osc = ctx.createOscillator(); const gain = ctx.createGain(); const start = ctx.currentTime + i * .12; osc.type = 'sine'; osc.frequency.value = frequency; gain.gain.setValueAtTime(volume * .12, start); gain.gain.exponentialRampToValueAtTime(.001, start + .22); osc.connect(gain).connect(ctx.destination); osc.start(start); osc.stop(start + .25); });
}
export function setMusic(enabled: boolean, volume: number) {
  if (music) clearInterval(music); music = null;
  if (!enabled || !volume || !audioContext()) return;
  let index = 0;
  const play = () => { const context = audioContext(); if (!context) return; const osc = context.createOscillator(); const gain = context.createGain(); osc.frequency.value = [130.81, 164.81, 196, 164.81, 146.83, 174.61, 220, 174.61][index++ % 8]; gain.gain.setValueAtTime(.001, context.currentTime); gain.gain.exponentialRampToValueAtTime(Math.max(.001, volume * .035), context.currentTime + .2); gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + 1.4); osc.connect(gain).connect(context.destination); osc.start(); osc.stop(context.currentTime + 1.5); };
  play(); music = setInterval(play, 850);
}
