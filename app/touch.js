// Touch controls: on-screen d-pad and buttons that send the same key events as the keyboard.
(() => {
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!isTouch) return;
  document.body.classList.add('touch');

  const send = (type, key) => dispatchEvent(new KeyboardEvent(type, { key }));
  const held = new Set();
  const press = k => { if (!held.has(k)) { held.add(k); send('keydown', k); } };
  const release = k => { if (held.delete(k)) send('keyup', k); };

  const ui = document.createElement('div');
  ui.id = 'touch';
  ui.innerHTML = `
    <div id="dpad"><span class="u"></span><span class="d"></span><span class="l"></span><span class="r"></span></div>
    <div id="sys"><button data-k="Enter">START</button><button data-k="m">MUSIC</button></div>
    <div id="btns">
      <button data-k="u" class="s">UPPER</button><button data-k="l" class="s">SPECIAL</button>
      <button data-k="Shift" class="s">CROUCH</button><button data-k=" ">JUMP</button>
      <button data-k="k">KICK</button><button data-k="j" class="big">PUNCH</button>
    </div>`;
  document.body.appendChild(ui);

  // Buttons: hold while touched; several can be held at once.
  for (const b of ui.querySelectorAll('button')) {
    const k = b.dataset.k;
    const up = e => { e.preventDefault(); b.classList.remove('on'); release(k); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); press(k); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }

  // D-pad: the thumb can slide between directions, including diagonals.
  const pad = document.getElementById('dpad'), DIRS = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
  let padId = null;
  const setDirs = on => {
    for (const [c, k] of Object.entries(DIRS)) {
      pad.querySelector('.' + c).classList.toggle('on', on.has(c));
      on.has(c) ? press(k) : release(k);
    }
  };
  const aim = e => {
    const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    const on = new Set(), dz = .12;
    if (x < -dz) on.add('l'); if (x > dz) on.add('r'); if (y < -dz) on.add('u'); if (y > dz) on.add('d');
    setDirs(on);
  };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); padId = e.pointerId; pad.setPointerCapture(padId); aim(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padId) aim(e); });
  const padEnd = e => { if (e.pointerId === padId) { padId = null; setDirs(new Set()); } };
  pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd);

  // Tapping the game screen acts as START, so menus work without hunting for the button.
  const cv = document.getElementById('c');
  cv.addEventListener('pointerdown', e => { e.preventDefault(); press('Enter'); });
  cv.addEventListener('pointerup', () => release('Enter'));
  cv.addEventListener('pointercancel', () => release('Enter'));

  // iOS only unlocks audio on touch end, so start/resume it on every lift-off.
  addEventListener('touchend', () => { if (typeof initAudio === 'function') initAudio(); }, { passive: true });

  // Let go of everything if the page loses focus mid-touch.
  addEventListener('blur', () => { [...held].forEach(release); setDirs(new Set()); });
  document.addEventListener('contextmenu', e => e.preventDefault());
})();
