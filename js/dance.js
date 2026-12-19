// The dance ("Balletto di Raffaella"): the leader's circle leaves the roster and takes the
// stage, shows the steps, then everybody follows, first as bouncing heads, then with little
// stick bodies, in time with the music.
(() => {
  'use strict';

  const ROSTER = (window.ROSTER || []).filter(p => p.signed !== false);
  const ov = document.getElementById('dance');
  const btn = document.getElementById('danceBtn');
  if (!ov || !btn) return;
  if (ROSTER.length < 2) { btn.hidden = true; return; }

  const cv = ov.querySelector('canvas');
  const g = cv.getContext('2d');
  const titleEl = ov.querySelector('.dance-title');
  const callEl = ov.querySelector('.dance-call');
  const endEl = ov.querySelector('.dance-end');

  const RING = ['#d7263d', '#f5c542', '#2fa36b'];
  const BEAT = (window.SFX && window.SFX.beat) || 0.3;   // seconds per beat, same as the music
  const TAU = Math.PI * 2;
  const sfx = (name, ...args) => {
    try { if (window.SFX && window.SFX[name]) return window.SFX[name](...args); } catch (e) { /* ignore */ }
  };

  const leaderAt = Math.max(0, ROSTER.findIndex(p => p.id === 'raffaella'));
  const leader = ROSTER[leaderAt];
  const crew = ROSTER.filter((_, i) => i !== leaderAt);
  const imgs = {};
  ROSTER.forEach(p => {
    imgs[p.id] = new Image();
    imgs[p.id].src = `faces/${p.id}.jpg`;
  });

  /* ---------------- timeline, in beats (4 beats = 1 bar) ---------------- */

  const SHOW = 16;           // leader alone: 4 moves, one bar each
  const BALLS = SHOW + 16;   // everybody repeats them as heads
  const GROW = BALLS + 4;    // bodies pop out
  const END = GROW + 48;     // six stick-figure moves, two bars each
  const HOLD = END + 10;     // final pose, then the buttons

  const BALL_CALLS = ['PASSO!', 'SALTO!', 'GIRO!', 'SHAKE!'];
  const BODY_CALLS = ['PASSO PASSO!', 'MANI IN ALTO!', 'STELLA!', 'TWIST!', 'CAN-CAN!', 'GIRO… E SALTO!'];

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const REST = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, aL: .35, aR: .35, lL: .2, lR: .2 };

  // Moves for a head on its own. b = beats into the move (0..4). Offsets are in head sizes.
  function ballMove(m, b) {
    const hop = Math.abs(Math.sin(Math.PI * b));
    const p = { ...REST };
    if (m === 0) {                       // step right, back, left, back
      p.x = .55 * Math.sin(Math.PI * b / 2);
      p.y = -.2 * hop;
    } else if (m === 1) {                // two big jumps
      const u = (b % 2) / 2, arc = 4 * u * (1 - u);
      p.y = -.95 * arc;
      p.sy = .88 + .22 * arc;
      p.sx = 1.1 - .14 * arc;
    } else if (m === 2) {                // spin
      p.rot = TAU * smooth(b / 4);
      p.y = -.14 * hop;
    } else {                             // shake
      p.x = .17 * Math.sin(TAU * b * 2);
      p.rot = .22 * Math.sin(TAU * b * 2);
      p.y = -.1 * hop;
    }
    return p;
  }

  // Moves with a body. b = beats into the move (0..8). Angles are from straight down, outwards.
  function bodyMove(m, b, col) {
    const s = Math.sin(Math.PI * b);
    const hop = Math.abs(Math.sin(Math.PI * b));
    const p = { ...REST };
    if (m === 0) {                       // side steps, arms swinging
      const side = Math.sin(Math.PI * b / 2);
      p.x = .45 * side;
      p.y = -.08 * hop;
      p.aL = .55 + .55 * s;
      p.aR = .55 - .55 * s;
      p.lL = .18 + .3 * Math.max(0, -side);
      p.lR = .18 + .3 * Math.max(0, side);
    } else if (m === 1) {                // hands up, a wave running across the group
      const w = Math.sin(Math.PI * b - col * .6);
      p.x = .14 * w;
      p.y = -.06 * hop;
      p.aL = 2.35 + .35 * w;
      p.aR = 2.35 - .35 * w;
    } else if (m === 2) {                // star jumps
      const k = .5 - .5 * Math.cos(Math.PI * b);
      p.y = -.28 * hop;
      p.aL = p.aR = .3 + 2.3 * k;
      p.lL = p.lR = .08 + .55 * k;
    } else if (m === 3) {                // twist
      p.x = .12 * s;
      p.y = .08;
      p.rot = .1 * s;
      p.aL = 1.25 + .55 * s;
      p.aR = 1.25 - .55 * s;
      p.lL = .28 + .3 * s;
      p.lR = .28 - .3 * s;
    } else if (m === 4) {                // can-can kicks, arms out
      const u = b % 2;
      p.y = -.12 * hop;
      p.aL = p.aR = 1.5;
      p.lL = u < 1 ? .1 + 1.35 * Math.sin(Math.PI * u) : .1;
      p.lR = u >= 1 ? .1 + 1.35 * Math.sin(Math.PI * (u - 1)) : .1;
    } else if (b < 4) {                  // spin…
      p.rot = TAU * smooth(b / 4);
      p.aL = p.aR = 1.3;
      p.y = -.1 * hop;
    } else if (b < 6) {                  // …crouch…
      const k = smooth((b - 4) / 1.2);
      p.y = .22 * k;
      p.aL = p.aR = .35 - .15 * k;
      p.lL = p.lR = .2 + .25 * k;
    } else {                             // …and jump
      const u = (b - 6) / 2, arc = 4 * u * (1 - u);
      p.y = .22 * (1 - smooth(u * 4)) - 1.15 * arc;
      p.aL = p.aR = 2.4;
      p.lL = p.lR = .2 + .35 * arc;
    }
    return p;
  }

  function finalPose(beat) {
    const p = { ...REST };
    p.y = -.05 * Math.abs(Math.sin(Math.PI * beat / 2));
    p.aL = p.aR = 2.3;
    p.lL = p.lR = .32;
    return p;
  }

  /* ---------------- where everybody stands ---------------- */

  let W = 0, H = 0, SW = 0, OX = 0, U = 1, VS = 1, TOP = 0;
  let game = true, ended = false;   // game: tap the pads to keep the dance going

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = ov.clientWidth || window.innerWidth;
    H = ov.clientHeight || window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    SW = Math.min(W, 500);
    OX = (W - SW) / 2;
    TOP = Math.max(146, H * .18);
    const below = game && !ended ? 156 : 86;           // room for the game pads, or just the buttons
    U = Math.min(SW / 375, (H - TOP - below) / 480);
    VS = Math.min(1.25, (H - TOP - below) / (480 * U));   // spread the rows out on tall screens
  }

  const at = (fx, y, d) => ({ x: OX + fx * SW, y: TOP + y * U * VS, d: d * U });

  // Watching: leader big in the middle, the crew in two rows above.
  function watchSpot(i) {
    if (i < 0) return at(.5, 250, 122);
    const top = Math.ceil(crew.length / 2);
    return i < top ? at((i + .5) / top, 38, 46) : at((i - top + 1) / (crew.length - top + 1), 100, 46);
  }

  // Dancing: three rows of the crew, leader in front.
  function danceSpot(i) {
    if (i < 0) return at(.5, 300, 66);
    const rows = [[.26, .5, .74], [.14, .38, .62, .86], [.14, .38, .62, .86]];
    const ys = [28, 112, 204], ds = [42, 48, 54];
    let k = i;
    for (let r = 0; r < rows.length; r++) {
      if (k < rows[r].length || r === rows.length - 1) return at(rows[r][k % rows[r].length], ys[r], ds[r]);
      k -= rows[r].length;
    }
    return at(.5, 112, 48);
  }

  /* ---------------- drawing ---------------- */

  function hat(r) {
    const w = r * 1.2, h = r * .95;
    g.save();
    g.rotate(-.3);
    g.translate(-r * .22, -r * .74);
    g.fillStyle = '#d7263d';
    g.beginPath();
    g.moveTo(-w / 2, 0);
    g.quadraticCurveTo(-w * .1, -h * 1.3, w * .56, -h * .52);
    g.quadraticCurveTo(w * .22, -h * .5, w / 2, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = '#fff8ec';
    g.lineCap = 'round';
    g.lineWidth = r * .3;
    g.beginPath();
    g.moveTo(-w / 2 + r * .1, 0);
    g.lineTo(w / 2 - r * .1, 0);
    g.stroke();
    g.fillStyle = '#fff8ec';
    g.beginPath();
    g.arc(w * .58, -h * .5, r * .17, 0, TAU);
    g.fill();
    g.restore();
  }

  // k = how much of the body has grown (0 = just a head, 1 = full stick figure).
  function figure(person, spot, pose, k, color) {
    const d = spot.d, r = d / 2;
    g.save();
    g.translate(spot.x + pose.x * d, spot.y + pose.y * d);
    if (pose.rot) {
      const pivot = k * d * .9;
      g.translate(0, pivot);
      g.rotate(pose.rot);
      g.translate(0, -pivot);
    }
    if (k > .01) {
      const T = d * .85 * k, A = d * .9 * k, L = d * .98 * k;
      const neck = r * .9, sh = neck + T * .2, hip = neck + T;
      const ends = [
        [-Math.sin(pose.aL) * A, sh + Math.cos(pose.aL) * A],
        [Math.sin(pose.aR) * A, sh + Math.cos(pose.aR) * A],
        [-Math.sin(pose.lL) * L, hip + Math.cos(pose.lL) * L],
        [Math.sin(pose.lR) * L, hip + Math.cos(pose.lR) * L],
      ];
      g.lineCap = 'round';
      g.lineWidth = Math.max(2.5, d * .09);
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(0, neck);
      g.lineTo(0, hip);
      ends.forEach(([ex, ey], i) => {
        g.moveTo(0, i < 2 ? sh : hip);
        g.lineTo(ex, ey);
      });
      g.stroke();
      g.fillStyle = '#fff4dc';
      ends.forEach(([ex, ey]) => {
        g.beginPath();
        g.arc(ex, ey, Math.max(2.5, d * .075), 0, TAU);
        g.fill();
      });
    }
    g.scale(pose.sx, pose.sy);
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.fillStyle = '#fff4dc';
    g.beginPath();
    g.arc(0, 0, r * .9, 0, TAU);
    g.fill();
    const img = imgs[person.id];
    if (img.complete && img.naturalWidth) {
      g.save();
      g.beginPath();
      g.arc(0, 0, r * .84, 0, TAU);
      g.clip();
      g.drawImage(img, -r * .84, -r * .84, r * 1.68, r * 1.68);
      g.restore();
    }
    hat(r);
    g.restore();
  }

  function spotlight(spot, alpha) {
    if (alpha <= 0) return;
    const x = spot.x, feet = spot.y + spot.d;
    const beam = g.createLinearGradient(0, 0, 0, feet);
    beam.addColorStop(0, `rgba(255,244,200,${(.04 * alpha).toFixed(3)})`);
    beam.addColorStop(1, `rgba(255,244,200,${(.24 * alpha).toFixed(3)})`);
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x - 24, -10);
    g.lineTo(x + 24, -10);
    g.lineTo(x + spot.d * 1.25, feet);
    g.lineTo(x - spot.d * 1.25, feet);
    g.closePath();
    g.fill();
    g.fillStyle = `rgba(255,244,200,${(.2 * alpha).toFixed(3)})`;
    g.beginPath();
    g.ellipse(x, feet, spot.d * 1.25, spot.d * .28, 0, 0, TAU);
    g.fill();
  }

  function lights(beat) {
    const pulse = .5 + .5 * Math.cos(TAU * beat);
    const cols = ['215,38,61', '245,197,66', '47,163,107'];
    cols.forEach((c, i) => {
      const x = OX + SW * (.2 + .3 * i) + Math.sin(beat * .35 + i * 2) * SW * .14;
      const y = TOP * .5;
      const rad = SW * .62;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `rgba(${c},${(.16 + .1 * pulse).toFixed(3)})`);
      grd.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    });
  }

  /* ---------------- the show ---------------- */

  let running = false, t0 = 0, lastBeat = -1, title = '', call = '';

  const GOLD = ['#f5c542', '#ffd964', '#fff4dc'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = () => window.APP || {};
  let tint = {};   // each dancer keeps the ring colour they have in the roster
  const colorOf = (person, i) => tint[person.id] || (i < 0 ? '#f5c542' : RING[(i + Math.floor(i / 4)) % RING.length]);

  /* ---------------- entrance: the leader's circle leaves the roster and takes the stage ---------------- */

  const WIND = .3, FLY = .85, LAND = 1.85, ENTER = 3;   // seconds
  let entering = false, e0 = 0, from = {}, tookOff = false, landed = false, lastTrail = 0;

  // Where everybody is on the roster screen right now, so the handover is seamless.
  function rosterSpots() {
    const spots = {};
    tint = {};
    ROSTER.forEach(p => {
      const li = document.querySelector(`.elf[data-id="${p.id}"]`);
      const ring = li && li.querySelector('.ring');
      const r = ring && ring.getBoundingClientRect();
      if (!r || r.width < 4) return;
      spots[p.id] = { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width };
      const c = getComputedStyle(li).getPropertyValue('--c').trim();
      if (c) tint[p.id] = c;
    });
    return spots;
  }

  function beginBeats() {
    // Start on the next bar of the music, so the steps land on the beat.
    const wait = sfx('nextBar') || 0;
    t0 = performance.now() + (wait + BEAT * 2) * 1000;
  }

  function drawEntrance(t) {
    setTitle('Balletto', LEADER_FULL);
    setCall(t >= LAND ? 'SI COMINCIA!' : '');
    g.clearRect(0, 0, W, H);
    lights(t);
    const stage = watchSpot(-1);
    if (t >= LAND) spotlight(stage, clamp((t - LAND) / .4));

    // The others step back, then fly up to watch.
    crew.forEach((person, i) => {
      const a = from[person.id] || watchSpot(i), b = watchSpot(i);
      const v = smooth((t - (FLY + .1 + i * .045)) / .8);
      const spot = { x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v) - Math.sin(Math.PI * v) * H * .05, d: lerp(a.d, b.d, v) };
      const shy = clamp((t - WIND) / .3) * (1 - v);
      const pose = { ...REST, sx: 1 - .14 * shy, sy: 1 - .14 * shy };
      if (t >= LAND) pose.y = -.1 * Math.abs(Math.sin(Math.PI * (t - LAND) * 3 + i));
      g.globalAlpha = 1 - .5 * shy;
      figure(person, spot, pose, 0, colorOf(person, i));
    });
    g.globalAlpha = 1;

    // The leader winds up, spins through the air and lands centre stage.
    const a = from[leader.id] || stage;
    const wind = clamp((t - WIND) / (FLY - WIND));
    const fly = smooth((t - FLY) / (LAND - FLY));
    const spot = {
      x: lerp(a.x, stage.x, fly),
      y: lerp(a.y, stage.y, fly) - Math.sin(Math.PI * fly) * H * .2,
      d: lerp(a.d * (1 + .25 * smooth(wind)), stage.d, fly),
    };
    const pose = { ...REST };
    if (t < FLY) {
      const s = Math.sin(Math.PI * wind);
      pose.sy = 1 - .16 * s;
      pose.sx = 1 + .12 * s;
      pose.y = .08 * s;
    } else if (t < LAND) {
      pose.rot = TAU * 2 * fly;
    } else {
      const u = t - LAND, squash = Math.max(0, 1 - u * 5);
      pose.y = -.28 * Math.abs(Math.sin(Math.PI * u * 2)) * Math.max(0, 1 - u / 1.1);
      pose.sy = 1 - .2 * squash;
      pose.sx = 1 + .16 * squash;
    }
    figure(leader, spot, pose, 0, colorOf(leader, -1));

    const burst = fx().burst;
    if (!tookOff && t >= FLY) {
      tookOff = true;
      sfx('pop');
      if (burst) burst(a.x, a.y, 30, { power: 420, colors: GOLD });
    }
    if (burst && t >= FLY && t < LAND && t - lastTrail > .06) {
      lastTrail = t;
      burst(spot.x, spot.y, 4, { power: 80, colors: GOLD, dots: true, life: .7, gravity: 160 });
    }
    if (!landed && t >= LAND) {
      landed = true;
      sfx('thud', 1);
      sfx('fanfare');
      if (fx().flashFx) fx().flashFx(.45);
      if (burst) burst(stage.x, stage.y, 90, { power: 700, colors: GOLD });
    }
    if (t >= ENTER) {
      entering = false;
      beginBeats();
    }
  }

  // chic: an optional name shown after the text in the fashion-house lettering.
  function setTitle(text, chic) {
    const key = text + (chic ? '|' + chic : '');
    if (key === title) return;
    title = key;
    titleEl.textContent = text;
    if (chic) {
      const span = document.createElement('span');
      span.className = 'chic';
      span.textContent = chic;
      titleEl.append(' ', span);
    }
    titleEl.animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: .7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'ease-out' });
  }

  function setCall(text) {
    if (text === call) return;
    call = text;
    callEl.textContent = text;
    if (text) callEl.animate([{ transform: 'scale(2.2) rotate(-8deg)', opacity: 0 }, { transform: 'scale(.95) rotate(-4deg)', opacity: 1, offset: .6 }, { transform: 'scale(1) rotate(-4deg)', opacity: 1 }], { duration: 300, easing: 'ease-out' });
  }

  /* ---------------- the game: tap the pad that lights up; one wrong step and the dance starts over ---------------- */

  const gameEl = ov.querySelector('.dance-game');
  const hudEl = ov.querySelector('.dance-hud');
  const modeEl = document.getElementById('danceMode');
  const oopsEl = ov.querySelector('.oops');
  const certEl = ov.querySelector('.cert');
  const pads = [...ov.querySelectorAll('.pad')];
  const LEADER_FULL = leader.id === 'raffaella' ? 'Raffaella Castelli' : leader.name;
  const FAIL_SECONDS = 3.2;
  let cues = null, cueAt = 0, tries = 1, failing = 0, failBeat = 0, won = false, auto = false;

  // The pattern is made once and stays the same on every retry, so it can be learned like a routine.
  function buildCues() {
    const list = [];
    let prev = -1;
    const add = (beat, len, pad) => {
      if (pad == null) do { pad = Math.floor(Math.random() * 3); } while (pad === prev);
      prev = pad;
      list.push({ beat, len, pad, on: false });
    };
    for (let b = SHOW; b < BALLS; b += 4) add(b, 3.4);            // warm-up while everybody bounces
    for (let b = GROW; b < GROW + 24; b += 4) add(b, 3.4);        // first three moves: slow
    const sweep = [0, 1, 2, 1];
    for (let b = GROW + 24, n = 0; b < END; b += 2, n++) add(b, 1.85, sweep[n % 4]);   // last three: fast, left to right and back
    return list;
  }

  function paintPads(lit, soon) {
    pads.forEach((p, i) => {
      p.classList.toggle('lit', i === lit);
      p.classList.toggle('soon', i === soon && i !== lit);
    });
  }

  function hud(text) {
    hudEl.textContent = text || `${cueAt} / ${cues.length} · tentativo ${tries}`;
  }

  function resetCues() {
    if (!cues) cues = buildCues();
    cues.forEach(c => { c.on = false; });
    cueAt = 0;
    won = false;
    paintPads(-1, -1);
  }

  function hit(p) {
    cueAt++;
    pads[p].classList.remove('ok');
    void pads[p].offsetWidth;
    pads[p].classList.add('ok');
    sfx('land', cueAt);
    const r = pads[p].getBoundingClientRect();
    if (fx().burst) fx().burst(r.left + r.width / 2, r.top, 10, { power: 260, colors: GOLD, spread: 1.6 });
    hud(cueAt === cues.length ? 'Tutti presi! 🔥' : '');
  }

  function fail(p) {
    failing = performance.now();
    failBeat = (failing - t0) / (BEAT * 1000);
    paintPads(-1, -1);
    if (p != null) {
      pads[p].classList.remove('bad');
      void pads[p].offsetWidth;
      pads[p].classList.add('bad');
    }
    sfx('buzz');
    hud('');
    setTitle('');
    setCall('');
    if (!reduce) {
      ov.animate([
        { transform: 'translate(0,0)' }, { transform: 'translate(10px,-6px)' }, { transform: 'translate(-9px,5px)' },
        { transform: 'translate(6px,3px)' }, { transform: 'translate(0,0)' },
      ], { duration: 320, easing: 'ease-out' });
    }

    // "Hai sbagliato" … "SCEMA" slams in letter by letter … "Riprova per avere il certificato".
    const word = oopsEl.querySelector('.oops-b');
    word.classList.remove('jelly');
    word.innerHTML = '';
    oopsEl.hidden = false;
    oopsEl.querySelector('.oops-a').animate([{ transform: 'translateY(-60px) scale(.6)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1.3)', fill: 'both' });
    [...'SCEMA'].forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.style.setProperty('--i', i);
      s.textContent = c;
      word.appendChild(s);
      s.animate([
        { transform: `scale(5) rotate(${i % 2 ? 40 : -40}deg)`, opacity: 0 },
        { transform: 'scale(.8) rotate(0deg)', opacity: 1, offset: .6 },
        { transform: 'scale(1.15) rotate(0deg)', opacity: 1, offset: .8 },
        { transform: 'scale(1) rotate(0deg)', opacity: 1 },
      ], { duration: 360, delay: 350 + i * 110, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'both' });
      setTimeout(() => { if (failing) sfx('thud', .55 + i * .1); }, 350 + i * 110 + 200);
    });
    setTimeout(() => { if (failing) word.classList.add('jelly'); }, 350 + 5 * 110 + 380);
    oopsEl.querySelector('.oops-c').animate([{ transform: 'translateY(20px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 350, delay: 1350, easing: 'ease-out', fill: 'both' });
  }

  function tap(p) {
    if (!game || won || failing || entering || !running || ended) return;
    const c = cues[cueAt];
    const beat = (performance.now() - t0) / (BEAT * 1000);
    if (!c || beat < c.beat - .7) return;        // nothing asked for yet
    if (p === c.pad) hit(p);
    else fail(p);
  }

  function gameStep(beat) {
    if (!game || won || failing) return;
    if (beat < 0) { paintPads(-1, -1); hud('Pronti?'); return; }
    if (beat < SHOW) {                           // demo: the pads light up by themselves
      const lit = beat >= 4 && beat % 4 < 2 ? Math.floor(beat / 4) - 1 : -1;
      paintPads(lit, -1);
      hud('Guarda… poi tocca il tasto che si accende!');
      return;
    }
    const c = cues[cueAt];
    if (!c) { paintPads(-1, -1); return; }
    const lit = beat >= c.beat;
    if (lit && !c.on) {
      c.on = true;
      sfx('tick');
      if (!hudEl.textContent.trim() || /Guarda|Pronti/.test(hudEl.textContent)) hud('');
    }
    if (beat > c.beat + c.len) { fail(); return; }
    const next = cues[cueAt + 1];
    const soon = !lit ? (beat >= c.beat - 2 ? c.pad : -1) : (next && beat >= next.beat - 2 ? next.pad : -1);
    paintPads(lit ? c.pad : -1, soon);
    if (auto && lit && beat >= c.beat + .3) hit(c.pad);
  }

  function showCert() {
    const who = (fx().player && fx().player()) || 'questo elfo coraggioso';
    certEl.querySelector('.cert-school').textContent = LEADER_FULL;
    certEl.querySelector('.cert-sign').textContent = LEADER_FULL;
    certEl.querySelector('.cert-seal').src = `faces/${leader.id}.jpg`;
    certEl.querySelector('.cert-name').textContent = who;
    certEl.querySelector('.cert-meta').textContent = `Natale 2026 · ${tries === 1 ? 'al primo colpo!' : `al tentativo n° ${tries}`}`;
    certEl.hidden = false;
    certEl.animate([
      { transform: 'translate(-50%, -150%) rotate(-24deg) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%, -46%) rotate(3deg) scale(1.05)', opacity: 1, offset: .7 },
      { transform: 'translate(-50%, -50%) rotate(-2deg) scale(1)', opacity: 1 },
    ], { duration: 650, easing: 'cubic-bezier(.3,0,.4,1)' });
    certEl.querySelector('.cert-seal').animate([
      { transform: 'scale(3) rotate(-30deg)', opacity: 0 },
      { transform: 'scale(.9) rotate(4deg)', opacity: 1, offset: .7 },
      { transform: 'scale(1) rotate(0deg)', opacity: 1 },
    ], { duration: 380, delay: 620, easing: 'ease-in', fill: 'both' });
    setTimeout(() => {
      if (certEl.hidden) return;
      sfx('thud', .9);
      sfx('fanfare');
      const r = certEl.getBoundingClientRect();
      if (fx().burst) fx().burst(r.left + r.width / 2, r.top + r.height / 2, 120, { power: 800, colors: GOLD });
    }, 900);
  }

  function setMode(on) {
    game = on;
    gameEl.hidden = !on;
    modeEl.textContent = on ? '👀 Solo guardare' : '🎮 Gioca per il certificato';
  }

  // Things that happen once, on a beat.
  function onBeat(n) {
    if (n === BALLS) {
      sfx('pop');
      sfx('thud', 1);
    }
    if (n >= SHOW && n < END && n % 2 === 1) sfx('clap');
    if (n === END) {
      if (game && cues && cueAt === cues.length) won = true;
      paintPads(-1, -1);
      sfx('fanfare');
      const app = window.APP || {};
      if (app.flashFx) app.flashFx(.6);
      if (app.burst) {
        app.burst(W / 2, H * .4, 160, { power: 900 });
        setTimeout(() => app.burst(0, H * .8, 80, { power: 1100, angle: -Math.PI / 3, spread: .9 }), 250);
        setTimeout(() => app.burst(W, H * .8, 80, { power: 1100, angle: -Math.PI * 2 / 3, spread: .9 }), 400);
      }
    }
    if (n === (won ? END + 5 : HOLD) && !ended) {
      ended = true;
      gameEl.hidden = true;
      endEl.classList.add('show');
      if (won) showCert();
    }
  }

  function frame() {
    if (!running) return;
    if (entering) {
      drawEntrance((performance.now() - e0) / 1000);
      requestAnimationFrame(frame);
      return;
    }
    if (failing) {                               // wrong step: everybody topples, then the dance starts over
      const u = (performance.now() - failing) / 1000;
      const topple = smooth(u / .45);
      scene(failBeat, topple);
      g.fillStyle = `rgba(8,4,14,${(.62 * topple).toFixed(3)})`;   // dim the stage so the words read
      g.fillRect(0, 0, W, H);
      if (u >= FAIL_SECONDS) {
        failing = 0;
        oopsEl.hidden = true;
        tries++;
        lastBeat = -1;
        title = call = '';
        resetCues();
        beginBeats();
      }
      requestAnimationFrame(frame);
      return;
    }
    const beat = (performance.now() - t0) / (BEAT * 1000);
    const whole = Math.floor(beat);
    if (beat >= 0) {
      for (let n = Math.max(0, lastBeat + 1); n <= whole; n++) onBeat(n);
      lastBeat = Math.max(lastBeat, whole);
    }

    if (beat < 0) { setTitle('Pronti?'); setCall(''); }
    else if (beat < SHOW) { setTitle(`${leader.name} mostra i passi 👀`); setCall(BALL_CALLS[Math.floor(beat / 4)]); }
    else if (beat < BALLS) { setTitle('Ora tutti insieme!'); setCall(BALL_CALLS[Math.floor((beat - SHOW) / 4)]); }
    else if (beat < GROW) { setTitle('…e adesso con le gambe!'); setCall(''); }
    else if (beat < END) { setTitle('Si balla! 💃🕺'); setCall(BODY_CALLS[Math.floor((beat - GROW) / 8)]); }
    else { setTitle(won ? 'Perfetto! 🏆' : 'Buon Natale! 🎄'); setCall(''); }

    gameStep(beat);
    scene(beat, 0);
    requestAnimationFrame(frame);
  }

  // Draws everybody at a given beat. topple (0..1) tips them over after a wrong step.
  function scene(beat, topple) {
    g.clearRect(0, 0, W, H);
    lights(Math.max(0, beat));

    const mix = smooth((beat - (SHOW - 1)) / 1.5);          // walk from watching spots to dancing spots
    spotlight(watchSpot(-1), 1 - mix);                      // the leader has the stage until the others join
    const grow = beat < BALLS ? 0 : clamp(1 - Math.pow(1 - clamp((beat - BALLS) / 2.5), 3) * (1 + 2.2 * clamp((beat - BALLS) / 2.5)));
    const k = beat < BALLS ? 0 : (beat < GROW ? Math.max(0, grow) : 1);

    const cast = crew.map((person, i) => ({ person, i })).concat([{ person: leader, i: -1 }]);
    cast.forEach(({ person, i }, order) => {
      const a = watchSpot(i), b = danceSpot(i);
      const spot = { x: lerp(a.x, b.x, mix), y: lerp(a.y, b.y, mix), d: lerp(a.d, b.d, mix) };
      const col = Math.round((spot.x - OX) / SW * 4);
      let pose;
      if (beat < 0) pose = { ...REST };
      else if (beat < SHOW) {
        pose = i < 0 ? ballMove(Math.floor(beat / 4), beat % 4) : { ...REST, y: -.09 * Math.abs(Math.sin(Math.PI * beat + i * .4)), rot: .08 * Math.sin(Math.PI * beat / 2 + i) };
      } else if (beat < BALLS) pose = ballMove(Math.floor((beat - SHOW) / 4), (beat - SHOW) % 4);
      else if (beat < GROW) pose = { ...REST, y: -.1 * Math.abs(Math.sin(Math.PI * beat)) };
      else if (beat < END) pose = bodyMove(Math.floor((beat - GROW) / 8), (beat - GROW) % 8, col);
      else pose = finalPose(beat + i);
      if (topple > 0) {                          // fall over sideways, alternating left and right
        const side = (order % 2 ? 1 : -1);
        pose.rot = (pose.rot || 0) + side * 1.45 * topple;
        pose.y += .3 * topple;
        pose.x += side * .25 * topple;
      }
      figure(person, spot, pose, k, colorOf(person, i));
    });
  }

  function start(withEntrance) {
    endEl.classList.remove('show');
    ended = false;
    failing = 0;
    tries = 1;
    oopsEl.hidden = true;
    certEl.hidden = true;
    resetCues();
    setMode(game);
    hud(game ? ' ' : '');
    resize();
    lastBeat = -1;
    title = call = '';
    titleEl.textContent = callEl.textContent = '';
    sfx('duck', false);
    if (withEntrance === true && !reduce) {
      from = rosterSpots();
      entering = true;
      tookOff = landed = false;
      lastTrail = 0;
      e0 = performance.now();
    } else {
      entering = false;
      beginBeats();
    }
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  }

  function open() {
    sfx('start');
    sfx('music');
    ov.hidden = false;
    resize();
    requestAnimationFrame(() => ov.classList.add('on'));
    start(true);
  }

  function close() {
    running = false;
    failing = 0;
    ov.classList.remove('on');
    setTimeout(() => { ov.hidden = true; }, 300);
  }

  // For checking a moment of the show: DANCE.seek(40) jumps to beat 40,
  // DANCE.enter(1.2) jumps to 1.2 s into the entrance, DANCE.auto(true) plays the pads by itself.
  window.DANCE = {
    seek(beat) {
      entering = false;
      lastBeat = Math.floor(beat) - 1;
      t0 = performance.now() - beat * BEAT * 1000;
      if (cues) { cueAt = cues.findIndex(c => c.beat >= beat); if (cueAt < 0) cueAt = cues.length; }
    },
    enter(seconds) { entering = true; e0 = performance.now() - seconds * 1000; },
    auto(on) { auto = on; },
    state: () => ({ game, cueAt, cues: cues ? cues.length : 0, tries, failing: !!failing, won, ended }),
  };

  btn.addEventListener('click', open);
  pads.forEach((p, i) => p.addEventListener('pointerdown', e => { e.preventDefault(); tap(i); }));
  modeEl.addEventListener('click', () => { setMode(!game); start(false); });
  document.getElementById('danceAgain').addEventListener('click', () => start(false));
  document.getElementById('danceClose').addEventListener('click', close);
  document.getElementById('danceX').addEventListener('click', close);
  window.addEventListener('resize', () => { if (!ov.hidden) resize(); });
})();
