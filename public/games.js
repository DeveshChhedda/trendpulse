/* TrendPulse games — all built in-house, no third-party code or assets.
   Each game: start(ctx) -> { stop() }. ctx: root, score(n), best(n, lowerIsBetter), msg(text), api */
window.TPGames = (() => {
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const h = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t.firstElementChild; };
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Shared swipe + key input. Returns a remover.
  function onDirection(el, cb) {
    const keys = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const kd = (e) => { const d = keys[e.key]; if (d) { e.preventDefault(); cb(d); } };
    let sx, sy;
    const ts = (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
    const te = (e) => {
      if (sx === undefined) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      sx = undefined;
    };
    addEventListener('keydown', kd);
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchend', te);
    return () => { removeEventListener('keydown', kd); el.removeEventListener('touchstart', ts); el.removeEventListener('touchend', te); };
  }

  function canvas(ctx, w, h2) {
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr; c.height = h2 * dpr; c.style.width = w + 'px'; c.style.aspectRatio = `${w} / ${h2}`;
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    ctx.root.innerHTML = ''; ctx.root.appendChild(c);
    return { c, g };
  }

  // ---------------- 2048 ----------------
  const g2048 = {
    id: '2048', name: '2048', icon: '🔢', bg: 'linear-gradient(135deg,#f9d77e,#f28b50)', tag: 'Classic',
    desc: 'Slide and merge tiles until you reach 2048.', how: 'Use arrow keys or swipe. Tiles with the same number merge.',
    start(ctx) {
      const COLORS = { 2: '#eee4da', 4: '#ede0c8', 8: '#f2b179', 16: '#f59563', 32: '#f67c5f', 64: '#f65e3b', 128: '#edcf72', 256: '#edcc61', 512: '#edc850', 1024: '#edc53f', 2048: '#edc22e' };
      let grid = Array(16).fill(0), score = 0, over = false, won = false;
      const el = h('<div class="g2048"></div>');
      ctx.root.innerHTML = ''; ctx.root.appendChild(el);
      const add = () => { const e = grid.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); if (e.length) grid[e[rand(e.length)]] = Math.random() < 0.9 ? 2 : 4; };
      const draw = (merged = []) => {
        el.innerHTML = grid.map((v, i) => `<div class="t ${merged.includes(i) ? 'pop' : ''}" style="${v ? `background:${COLORS[v] || '#3c3a32'};color:${v > 4 ? '#fff' : '#776e65'};font-size:calc(var(--s) / ${v > 999 ? 15 : v > 99 ? 12 : 9})` : ''}">${v || ''}</div>`).join('');
        ctx.score(score);
      };
      const lines = (dir) => [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => ({ left: r * 4 + c, right: r * 4 + 3 - c, up: c * 4 + r, down: (3 - c) * 4 + r }[dir])));
      const canMove = () => grid.some((v, i) => !v || (i % 4 < 3 && v === grid[i + 1]) || (i < 12 && v === grid[i + 4]));
      const move = (dir) => {
        if (over) return;
        let moved = false; const merged = [];
        for (const line of lines(dir)) {
          const vals = line.map((i) => grid[i]).filter(Boolean);
          const out = [];
          for (let i = 0; i < vals.length; i++) {
            if (vals[i] === vals[i + 1]) { out.push(vals[i] * 2); score += vals[i] * 2; merged.push(line[out.length - 1]); if (vals[i] * 2 === 2048 && !won) { won = true; ctx.msg('You reached 2048! Keep going.'); } i++; }
            else out.push(vals[i]);
          }
          line.forEach((idx, k) => { const v = out[k] || 0; if (grid[idx] !== v) moved = true; grid[idx] = v; });
        }
        if (!moved) return;
        add(); draw(merged);
        if (!canMove()) { over = true; ctx.msg(ctx.best(score) ? `Game over: ${score}. New best!` : `Game over: ${score}`); }
      };
      add(); add(); draw();
      const off = onDirection(el, move);
      return { stop: off };
    },
  };

  // ---------------- Snake ----------------
  const snake = {
    id: 'snake', name: 'Snake', icon: '🐍', bg: 'linear-gradient(135deg,#5ee7a0,#0e7c86)', tag: 'Arcade',
    desc: 'Eat, grow and don’t bite your own tail.', how: 'Arrow keys, WASD or swipe to turn. It speeds up as you grow.',
    start(ctx) {
      const N = 20, S = 20;
      const { g } = canvas(ctx, N * S, N * S);
      let body = [{ x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }], dir = { x: 1, y: 0 }, queue = [], food, score = 0, speed = 130, timer, dead = false;
      const place = () => { do food = { x: rand(N), y: rand(N) }; while (body.some((b) => b.x === food.x && b.y === food.y)); };
      const draw = () => {
        g.fillStyle = css('--paper'); g.fillRect(0, 0, N * S, N * S);
        g.fillStyle = css('--rule'); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if ((i + j) % 2) g.fillRect(i * S, j * S, S, S);
        g.fillStyle = '#ff3d7f'; g.beginPath(); g.arc(food.x * S + S / 2, food.y * S + S / 2, S / 2.6, 0, 7); g.fill();
        body.forEach((b, i) => { g.fillStyle = i ? '#16c47f' : '#0e7c86'; g.beginPath(); g.roundRect(b.x * S + 1, b.y * S + 1, S - 2, S - 2, 5); g.fill(); });
      };
      const tick = () => {
        if (queue.length) { const d = queue.shift(); if (d.x !== -dir.x || d.y !== -dir.y) dir = d; }
        const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };
        if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N || body.some((b) => b.x === head.x && b.y === head.y)) {
          dead = true; clearTimeout(timer); ctx.msg(ctx.best(score) ? `Crashed at ${score}. New best!` : `Crashed at ${score}. Press New game.`); return;
        }
        body.unshift(head);
        if (head.x === food.x && head.y === food.y) { score++; ctx.score(score); place(); speed = Math.max(60, speed - 3); } else body.pop();
        draw(); timer = setTimeout(tick, speed);
      };
      const D = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
      const off = onDirection(ctx.root, (d) => { if (!dead && queue.length < 3) queue.push(D[d]); });
      place(); draw(); ctx.msg('Press an arrow key or swipe to start');
      let started = false;
      const begin = onDirection(ctx.root, () => { if (!started) { started = true; ctx.msg(''); tick(); } });
      return { stop: () => { clearTimeout(timer); off(); begin(); } };
    },
  };

  // ---------------- Minesweeper ----------------
  const mines = {
    id: 'minesweeper', name: 'Minesweeper', icon: '💣', bg: 'linear-gradient(135deg,#9aa4c8,#4a4f6e)', tag: 'Puzzle',
    desc: 'Clear the field without hitting a mine.', how: 'Click to reveal. Right-click or long-press to flag. Your score is your time in seconds; lower is better.',
    start(ctx) {
      const W = 10, H = 10, M = 14;
      let cells, opened = 0, first = true, done = false, t0, timer;
      const el = h(`<div class="mines" style="grid-template-columns:repeat(${W},auto)"></div>`);
      ctx.root.innerHTML = ''; ctx.root.appendChild(el);
      cells = [...Array(W * H)].map(() => ({ mine: false, open: false, flag: false, n: 0 }));
      const nb = (i) => { const x = i % W, y = (i / W) | 0, out = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const nx = x + dx, ny = y + dy; if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(ny * W + nx); } return out; };
      const lay = (safe) => {
        const banned = new Set([safe, ...nb(safe)]); let k = 0;
        while (k < M) { const i = rand(W * H); if (!cells[i].mine && !banned.has(i)) { cells[i].mine = true; k++; } }
        cells.forEach((c, i) => { c.n = nb(i).filter((j) => cells[j].mine).length; });
      };
      const NUMC = ['', '#4f7cff', '#16c47f', '#d6455d', '#7c5cff', '#ff7a1a', '#0e7c86', '#1b1f3b', '#7c809c'];
      const draw = () => {
        el.innerHTML = cells.map((c, i) => `<button data-i="${i}" class="${c.open ? 'open' : ''} ${c.open && c.mine ? 'boom' : ''}" style="${c.open && c.n ? `color:${NUMC[c.n]}` : ''}" aria-label="cell">${c.open ? (c.mine ? '💥' : c.n || '') : c.flag ? '🚩' : ''}</button>`).join('');
      };
      const open = (i) => {
        const c = cells[i]; if (c.open || c.flag) return;
        c.open = true; opened++;
        if (c.mine) { done = true; clearInterval(timer); cells.forEach((x) => { if (x.mine) x.open = true; }); ctx.msg('Boom! Press New game to try again.'); return; }
        if (!c.n) nb(i).forEach(open);
      };
      const click = (i, flag) => {
        if (done) return;
        if (flag) { if (!cells[i].open) cells[i].flag = !cells[i].flag; draw(); return; }
        if (first) { first = false; lay(i); t0 = Date.now(); timer = setInterval(() => ctx.score(Math.floor((Date.now() - t0) / 1000)), 500); }
        open(i);
        if (!done && opened === W * H - M) { done = true; clearInterval(timer); const s = Math.floor((Date.now() - t0) / 1000); ctx.score(s); ctx.msg(ctx.best(s, true) ? `Cleared in ${s}s. New best!` : `Cleared in ${s}s!`); }
        draw();
      };
      let press;
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.dataset.long) click(+b.dataset.i, e.shiftKey); if (b) delete b.dataset.long; });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('button'); if (b) click(+b.dataset.i, true); });
      el.addEventListener('touchstart', (e) => { const b = e.target.closest('button'); if (!b) return; press = setTimeout(() => { b.dataset.long = 1; click(+b.dataset.i, true); }, 420); }, { passive: true });
      el.addEventListener('touchend', () => clearTimeout(press));
      draw();
      return { stop: () => clearInterval(timer) };
    },
  };

  // ---------------- Memory ----------------
  const memory = {
    id: 'memory', name: 'Memory Match', icon: '🧠', bg: 'linear-gradient(135deg,#ffb3c7,#9b5cff)', tag: 'Brain',
    desc: 'Flip cards and find all eight pairs.', how: 'Click two cards to flip them. Score is the number of moves; fewer is better.',
    start(ctx) {
      const icons = shuffle(['🏏', '🪔', '🥭', '🐘', '🚀', '🎬', '📈', '🛺']).slice(0, 8);
      const deck = shuffle([...icons, ...icons]).map((v) => ({ v, up: false, done: false }));
      let pick = [], moves = 0, lock = false, t0 = Date.now();
      const el = h('<div class="memory"></div>');
      ctx.root.innerHTML = ''; ctx.root.appendChild(el);
      const draw = () => { el.innerHTML = deck.map((c, i) => `<button data-i="${i}" class="${c.up ? 'up' : ''} ${c.done ? 'done' : ''}" aria-label="${c.up || c.done ? c.v : 'hidden card'}">${c.v}</button>`).join(''); };
      el.onclick = (e) => {
        const b = e.target.closest('button'); if (!b || lock) return;
        const c = deck[+b.dataset.i]; if (c.up || c.done) return;
        c.up = true; pick.push(c); draw();
        if (pick.length === 2) {
          moves++; ctx.score(moves); lock = true;
          setTimeout(() => {
            if (pick[0].v === pick[1].v) pick.forEach((p) => { p.done = true; p.up = false; });
            else pick.forEach((p) => { p.up = false; });
            pick = []; lock = false; draw();
            if (deck.every((x) => x.done)) ctx.msg(ctx.best(moves, true) ? `All pairs in ${moves} moves. New best!` : `All pairs in ${moves} moves, ${Math.round((Date.now() - t0) / 1000)}s.`);
          }, 650);
        }
      };
      draw();
      return { stop() {} };
    },
  };

  // ---------------- Tic-tac-toe ----------------
  const ttt = {
    id: 'tictactoe', name: 'Tic-Tac-Toe', icon: '⭕', bg: 'linear-gradient(135deg,#9ad8ff,#4f7cff)', tag: '2 levels',
    desc: 'Beat the computer. On Hard it never loses.', how: 'You are X. Score counts your wins this session. Switch difficulty below the board.',
    start(ctx) {
      let b = Array(9).fill(''), wins = TTT_STATE.wins, over = false;
      const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
      const winner = (s) => { for (const l of L) if (s[l[0]] && s[l[0]] === s[l[1]] && s[l[0]] === s[l[2]]) return { p: s[l[0]], l }; return s.every(Boolean) ? { p: 'draw', l: [] } : null; };
      const mm = (s, me) => {
        const w = winner(s); if (w) return { sc: w.p === 'O' ? 10 : w.p === 'X' ? -10 : 0 };
        let best = { sc: me === 'O' ? -99 : 99 };
        s.forEach((v, i) => { if (v) return; s[i] = me; const r = mm(s, me === 'O' ? 'X' : 'O'); s[i] = ''; if (me === 'O' ? r.sc > best.sc : r.sc < best.sc) best = { sc: r.sc, i }; });
        return best;
      };
      const wrap = h(`<div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="ttt"></div><div class="tabs"><button data-l="easy">Easy</button><button data-l="hard">Hard</button></div></div>`);
      const el = wrap.querySelector('.ttt');
      ctx.root.innerHTML = ''; ctx.root.appendChild(wrap); ctx.score(wins);
      const draw = (wl = []) => {
        el.innerHTML = b.map((v, i) => `<button data-i="${i}" class="${v === 'O' ? 'o' : ''} ${wl.includes(i) ? 'win' : ''}" aria-label="square ${i + 1}">${v}</button>`).join('');
        wrap.querySelectorAll('[data-l]').forEach((x) => x.classList.toggle('on', x.dataset.l === TTT_STATE.level));
      };
      const end = () => {
        const w = winner(b); if (!w) return false;
        over = true; draw(w.l);
        if (w.p === 'X') { wins++; TTT_STATE.wins = wins; ctx.score(wins); ctx.best(wins); ctx.msg('You win!'); }
        else ctx.msg(w.p === 'O' ? 'Computer wins.' : 'Draw.');
        return true;
      };
      el.onclick = (e) => {
        const t = e.target.closest('button'); if (!t || over || b[+t.dataset.i]) return;
        b[+t.dataset.i] = 'X'; draw(); if (end()) return;
        const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
        const i = TTT_STATE.level === 'easy' && Math.random() < 0.55 ? free[rand(free.length)] : mm(b, 'O').i;
        b[i] = 'O'; draw(); end();
      };
      wrap.querySelectorAll('[data-l]').forEach((x) => x.onclick = () => { TTT_STATE.level = x.dataset.l; draw(); });
      draw();
      return { stop() {} };
    },
  };
  const TTT_STATE = { wins: 0, level: 'hard' };

  // ---------------- Word guess ----------------
  const WORDS = 'about above actor adult after again agent agree ahead alarm album alert alive allow alone along alter among angle angry apple apply arena argue arise array aside asset audio award aware badge baker basic beach begin being below bench birth black blade blank blast blend blind block blood board boost bound brain brand brave bread break brick brief bring broad brown brush build bunch buyer cabin cable camel candy carry catch cause chain chair chalk charm chart chase cheap check chess chest chief child chili civic claim class clean clear click climb clock close cloud coach coast color comic coral count court cover craft crane crash cream crime crisp crowd crown curry cycle daily dance dealt debut delay depth diary digit dinner disco dozen draft drama dream dress drink drive eagle early earth eight elite empty enjoy enter entry equal error event exact exist extra faith false fancy feast fiber field fifth fight final first flame flash fleet float floor flour focus force forum found frame fresh front frost fruit funny giant given glass globe glory grace grade grain grand grant grape graph grass great green group guard guess guide happy heart heavy hello hobby honey horse hotel house human humor ideal image index inner input issue joint judge juice knife label large laser later laugh layer learn lemon level light limit local logic lucky lunch magic major mango march match mayor medal metal meter minor model money month motor mount mouse mouth movie music nerve never night noble noise north novel nurse ocean offer often olive onion orbit order other outer owner paint panel paper party pasta patch peace pearl phase phone photo piano pilot pitch pizza place plain plane plant plate point power press price pride prime print prize proof proud queen quick quiet quite radio raise rally range rapid ratio reach ready relax reply rider right river roast robot rough round route royal rugby ruler salad scale scene score sense serve seven shade shake shape share sharp sheep shelf shell shift shine shirt shock shoot short skill sleep slice smart smile smoke snack solar solid sound south space spare speak speed spice spike spoon sport staff stage stamp stand start state steam steel stick stock stone storm story sugar sunny super sweet table taste teach tempo thank theme thick thing think third throw tiger title toast today topic total touch tower track trade train treat trend trial tribe trick truck trust truth twist uncle union unity upper urban usual value video visit vital voice water wheat wheel while white whole woman world worry write yield young youth zebra'.split(' ');
  const word = {
    id: 'word', name: 'Word Guess', icon: '🔤', bg: 'linear-gradient(135deg,#a8f0c6,#3aa55d)', tag: 'Daily',
    desc: 'Find the hidden five-letter word in six tries.', how: 'Type or tap letters. Green is the right spot, yellow is in the word, grey is not in it. Score is guesses used.',
    start(ctx) {
      const day = Math.floor((Date.now() + 5.5 * 3600e3) / 864e5);
      const daily = !WORD_STATE.played.has(day);
      const answer = daily ? WORDS[(day * 7919) % WORDS.length] : WORDS[rand(WORDS.length)];
      const rows = [], marks = {}; let cur = '', done = false;
      const el = h('<div style="display:flex;flex-direction:column;align-items:center;gap:16px"><div class="wordle"></div><div class="kbd"></div></div>');
      ctx.root.innerHTML = ''; ctx.root.appendChild(el);
      ctx.msg(daily ? "Today's word" : 'Practice word');
      const grade = (g) => {
        const res = Array(5).fill('x'), pool = answer.split('');
        g.split('').forEach((c, i) => { if (c === answer[i]) { res[i] = 'g'; pool[i] = null; } });
        g.split('').forEach((c, i) => { if (res[i] !== 'g' && pool.includes(c)) { res[i] = 'y'; pool[pool.indexOf(c)] = null; } });
        return res;
      };
      const draw = () => {
        el.querySelector('.wordle').innerHTML = [...Array(6)].map((_, r) => `<div class="row">${[...Array(5)].map((_, i) => { const row = rows[r]; const ch = row ? row.g[i] : r === rows.length ? cur[i] || '' : ''; return `<div class="cell ${row ? row.m[i] : ''}">${ch}</div>`; }).join('')}</div>`).join('');
        el.querySelector('.kbd').innerHTML = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'].map((r) => `<div>${r.split('').map((k) => `<button data-k="${k}" class="${marks[k] || ''}">${k === '+' ? 'Enter' : k === '-' ? '⌫' : k}</button>`).join('')}</div>`).join('');
      };
      const key = (k) => {
        if (done) return;
        if (k === '-' || k === 'Backspace') cur = cur.slice(0, -1);
        else if (k === '+' || k === 'Enter') {
          if (cur.length < 5) { ctx.msg('Not enough letters'); return; }
          const m = grade(cur); rows.push({ g: cur, m });
          cur.split('').forEach((c, i) => { const rank = { g: 3, y: 2, x: 1 }; if (!marks[c] || rank[m[i]] > rank[marks[c]]) marks[c] = m[i]; });
          ctx.score(rows.length);
          if (cur === answer) { done = true; if (daily) WORD_STATE.played.add(day); ctx.msg(ctx.best(rows.length, true) ? `Solved in ${rows.length}. New best!` : `Solved in ${rows.length}!`); }
          else if (rows.length === 6) { done = true; if (daily) WORD_STATE.played.add(day); ctx.msg(`The word was ${answer.toUpperCase()}`); }
          cur = '';
        } else if (/^[a-z]$/i.test(k) && cur.length < 5) cur += k.toLowerCase();
        draw();
      };
      const kd = (e) => { if (e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT') return; if (/^[a-z]$/i.test(e.key) || e.key === 'Enter' || e.key === 'Backspace') { e.preventDefault(); key(e.key); } };
      addEventListener('keydown', kd);
      el.querySelector('.kbd').onclick = (e) => { const b = e.target.closest('button'); if (b) key(b.dataset.k); };
      draw();
      return { stop: () => removeEventListener('keydown', kd) };
    },
  };
  const WORD_STATE = { played: new Set() };

  // ---------------- Breakout ----------------
  const breakout = {
    id: 'breakout', name: 'Brick Breaker', icon: '🧱', bg: 'linear-gradient(135deg,#ffd27a,#ff7a1a)', tag: 'Arcade',
    desc: 'Bounce the ball and smash every brick.', how: 'Move the mouse or drag to steer the paddle. Arrow keys work too. Three lives.',
    start(ctx) {
      const W = 480, H = 360;
      const { c, g } = canvas(ctx, W, H);
      const cols = ['#ff3d7f', '#ff7a1a', '#f5b301', '#16c47f', '#4f7cff'];
      let bricks = [], paddle = W / 2, ball, lives = 3, score = 0, raf, running = false, keys = {};
      for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) bricks.push({ x: 12 + k * 51, y: 40 + r * 22, alive: true, c: cols[r] });
      const reset = () => { ball = { x: paddle, y: H - 40, vx: 3 * (Math.random() < 0.5 ? -1 : 1), vy: -4 }; };
      reset();
      const draw = () => {
        g.fillStyle = css('--paper'); g.fillRect(0, 0, W, H);
        bricks.forEach((b) => { if (b.alive) { g.fillStyle = b.c; g.beginPath(); g.roundRect(b.x, b.y, 46, 16, 4); g.fill(); } });
        g.fillStyle = css('--ink'); g.beginPath(); g.roundRect(paddle - 40, H - 22, 80, 10, 5); g.fill();
        g.fillStyle = '#0e7c86'; g.beginPath(); g.arc(ball.x, ball.y, 7, 0, 7); g.fill();
        g.fillStyle = css('--ink-3'); g.font = '600 13px Inter, sans-serif'; g.fillText('♥'.repeat(lives), 10, 22);
      };
      const step = () => {
        if (keys.ArrowLeft) paddle -= 7; if (keys.ArrowRight) paddle += 7;
        paddle = Math.max(40, Math.min(W - 40, paddle));
        ball.x += ball.vx; ball.y += ball.vy;
        if (ball.x < 7 || ball.x > W - 7) ball.vx *= -1;
        if (ball.y < 7) ball.vy *= -1;
        if (ball.y > H - 29 && ball.y < H - 12 && Math.abs(ball.x - paddle) < 46 && ball.vy > 0) { ball.vy = -Math.abs(ball.vy) * 1.02; ball.vx = (ball.x - paddle) / 8; }
        for (const b of bricks) if (b.alive && ball.x > b.x - 6 && ball.x < b.x + 52 && ball.y > b.y - 6 && ball.y < b.y + 22) { b.alive = false; ball.vy *= -1; score += 10; ctx.score(score); break; }
        if (ball.y > H + 10) { lives--; if (!lives) { running = false; draw(); ctx.msg(ctx.best(score) ? `Game over: ${score}. New best!` : `Game over: ${score}`); return; } reset(); }
        if (bricks.every((b) => !b.alive)) { running = false; draw(); ctx.best(score); ctx.msg(`Cleared! Score ${score}`); return; }
        draw(); raf = requestAnimationFrame(step);
      };
      const mv = (x) => { const r = c.getBoundingClientRect(); paddle = ((x - r.left) / r.width) * W; if (!running && lives) { running = true; ctx.msg(''); raf = requestAnimationFrame(step); } };
      c.addEventListener('mousemove', (e) => mv(e.clientX));
      c.addEventListener('touchmove', (e) => { e.preventDefault(); mv(e.touches[0].clientX); }, { passive: false });
      const kd = (e) => { if (e.key.startsWith('Arrow')) { e.preventDefault(); keys[e.key] = true; if (!running && lives) { running = true; ctx.msg(''); raf = requestAnimationFrame(step); } } };
      const ku = (e) => { keys[e.key] = false; };
      addEventListener('keydown', kd); addEventListener('keyup', ku);
      draw(); ctx.msg('Move the paddle to start');
      return { stop: () => { cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); } };
    },
  };

  // ---------------- Sky Hop ----------------
  const hop = {
    id: 'skyhop', name: 'Sky Hop', icon: '🪁', bg: 'linear-gradient(135deg,#bfe7ff,#3aa0ff)', tag: 'One tap',
    desc: 'Guide the kite through the gaps between the towers.', how: 'Tap, click or press Space to lift the kite.',
    start(ctx) {
      const W = 360, H = 480;
      const { c, g } = canvas(ctx, W, H);
      let y = H / 2, vy = 0, pipes = [], score = 0, raf, state = 'ready', frame = 0;
      const flap = () => { if (state === 'dead') return; if (state === 'ready') { state = 'play'; ctx.msg(''); loop(); } vy = -6.2; };
      const draw = () => {
        const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#bfe7ff'); sky.addColorStop(1, '#fff3d1'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
        g.fillStyle = '#0e7c86'; pipes.forEach((p) => { g.fillRect(p.x, 0, 52, p.gap - 70); g.fillRect(p.x, p.gap + 70, 52, H); });
        g.save(); g.translate(90, y); g.rotate(Math.max(-0.5, Math.min(0.8, vy / 10)));
        g.fillStyle = '#ff3d7f'; g.beginPath(); g.moveTo(0, -16); g.lineTo(14, 0); g.lineTo(0, 16); g.lineTo(-14, 0); g.closePath(); g.fill();
        g.strokeStyle = '#1b1f3b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 16); g.quadraticCurveTo(-10, 30, -22, 34); g.stroke(); g.restore();
        g.fillStyle = '#1b1f3b'; g.font = '800 34px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.fillText(score, W / 2, 56);
      };
      const loop = () => {
        frame++; vy += 0.35; y += vy;
        if (frame % 90 === 0) pipes.push({ x: W, gap: 110 + rand(H - 220), passed: false });
        pipes.forEach((p) => { p.x -= 2.4; if (!p.passed && p.x + 52 < 90) { p.passed = true; score++; ctx.score(score); } });
        pipes = pipes.filter((p) => p.x > -60);
        const hit = y > H - 10 || y < 0 || pipes.some((p) => 90 + 12 > p.x && 90 - 12 < p.x + 52 && (y - 12 < p.gap - 70 || y + 12 > p.gap + 70));
        draw();
        if (hit) { state = 'dead'; ctx.msg(ctx.best(score) ? `Down at ${score}. New best!` : `Down at ${score}. Press New game.`); return; }
        raf = requestAnimationFrame(loop);
      };
      c.addEventListener('pointerdown', (e) => { e.preventDefault(); flap(); });
      const kd = (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); flap(); } };
      addEventListener('keydown', kd);
      draw(); ctx.msg('Tap or press Space to start');
      return { stop: () => { cancelAnimationFrame(raf); removeEventListener('keydown', kd); } };
    },
  };

  // ---------------- Trend Higher or Lower (uses live Google Trends data) ----------------
  const hilo = {
    id: 'higher-lower', name: 'Trend: Higher or Lower', icon: '📊', bg: 'linear-gradient(135deg,#ffe08a,#ffb000)', tag: 'Live data',
    desc: 'Which got more Google searches today? Built from live trends.', how: 'Guess whether the right-hand search got more or fewer searches than the left. One wrong answer ends the run.',
    start(ctx) {
      let pool = [], left, right, streak = 0, stopped = false;
      ctx.root.innerHTML = '<p class="how">Loading today\'s trends…</p>';
      const pickOther = (not) => { let x; let guard = 0; do x = pool[rand(pool.length)]; while ((x.keyword === not.keyword || x.traffic === not.traffic) && guard++ < 50); return x; };
      const side = (t, reveal, btns) => {
        const c = window.TP.cat(t.category);
        return `<div class="side" style="--c:${c.color}"><div><small>${c.icon} ${window.TP.esc(c.short)}</small><h2>${window.TP.esc(t.keyword)}</h2></div>${reveal ? `<div><div class="num">${window.TP.esc(t.trafficLabel)}</div><small>searches</small></div>` : `<div class="btns">${btns}</div>`}</div>`;
      };
      const draw = (revealRight) => {
        ctx.root.innerHTML = `<div class="hl">${side(left, true)}${side(right, revealRight, '<button data-g="hi">Higher</button><button data-g="lo">Lower</button>')}</div>`;
        ctx.root.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => guess(b.dataset.g));
      };
      const guess = (gss) => {
        const ok = gss === 'hi' ? right.traffic >= left.traffic : right.traffic <= left.traffic;
        draw(true);
        if (ok) { streak++; ctx.score(streak); ctx.msg('Correct!'); setTimeout(() => { if (stopped) return; left = right; right = pickOther(left); ctx.msg(''); draw(false); }, 1100); }
        else ctx.msg(ctx.best(streak) ? `Wrong. Streak of ${streak}, a new best!` : `Wrong. Your streak was ${streak}.`);
      };
      ctx.api('/api/quiz').then((d) => {
        pool = d.items.filter((x) => x.traffic > 0);
        if (new Set(pool.map((p) => p.traffic)).size < 3) { ctx.root.innerHTML = '<p class="how">Not enough trend data yet. Come back after the next refresh.</p>'; return; }
        left = pool[rand(pool.length)]; right = pickOther(left); draw(false);
      }).catch(() => { ctx.root.innerHTML = '<p class="how">Could not load trends. Check the server is running.</p>'; });
      return { stop: () => { stopped = true; } };
    },
  };

  return { list: [hilo, g2048, word, snake, mines, memory, breakout, hop, ttt] };
})();
