// Christmas audio made in the browser: no audio files.
// Music is "Jingle Bells" (1857, public domain) played on a synth music box
// with oom-pah chords and sleigh bells, plus a few sound effects.
(() => {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;
  const MUTE_KEY = 'sssg26.mute';
  const BEAT = 0.3; // seconds per quarter note

  let ctx = null, master = null, music = null, fx = null, noise = null, wave = null;
  let muted = false;
  let volume = 0.8;
  let timer = null, events = [], total = 0, idx = 0, loopStart = 0, playing = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* ignore */ }

  /* ---------------- score ---------------- */

  const q = 1, h = 2, w = 4, e = .5, dq = 1.5, dh = 3;
  const [G3, A3, B3, C4, D4, E4, F4, G4, A4] = [55, 57, 59, 60, 62, 64, 65, 67, 69];

  const CHORUS = [
    [E4, q], [E4, q], [E4, h],
    [E4, q], [E4, q], [E4, h],
    [E4, q], [G4, q], [C4, dq], [D4, e],
    [E4, w],
    [F4, q], [F4, q], [F4, dq], [F4, e],
    [F4, q], [E4, q], [E4, q], [E4, e], [E4, e],
    [E4, q], [D4, q], [D4, q], [E4, q],
    [D4, h], [G4, h],
    [E4, q], [E4, q], [E4, h],
    [E4, q], [E4, q], [E4, h],
    [E4, q], [G4, q], [C4, dq], [D4, e],
    [E4, w],
    [F4, q], [F4, q], [F4, dq], [F4, e],
    [F4, q], [E4, q], [E4, q], [E4, e], [E4, e],
    [G4, q], [G4, q], [F4, q], [D4, q],
    [C4, w],
  ];
  const CHORUS_CHORDS = ['C', 'C', 'C', 'C', 'F', 'C', 'D', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C'];

  const VERSE = [
    [G3, q], [E4, q], [D4, q], [C4, q],
    [G3, dh], [G3, e], [G3, e],
    [G3, q], [E4, q], [D4, q], [C4, q],
    [A3, w],
    [A3, q], [F4, q], [E4, q], [D4, q],
    [B3, w],
    [G4, q], [G4, q], [F4, q], [D4, q],
    [E4, w],
    [G3, q], [E4, q], [D4, q], [C4, q],
    [G3, w],
    [G3, q], [E4, q], [D4, q], [C4, q],
    [A3, dh], [A3, q],
    [A3, q], [F4, q], [E4, q], [D4, q],
    [G4, q], [G4, q], [G4, q], [G4, q],
    [A4, q], [G4, q], [F4, q], [D4, q],
    [C4, h], [G4, h],
  ];
  const VERSE_CHORDS = ['C', 'C', 'C', 'F', 'F', 'G', 'G', 'C', 'C', 'C', 'C', 'F', 'F', 'G', 'G', 'C'];

  const CHORD = { C: [48, 60, 64, 67], F: [53, 60, 65, 69], G: [55, 59, 62, 67], D: [50, 62, 66, 69] };

  function buildScore() {
    const out = [];
    let t = 0;
    for (const [notes, chords] of [[CHORUS, CHORUS_CHORDS], [VERSE, VERSE_CHORDS]]) {
      const start = t;
      for (const [midi, dur] of notes) {
        out.push({ t, kind: 'bell', midi: midi + 12, dur });
        t += dur;
      }
      chords.forEach((name, bar) => {
        const [root, ...triad] = CHORD[name];
        const b = start + bar * 4;
        out.push({ t: b, kind: 'bass', midi: root });
        out.push({ t: b + 2, kind: 'bass', midi: root + 7 });
        out.push({ t: b + 1, kind: 'chord', notes: triad });
        out.push({ t: b + 3, kind: 'chord', notes: triad });
        for (let s = 0; s < 8; s++) out.push({ t: b + s * .5, kind: 'shake', vol: s % 2 ? .35 : (s % 4 ? .7 : 1) });
      });
    }
    out.sort((a, b) => a.t - b.t);
    return [out, t];
  }

  /* ---------------- voices ---------------- */

  const hz = midi => 440 * 2 ** ((midi - 69) / 12);

  function env(dest, t, peak, len, attack = .008) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + len);
    g.connect(dest);
    return g;
  }

  function bell(midi, t, len, vol, dest = music) {
    const o = ctx.createOscillator();
    o.setPeriodicWave(wave);
    o.frequency.value = hz(midi);
    o.connect(env(dest, t, vol, len));
    o.start(t);
    o.stop(t + len + .05);
  }

  function tone(type, midi, t, len, vol, dest = music) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz(midi);
    o.connect(env(dest, t, vol, len));
    o.start(t);
    o.stop(t + len + .05);
  }

  function shake(t, vol, dest = music, len = .07) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const g = env(dest === music ? music.shaker : dest, t, vol, len, .004);
    src.connect(g);
    src.start(t, Math.random() * .8, len + .05);
  }

  function play(ev, t) {
    if (ev.kind === 'bell') bell(ev.midi, t, Math.min(1.5, ev.dur * BEAT + .55), .2);
    else if (ev.kind === 'bass') tone('triangle', ev.midi, t, .42, .2);
    else if (ev.kind === 'chord') ev.notes.forEach(n => tone('triangle', n, t, .2, .045));
    else if (ev.kind === 'shake') shake(t, .055 * ev.vol);
  }

  /* ---------------- scheduler ---------------- */

  function tick() {
    if (!ctx || ctx.state !== 'running' || !playing) return;
    const now = ctx.currentTime;
    // Fell behind (tab was asleep): pick the tune up from here instead of rushing through it.
    if (loopStart + events[idx].t * BEAT < now - .25) loopStart = now + .1 - events[idx].t * BEAT;
    while (loopStart + events[idx].t * BEAT < now + .35) {
      play(events[idx], Math.max(now, loopStart + events[idx].t * BEAT));
      idx++;
      if (idx >= events.length) {
        idx = 0;
        loopStart += total * BEAT;
      }
    }
  }

  /* ---------------- setup ---------------- */

  function ensure() {
    if (ctx || !AC) return !!ctx;
    ctx = new AC();
    // iPhone: play like a music app, so the ring/silent switch does not mute the page.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }

    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(comp);
    music = ctx.createGain();
    music.connect(master);
    fx = ctx.createGain();
    fx.connect(master);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    hp.connect(music);
    music.shaker = hp;

    wave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, .38, .12, .05]));
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    [events, total] = buildScore();
    return true;
  }

  function sync() {
    if (!ctx) return;
    if (muted || document.hidden) ctx.suspend();
    else ctx.resume();
  }

  function paint() {
    const btn = document.getElementById('sound');
    if (!btn) return;
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-pressed', String(!muted));
    btn.setAttribute('aria-label', muted ? 'Attiva audio' : 'Disattiva audio');
  }

  /* ---------------- public ---------------- */

  const ready = () => ctx && !muted && ctx.state === 'running';

  window.SFX = {
    // Call from a tap: browsers only allow sound after a user gesture.
    start() {
      if (!ensure()) return;
      sync();
    },
    music() {
      if (!ctx || playing) return;
      playing = true;
      idx = 0;
      loopStart = ctx.currentTime + .15;
      timer = setInterval(tick, 80);
      tick();
    },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
      if (master) master.gain.value = muted ? 0 : volume;
      sync();
      paint();
    },
    isMuted: () => muted,
    volume(v) {
      volume = v;
      if (master && !muted) master.gain.value = v;
    },
    duck(on) {
      if (!ctx) return;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setTargetAtTime(on ? .22 : 1, ctx.currentTime, .15);
    },
    pop() {
      if (!ready()) return;
      const t = ctx.currentTime;
      shake(t, .5, fx, .35);
      [72, 76, 79, 84].forEach((n, i) => bell(n, t + i * .05, 1.2, .16, fx));
    },
    thud(strength = 1) {
      if (!ready()) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(48, t + .2);
      o.connect(env(fx, t, .55 * strength, .3, .004));
      o.start(t);
      o.stop(t + .35);
      shake(t, .12 * strength, fx, .06);
    },
    land(i = 0) {
      if (!ready()) return;
      const scale = [84, 86, 88, 91, 93, 96];
      bell(scale[i % scale.length], ctx.currentTime, .5, .07, fx);
    },
    tick() {
      if (!ready()) return;
      tone('square', 96, ctx.currentTime, .04, .035, fx);
    },
    fanfare() {
      if (!ready()) return;
      const t = ctx.currentTime;
      [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => bell(n, t + i * .07, 1.6, .17, fx));
      [60, 64, 67].forEach(n => tone('triangle', n, t, 1.4, .09, fx));
      shake(t, .4, fx, .6);
    },
    clap() {
      if (!ready()) return;
      const t = ctx.currentTime;
      shake(t, .2, fx, .09);
      tone('triangle', 79, t, .05, .03, fx);
    },
    buzz() {
      if (!ready()) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(62, t + .45);
      o.connect(env(fx, t, .16, .5, .01));
      o.start(t);
      o.stop(t + .55);
      shake(t, .1, fx, .12);
    },
    beat: BEAT,
    // Seconds until the music starts its next bar (0 if no music is running).
    nextBar() {
      if (!ctx || !playing || ctx.state !== 'running') return 0;
      const pos = (ctx.currentTime - loopStart) / BEAT;
      return Math.max(0, (Math.ceil(pos / 4) * 4 - pos) * BEAT);
    },
    debug: () => ({ state: ctx ? ctx.state : 'none', muted, playing, idx, events: events.length, seconds: total * BEAT }),
  };

  document.addEventListener('visibilitychange', sync);
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('sound');
    if (!btn) return;
    if (!AC) { btn.hidden = true; return; }
    paint();
    btn.addEventListener('click', () => window.SFX.toggle());
  });
})();
