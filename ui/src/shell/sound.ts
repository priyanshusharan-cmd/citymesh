const voices = import.meta.glob("../water/narration/*.mp3", {
  query: "?url",
  import: "default",
  eager: true,
}) as Record<string, string>;
export class Soundtrack {
  ctx?: AudioContext;
  voice = new Audio();
  track = -1;
  enable() {
    if (!window.AudioContext) return;
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
  }
  cue(i: number, offset: number, voice: boolean, sound: boolean) {
    if (i !== this.track) {
      this.voice.src = voices["../water/narration/" + i + ".mp3"];
      this.track = i;
    }
    this.voice.pause();
    this.voice.currentTime = offset;
    if (
      voice &&
      (!Number.isFinite(this.voice.duration) || offset < this.voice.duration)
    )
      void this.voice.play().catch(() => {});
    if (!sound || !this.ctx) return;
    const ctx = this.ctx;
    void ctx.resume();
    const pitch = [55, 82, 49, 41, 73, 36, 65, 82, 110][i];
    // Short low pulses and spaced overtones. Envelopes reach silence between cues.
    for (const [n, ratio] of [1, 1.5, 2.01, 4, 8].entries()) {
      const source = ctx.createOscillator(),
        amp = ctx.createGain(),
        pan = ctx.createStereoPanner();
      const at = ctx.currentTime + n * 0.12;
      source.frequency.setValueAtTime(pitch * ratio * (i === 2 ? 1.8 : 1), at);
      source.frequency.exponentialRampToValueAtTime(pitch * ratio, at + 0.45);
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(
        0.065 / (1 + n * 0.7),
        at + (i === 2 ? 0.035 : 0.42),
      );
      amp.gain.exponentialRampToValueAtTime(0.0001, at + 5 - n * 0.65);
      pan.pan.value = (n - 2) * 0.23;
      source.connect(amp).connect(pan).connect(ctx.destination);
      source.start(at);
      source.stop(at + 5);
    }
  }
  pause() {
    this.voice.pause();
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }
  dispose() {
    this.voice.pause();
    if (this.ctx) void this.ctx.close();
  }
}
