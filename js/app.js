(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ROSTER = window.ROSTER || [];
  const DRAW = window.DRAW || null;
  const byId = Object.fromEntries(ROSTER.map(p => [p.id, p]));
  const RING = ['#d7263d', '#f5c542', '#2fa36b'];
  const PARTY = ['#d7263d', '#f5c542', '#2fa36b', '#fff4dc', '#5ec8ff'];
  const LS_KEY = 'sssg26.k';

  // Sound is optional: the page works the same if audio is missing or blocked.
  const sfx = (name, ...args) => {
    try { if (window.SFX && window.SFX[name]) window.SFX[name](...args); } catch (e) { /* ignore */ }
  };

  const stage = $('#stage');
  const bar = $('#bar');
  const statusEl = $('#status');
  const cta = $('#cta');

  /* ------------------------------------------------------------------ */
  /* Tracked animations: fill both, cancelled together on replay         */
  /* ------------------------------------------------------------------ */

  const live = new Set();
  function anim(el, frames, opts) {
    if (!el) return Promise.resolve();   // page and script out of step (stale cache): skip, never stall
    const a = el.animate(frames, { fill: 'both', ...opts });
    live.add(a);
    return a.finished.catch(() => {});
  }
  function resetAnims() {
    live.forEach(a => a.cancel());
    live.clear();
  }

  /* ------------------------------------------------------------------ */
  /* Canvas: snow behind, confetti in front                              */
  /* ------------------------------------------------------------------ */

  const snow = $('#snow');
  const conf = $('#confetti');
  const sx = snow.getContext('2d');
  const cx = conf.getContext('2d');
  let W = 0, H = 0, flakes = [], bits = [], confDirty = false, lastT = 0;

  function newFlake(anywhere) {
    const r = rand(1, 3.6);
    return { x: rand(0, W), y: anywhere ? rand(0, H) : -10, r, vy: 14 + r * 13, ph: rand(0, 6.28), sw: rand(8, 26), a: rand(.35, .95) };
  }

  function sizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    for (const c of [snow, conf]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    sx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(40, Math.min(130, Math.round(W * H / 8000)));
    while (flakes.length < n) flakes.push(newFlake(true));
    flakes.length = n;
  }

  function burst(x, y, n, o = {}) {
    const { power = 700, spread = Math.PI * 2, angle = -Math.PI / 2, colors = PARTY, dots = false, life = 2.6, gravity = 1100 } = o;
    for (let i = 0; i < n; i++) {
      const a = angle + rand(-spread / 2, spread / 2);
      const v = power * rand(.25, 1);
      bits.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        w: dots ? rand(2, 5) : rand(6, 11),
        h: dots ? 0 : rand(8, 15),
        rot: rand(0, 6.28), vr: rand(-9, 9),
        flip: rand(0, 6.28), vf: rand(4, 11),
        c: pick(colors), life: life * rand(.6, 1), g: gravity, dots,
      });
    }
  }

  function frame(t) {
    const dt = Math.min(.05, (t - lastT) / 1000 || 0);
    lastT = t;

    sx.clearRect(0, 0, W, H);
    sx.fillStyle = '#fff';
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.ph += dt;
      if (f.y > H + 10) Object.assign(f, newFlake(false));
      sx.globalAlpha = f.a;
      sx.beginPath();
      sx.arc(f.x + Math.sin(f.ph) * f.sw, f.y, f.r, 0, 6.2832);
      sx.fill();
    }
    sx.globalAlpha = 1;

    if (bits.length || confDirty) {
      cx.clearRect(0, 0, W, H);
      confDirty = bits.length > 0;
      bits = bits.filter(b => b.life > 0 && b.y < H + 40);
      for (const b of bits) {
        b.vy += b.g * dt;
        b.vx *= 1 - 1.4 * dt;
        b.vy *= 1 - .5 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
        b.flip += b.vf * dt;
        b.life -= dt;
        cx.globalAlpha = Math.max(0, Math.min(1, b.life * 2.5));
        cx.fillStyle = b.c;
        if (b.dots) {
          cx.beginPath();
          cx.arc(b.x, b.y, b.w, 0, 6.2832);
          cx.fill();
        } else {
          cx.save();
          cx.translate(b.x, b.y);
          cx.rotate(b.rot);
          cx.scale(1, Math.cos(b.flip));
          cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
          cx.restore();
        }
      }
      cx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }

  function flashFx(peak = .95) {
    $('#flash').animate([{ opacity: 0 }, { opacity: peak, offset: .15 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
  }

  function shake(px) {
    if (reduce) return;
    stage.animate([
      { transform: 'translate(0,0)' },
      { transform: `translate(${px}px,${-px * .6}px)` },
      { transform: `translate(${-px * .8}px,${px * .5}px)` },
      { transform: `translate(${px * .5}px,${px * .3}px)` },
      { transform: 'translate(0,0)' },
    ], { duration: 260, easing: 'ease-out' });
  }

  // Shared with js/dance.js.
  window.APP = { burst, flashFx, player: () => (me && !demo ? me.name : '') };

  const centerOf = el => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };

  /* ------------------------------------------------------------------ */
  /* Build: title letters, garland, roster                               */
  /* ------------------------------------------------------------------ */

  function buildTitle() {
    $$('.w').forEach(w => {
      w.innerHTML = [...w.dataset.text].map(c => `<span class="ch">${c}</span>`).join('');
    });
  }

  function buildSeal() {
    const pts = [];
    for (let i = 0; i < 56; i++) {
      const r = i % 2 ? 87 : 98;
      const a = i / 56 * Math.PI * 2;
      pts.push((100 + Math.cos(a) * r).toFixed(1) + ',' + (100 + Math.sin(a) * r).toFixed(1));
    }
    const star = $('.seal .burst');
    if (star) star.setAttribute('points', pts.join(' '));
  }

  function buildGarland() {
    const g = $('#garland');
    const swags = 3, N = 11;
    const yAt = t => {
      const u = (t * swags) % 1;
      return 7 + 24 * (1 - (2 * u - 1) ** 2);
    };
    let d = '';
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      d += (i ? 'L' : 'M') + (t * 100).toFixed(2) + ' ' + yAt(t).toFixed(2);
    }
    let html = `<svg viewBox="0 0 100 46" preserveAspectRatio="none"><path d="${d}"/></svg>`;
    for (let k = 0; k < N; k++) {
      const t = (k + .5) / N;
      html += `<i class="bulb" style="left:${(t * 100).toFixed(2)}%;top:${(yAt(t) + 2).toFixed(1)}px;--c:${PARTY[k % PARTY.length]};--i:${k}"></i>`;
    }
    g.innerHTML = html;
  }

  const grid = $('#grid');

  function buildRoster() {
    ROSTER.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'elf' + (p.signed === false ? ' pending' : '');
      li.dataset.id = p.id;
      li.style.setProperty('--i', i);
      li.innerHTML = '<div class="bob"><div class="ring"><img alt="" draggable="false"></div><svg class="hat"><use href="#hat"/></svg></div><div class="name"></div>';
      const img = $('img', li);
      img.src = `faces/${p.id}.jpg`;
      img.alt = p.name;
      $('.name', li).textContent = p.name;
      li.addEventListener('click', () => openZoom(p, i));
      grid.appendChild(li);
    });
  }

  // Pick the column count that gives the biggest faces for this screen.
  function layout() {
    const n = ROSTER.length;
    if (!n) return;
    const availW = stage.clientWidth - 16;
    const availH = $('#roster').clientHeight;
    let best = { face: 0, cols: 3 };
    for (let cols = 3; cols <= 6; cols++) {
      const rows = Math.ceil(n / cols);
      const fw = availW / cols - 12;
      const fh = (availH / rows - 10) / 1.56;
      const face = Math.min(fw, fh, 128);
      if (face > best.face + .5) best = { face, cols };
    }
    stage.style.setProperty('--face', Math.max(44, Math.floor(best.face)) + 'px');
    stage.style.setProperty('--cols', best.cols);
    $$('.elf').forEach((li, i) => {
      li.style.setProperty('--c', RING[(i + Math.floor(i / best.cols)) % RING.length]);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Intro                                                               */
  /* ------------------------------------------------------------------ */

  let busy = false;

  async function dropWord(w) {
    const letters = $$('.ch', w);
    const done = letters.map((ch, i) => anim(ch, [
      { opacity: 0, transform: `translateY(-90vh) rotate(${rand(-40, 40)}deg)` },
      { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1.12,.82)', offset: .62 },
      { opacity: 1, transform: 'translateY(-18%) rotate(0deg) scale(.96,1.06)', offset: .8 },
      { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1)' },
    ], { duration: 620, delay: i * 65, easing: 'cubic-bezier(.4,0,.7,1)' }));
    await sleep((letters.length - 1) * 65 + 390);
    shake(7);
    sfx('thud', .7);
    await Promise.all(done);
  }

  async function slamStamp() {
    const stamp = $('.stamp');
    const done = anim(stamp, [
      { opacity: 0, transform: 'rotate(-22deg) scale(3.4)' },
      { opacity: 1, transform: 'rotate(-4deg) scale(.92)', offset: .55 },
      { opacity: 1, transform: 'rotate(-7deg) scale(1.06)', offset: .78 },
      { opacity: 1, transform: 'rotate(-6deg) scale(1)' },
    ], { duration: 520, easing: 'cubic-bezier(.5,0,.9,.4)' });
    await sleep(286);
    shake(12);
    sfx('thud', 1);
    const ring = document.createElement('div');
    ring.className = 'shock';
    $('.stamp-wrap').appendChild(ring);
    ring.animate([{ transform: 'scale(.3)', opacity: .9 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: 600, easing: 'ease-out' }).finished.then(() => ring.remove(), () => ring.remove());
    const [x, y] = centerOf(stamp);
    burst(x, y, 46, { power: 520, colors: ['#f5c542', '#ffd964', '#fff4dc'] });
    await done;
  }

  async function land(li, k) {
    const done = anim(li, [
      { opacity: 1, transform: `translateY(-105vh) rotate(${rand(-30, 30)}deg)` },
      { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1.1,.86)', offset: .58 },
      { opacity: 1, transform: 'translateY(-16%) rotate(0deg) scale(.96,1.05)', offset: .76 },
      { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1.03,.97)', offset: .9 },
      { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1)' },
    ], { duration: 760, easing: 'cubic-bezier(.45,0,.75,1)' });
    await sleep(440);
    sfx('land', k);
    const r = $('.ring', li).getBoundingClientRect();
    burst(r.left + r.width / 2, r.bottom, 9, { power: 190, spread: Math.PI, colors: ['#fff'], dots: true, life: .7, gravity: 320 });
    anim($('.hat', li), [
      { opacity: 0, transform: 'translateY(-70px) rotate(-60deg)' },
      { opacity: 1, transform: 'translateY(3px) rotate(-11deg)', offset: .7 },
      { opacity: 1, transform: 'translateY(0) rotate(-17deg)' },
    ], { duration: 420, delay: 120, easing: 'cubic-bezier(.3,0,.5,1)' });
    anim($('.name', li), [
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 300, delay: 200, easing: 'ease-out' });
    await done;
  }

  async function rainFaces() {
    const elves = $$('.elf');
    const order = elves.map((_, i) => i).sort(() => Math.random() - .5);
    await Promise.all(order.map((idx, k) => sleep(k * 140).then(() => land(elves[idx], k))));
  }

  // Timer-driven (not requestAnimationFrame) so it still finishes in a background tab.
  function countUp(el, to, ms) {
    return new Promise(resolve => {
      const t0 = performance.now();
      let lastTick = 0;
      (function step() {
        const now = performance.now();
        const p = Math.min(1, (now - t0) / ms);
        el.textContent = String(Math.round(to * (1 - (1 - p) ** 3))).padStart(2, '0');
        if (now - lastTick > 55) {
          lastTick = now;
          sfx('tick');
        }
        if (p < 1) setTimeout(step, 28);
        else resolve();
      })();
    });
  }

  // 97: gold seal spins in and the year counts up.
  async function playAnnata() {
    const seal = $('.seal'), num = $('.seal-num');
    if (!seal || !num) return;
    const gold = ['#f5c542', '#ffd964', '#fff4dc'];
    num.textContent = '00';
    const done = anim(seal, [
      { opacity: 0, transform: 'scale(0) rotate(-220deg)' },
      { opacity: 1, transform: 'scale(1.18) rotate(10deg)', offset: .6 },
      { opacity: 1, transform: 'scale(.95) rotate(-3deg)', offset: .8 },
      { opacity: 1, transform: 'scale(1) rotate(0deg)' },
    ], { duration: 700, easing: 'cubic-bezier(.3,0,.4,1)' });
    await sleep(420);
    shake(9);
    sfx('thud', .9);
    let [x, y] = centerOf(seal);
    burst(x, y, 40, { power: 480, colors: gold });
    await done;

    await countUp(num, 97, reduce ? 200 : 1100);
    sfx('pop');
    shake(6);
    num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.38)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(.2,.8,.3,1)' });
    [x, y] = centerOf(seal);
    burst(x, y, 70, { power: 640, colors: gold });
  }

  function wave() {
    $$('.elf .ring').forEach((ring, i) => {
      ring.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 380, delay: i * 55, easing: 'ease-in-out' });
    });
  }

  function lightsOn() {
    $$('.bulb').forEach((b, i) => setTimeout(() => b.classList.add('on'), i * 70));
  }

  async function playIntro() {
    if (busy) return;
    busy = true;
    const wasRoster = stage.dataset.phase === 'roster';
    bar.classList.remove('show');
    $$('.bulb').forEach(b => b.classList.remove('on'));
    resetAnims();
    stage.dataset.phase = 'title';
    sfx('music');
    await sleep(wasRoster ? 850 : 150);

    await dropWord($('.w1'));
    await sleep(90);
    await dropWord($('.w2'));
    await sleep(160);
    await slamStamp();
    await sleep(500);

    stage.dataset.phase = 'annata';
    await sleep(480);
    await playAnnata();
    await sleep(1000);

    stage.dataset.phase = 'roster';
    await sleep(720);
    await rainFaces();
    lightsOn();
    wave();
    sfx('pop');
    const [x] = centerOf(stage);
    burst(x, H * .3, 70, { power: 620 });
    await sleep(450);
    bar.classList.add('show');
    busy = false;
  }

  /* ------------------------------------------------------------------ */
  /* Tap a face                                                          */
  /* ------------------------------------------------------------------ */

  const zoom = $('#zoom');

  function openZoom(p, i) {
    if (busy) return;
    $('img', zoom).src = `faces/${p.id}.jpg`;
    $('.zoom-name', zoom).textContent = p.name;
    $('.zoom-sub', zoom).textContent = p.signed === false ? 'Non ha ancora firmato…' : `Elfo n° ${i + 1}`;
    $('.big-face', zoom).style.setProperty('--c', RING[i % RING.length]);
    zoom.hidden = false;
    requestAnimationFrame(() => zoom.classList.add('on'));
    $('.zoom-card', zoom).animate([
      { transform: 'scale(.3) rotate(-25deg)' },
      { transform: 'scale(1.08) rotate(4deg)', offset: .6 },
      { transform: 'scale(1) rotate(0deg)' },
    ], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  zoom.addEventListener('click', () => {
    zoom.classList.remove('on');
    setTimeout(() => { zoom.hidden = true; }, 300);
  });

  /* ------------------------------------------------------------------ */
  /* Personal link: the token in the URL unlocks one person's result     */
  /* ------------------------------------------------------------------ */

  let me = null, to = null, hint = '', demo = false;

  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function unlock(token) {
    const enc = new TextEncoder();
    const material = await crypto.subtle.importKey('raw', enc.encode(token), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(DRAW.salt), iterations: DRAW.iters, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    for (const blob of DRAW.blobs) {
      const raw = b64(blob);
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12));
        return JSON.parse(new TextDecoder().decode(plain));
      } catch (e) { /* not this one */ }
    }
    return null;
  }

  const DEMO_HINT = 'Esempio: qui l’elfo ti porta un’idea regalo.';
  // Codes are typed by hand: ignore case, spaces and dashes.
  const norm = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  // Tries a code. Changes who "me" is only if the code is good.
  async function identify(raw, remember = true) {
    const token = norm(raw);
    if (!token) return 'bad';
    if (token === 'DEMO') {
      demo = true;
      me = ROSTER[0];
      to = pick(ROSTER.slice(1));
      hint = DEMO_HINT;
      return 'ok';
    }
    let res = null;
    if (DRAW && window.crypto && crypto.subtle) {
      try { res = await unlock(token); } catch (e) { res = null; }
    }
    if (!res || !byId[res.g] || !byId[res.r]) return 'bad';
    demo = false;
    me = byId[res.g];
    to = byId[res.r];
    hint = typeof res.h === 'string' ? res.h : '';
    if (remember) {
      try { localStorage.setItem(LS_KEY, token); } catch (e) { /* ignore */ }
    }
    return 'ok';
  }

  // On load: a code in the address wins, else the one this phone used before.
  async function resolveToken() {
    me = to = null;
    hint = '';
    demo = false;
    const fromLink = norm((location.hash || '').slice(1));
    if (fromLink) return identify(fromLink);
    let stored = '';
    try { stored = localStorage.getItem(LS_KEY) || ''; } catch (e) { stored = ''; }
    if (!stored) return 'none';
    if (await identify(stored, false) === 'ok') return 'ok';
    try { localStorage.setItem(LS_KEY, ''); } catch (e) { /* ignore */ }
    return 'none';
  }

  const codeBtn = $('#codeBtn');

  function applyMode(mode) {
    const signed = ROSTER.filter(p => p.signed !== false).length;
    $$('.elf').forEach(li => li.classList.toggle('me', !!me && !demo && li.dataset.id === me.id));
    cta.hidden = mode !== 'ok';
    codeBtn.hidden = mode === 'ok' || !DRAW;
    statusEl.textContent = '';
    if (mode === 'ok') {
      statusEl.append(demo ? 'Modalità demo: estrazione finta. ' : `Ciao ${me.name}! Il tuo regalo ti aspetta 👇 `);
      const other = document.createElement('button');
      other.type = 'button';
      other.className = 'linkbtn';
      other.textContent = demo ? 'Inserisci il tuo codice' : 'Non sei tu?';
      other.addEventListener('click', openCode);
      statusEl.append(other);
    } else if (mode === 'bad') {
      statusEl.textContent = 'Codice non valido 😬 Riprova o chiedi a Francesco.';
    } else if (DRAW) {
      statusEl.textContent = `${signed} elfi a bordo, estrazione fatta! 🎁 Scrivi il codice che ti è arrivato e scopri la persona.`;
    } else {
      statusEl.textContent = `${signed} elfi a bordo. Estrazione in arrivo…`;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Code entry                                                          */
  /* ------------------------------------------------------------------ */

  const codeOv = $('#code');
  const codeInput = $('#codeInput');
  const codeErr = $('#codeErr');
  const codeGo = $('#codeGo');
  let checking = false;

  function openCode() {
    codeInput.value = '';
    codeErr.textContent = '';
    codeOv.hidden = false;
    requestAnimationFrame(() => codeOv.classList.add('on'));
    $('.code-card', codeOv).animate([
      { transform: 'translateY(-40px) scale(.9)', opacity: 0 },
      { transform: 'translateY(0) scale(1)', opacity: 1 },
    ], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
    codeInput.focus();
  }

  function closeCode() {
    codeInput.blur();
    codeOv.classList.remove('on');
    setTimeout(() => { codeOv.hidden = true; }, 300);
  }

  $('#codeForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (checking) return;
    checking = true;
    codeErr.textContent = '';
    codeGo.textContent = 'Controllo…';
    const mode = await identify(codeInput.value);
    checking = false;
    codeGo.textContent = 'Scopri la persona';
    if (mode !== 'ok') {
      codeErr.textContent = 'Codice non valido 😬 Riprova.';
      $('.code-card', codeOv).animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' },
        { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' },
      ], { duration: 320 });
      codeInput.select();
      return;
    }
    applyMode('ok');
    closeCode();
    await sleep(320);
    playReveal();
  });
  $('#codeClose').addEventListener('click', closeCode);
  codeBtn.addEventListener('click', openCode);

  /* ------------------------------------------------------------------ */
  /* Reveal                                                              */
  /* ------------------------------------------------------------------ */

  const rv = $('#reveal');
  const wheel = $('.wheel', rv);
  const wheelFace = $('.wheel-face', rv);
  const who = $('.who', rv);
  let revealing = false;

  function showFace(id) {
    $$('img', wheelFace).forEach(img => img.classList.toggle('on', img.dataset.id === id));
  }

  async function playReveal() {
    if (!me || !to || revealing) return;
    revealing = true;
    if (!wheelFace.children.length) {
      ROSTER.forEach(p => {
        const img = new Image();
        img.src = `faces/${p.id}.jpg`;
        img.alt = '';
        img.dataset.id = p.id;
        wheelFace.appendChild(img);
      });
    }
    let badge = $('.demo-badge', rv);
    if (demo && !badge) {
      badge = document.createElement('div');
      badge.className = 'demo-badge';
      badge.textContent = 'DEMO';
      rv.appendChild(badge);
    } else if (!demo && badge) {
      badge.remove();
    }

    rv.classList.remove('done');
    $('.hi', rv).textContent = `Ciao ${me.name}!`;
    who.textContent = '';
    const hat = $('.hat', wheel), shh = $('.shh', rv), btns = $('.btns', rv), hintBtn = $('#hintBtn');
    [hat, shh, btns, hintBtn].forEach(el => el.getAnimations().forEach(a => a.cancel()));
    hintBtn.hidden = !hint;
    showFace('');
    rv.hidden = false;
    requestAnimationFrame(() => rv.classList.add('on'));
    sfx('duck', true);
    await sleep(700);

    // Roulette: fast, then slower and slower.
    wheel.classList.add('spinning');
    const pool = ROSTER.filter(p => p.id !== me.id && p.signed !== false);
    const steps = [];
    for (let d = 60; d < 470; d *= 1.13) steps.push(d);
    let prev = null;
    for (let k = 0; k < steps.length; k++) {
      const nearEnd = k >= steps.length - 2;
      let p = pick(pool);
      for (let tries = 0; tries < 20 && (p === prev || (nearEnd && p.id === to.id)); tries++) p = pick(pool);
      prev = p;
      showFace(p.id);
      wheelFace.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 90 });
      sfx('tick');
      await sleep(reduce ? 40 : steps[k]);
    }
    wheel.classList.remove('spinning');
    await wheelFace.animate([{ transform: 'scale(1)' }, { transform: 'scale(.86)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});

    // Land.
    showFace(to.id);
    flashFx(.85);
    sfx('fanfare');
    wheelFace.animate([
      { transform: 'scale(.86)' },
      { transform: 'scale(1.16)', offset: .5 },
      { transform: 'scale(.97)', offset: .78 },
      { transform: 'scale(1)' },
    ], { duration: 620, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
    const [x, y] = centerOf(wheel);
    burst(x, y, 150, { power: 900 });
    setTimeout(() => burst(0, H * .85, 80, { power: 1100, angle: -Math.PI / 3, spread: .9 }), 250);
    setTimeout(() => burst(W, H * .85, 80, { power: 1100, angle: -Math.PI * 2 / 3, spread: .9 }), 400);

    hat.animate([
      { opacity: 0, transform: 'translateY(-120px) rotate(-70deg)' },
      { opacity: 1, transform: 'translateY(4px) rotate(-10deg)', offset: .7 },
      { opacity: 1, transform: 'translateY(0) rotate(-17deg)' },
    ], { duration: 520, delay: 380, easing: 'cubic-bezier(.3,0,.5,1)', fill: 'both' });

    const name = to.name.toUpperCase();
    who.style.fontSize = name.length > 9 ? 'min(10vw, 48px)' : '';
    who.innerHTML = '';
    [...name].forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c === ' ' ? ' ' : c;
      who.appendChild(s);
      s.animate([
        { opacity: 0, transform: `scale(0) rotate(${rand(-60, 60)}deg)` },
        { opacity: 1, transform: 'scale(1.3) rotate(0deg)', offset: .6 },
        { opacity: 1, transform: 'scale(1) rotate(0deg)' },
      ], { duration: 420, delay: 300 + i * 60, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' });
    });
    shh.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 400, delay: 1300, fill: 'both' });
    hintBtn.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.08)', offset: .7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, delay: 1500, fill: 'both' });
    btns.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1700, fill: 'both' });
    await sleep(1700);
    rv.classList.add('done');
    revealing = false;
    sfx('duck', false);
  }

  /* The gift hint for the person you drew, delivered by an elf. It travels inside the
     encrypted result, so only whoever drew that person can read it. */

  const hintOv = $('#hint');
  const GOLD = ['#f5c542', '#ffd964', '#fff4dc'];
  let hintBusy = false;

  async function openHint() {
    if (!hint || !to || hintBusy) return;
    hintBusy = true;
    const wrap = $('.hint-wrap', hintOv), elf = $('.elfo', hintOv), card = $('.hint-card', hintOv);
    const typed = $('.hint-typed', hintOv), rest = $('.hint-rest', hintOv);
    const isOpen = () => hintOv.classList.contains('on');
    $('.hint-for', hintOv).textContent = `Suggerimento per ${to.name}`;
    typed.textContent = '';
    rest.textContent = hint;   // invisible, but keeps the card at its final size while the text types
    hintOv.hidden = false;
    hintOv.classList.add('on');
    const peek = `calc(100% - ${Math.round(elf.getBoundingClientRect().height * .62)}px)`;

    // 1. The elf peeks over the bottom edge and looks around.
    await wrap.animate([{ transform: 'translateY(110%)' }, { transform: `translateY(${peek})` }],
      { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' }).finished.catch(() => {});
    sfx('land', 2);
    await elf.animate([
      { transform: 'rotate(0deg)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' },
      { transform: 'rotate(-8deg)' }, { transform: 'rotate(0deg)' },
    ], { duration: 700, easing: 'ease-in-out' }).finished.catch(() => {});

    // 2. It jumps up, holding the note.
    if (isOpen()) {
      sfx('pop');
      card.animate([
        { transform: 'rotate(-9deg) scale(.86)' },
        { transform: 'rotate(3deg) scale(1.03)', offset: .6 },
        { transform: 'rotate(-1.2deg) scale(1)' },
      ], { duration: 620, easing: 'ease-out' });
      await wrap.animate([
        { transform: `translateY(${peek})` },
        { transform: 'translateY(-7%)', offset: .55 },
        { transform: 'translateY(2%)', offset: .8 },
        { transform: 'translateY(0)' },
      ], { duration: 620, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'forwards' }).finished.catch(() => {});
    }
    if (isOpen()) {
      const r = card.getBoundingClientRect();
      burst(r.left + 24, r.top, 24, { power: 380, colors: GOLD, spread: 1.6, angle: -Math.PI * .62 });
      burst(r.right - 24, r.top, 24, { power: 380, colors: GOLD, spread: 1.6, angle: -Math.PI * .38 });
    }

    // 3. The hint writes itself.
    for (let i = 1; i <= hint.length && isOpen(); i++) {
      typed.textContent = hint.slice(0, i);
      rest.textContent = hint.slice(i);
      if (i % 3 === 0) sfx('tick');
      await sleep(reduce ? 0 : 26);
    }
    hintBusy = false;
  }

  function closeHint() {
    if (!hintOv.classList.contains('on')) return;
    hintOv.classList.remove('on');
    const wrap = $('.hint-wrap', hintOv);
    wrap.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }], { duration: 300, easing: 'ease-in', fill: 'forwards' })
      .finished.catch(() => {}).then(() => {
        hintOv.hidden = true;
        wrap.getAnimations().forEach(a => a.cancel());
      });
  }

  function closeReveal() {
    if (revealing) return;
    rv.classList.remove('on');
    setTimeout(() => { rv.hidden = true; }, 300);
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  const gift = $('#gift');

  gift.addEventListener('click', async () => {
    if (gift.classList.contains('opening')) return;
    gift.classList.add('opening');
    sfx('start');
    await gift.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.12,.84)' },
      { transform: 'scale(.94,1.1)' },
      { transform: 'scale(1)' },
    ], { duration: 380, easing: 'ease-in-out' }).finished.catch(() => {});
    $('.gift-lid', gift).animate([
      { transform: 'translateY(0) rotate(0deg)', opacity: 1 },
      { transform: 'translateY(-170px) rotate(28deg)', opacity: 0 },
    ], { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    $('.gift-box', gift).animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.25)', opacity: 0 },
    ], { duration: 420, delay: 120, fill: 'forwards' });
    flashFx();
    sfx('pop');
    const [x, y] = centerOf(gift);
    burst(x, y, 150, { power: 900 });
    await Promise.race([document.fonts ? document.fonts.ready : sleep(0), sleep(1200)]);
    await sleep(420);
    playIntro();
  });

  $('#replay').addEventListener('click', playIntro);
  cta.addEventListener('click', playReveal);
  $('#again').addEventListener('click', playReveal);
  $('#close').addEventListener('click', closeReveal);
  $('#hintBtn').addEventListener('click', openHint);
  hintOv.addEventListener('click', closeHint);

  buildTitle();
  buildSeal();
  buildGarland();
  buildRoster();
  sizeCanvases();
  layout();
  requestAnimationFrame(frame);
  window.addEventListener('resize', () => { sizeCanvases(); layout(); });
  window.addEventListener('hashchange', () => resolveToken().then(applyMode));
  resolveToken().then(applyMode);
})();
