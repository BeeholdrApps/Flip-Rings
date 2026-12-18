// The screens around the game: title, puzzles, how to play, settings and the result. Also the themes
// and what's saved between visits. The rules, the 3D toy and dragging are in rings.js, which calls
// startScreens once three.js has loaded.

function startScreens(Toy) {
  const $ = id => document.getElementById(id);

  // Each size has the same 12 steps of difficulty. The numbers are how many moves scramble each puzzle.
  // Changing one makes a different puzzle, so old best scores for it won't mean much
  const TIERS = [
    { name: 'Easy', color: '#5b9a64', scrambles: [2, 3, 4, 5] },
    { name: 'Medium', color: '#e2b94a', scrambles: [8, 10, 12, 14] },
    { name: 'Hard', color: '#c4524a', scrambles: [20, 25, 30, 40] },
  ];
  const LEVELS = TIERS.flatMap((tier, t) => tier.scrambles.map(scramble => ({ tier: t, scramble })));
  const RANDOM_SCRAMBLE = [4, 10, 30];
  const SIZES = { 14: '26', 18: '34', 20: '38' };     // slots per ring: marbles on the front
  const SETTINGS = [
    ['size', 'Marbles', SIZES],
    ['theme', 'Theme', { auto: 'Same as device', light: 'Light', dark: 'Dark' }],
    ['volume', 'Sound', { off: 'Off', soft: 'Soft', normal: 'Normal' }],
    ['underside', 'Shared underside (test feature)', { off: 'Off', on: 'On' }],
  ];
  const VOLUMES = { off: 0, soft: 0.5, normal: 1 };
  const LESSONS = [
    ['flip', 'Flip a C', 'Drag it up or down toward the middle line, or click FLIP beside it. Its back comes to the front. The middle never flips.'],
    ['rot', 'Turn a ring', 'Drag along a track. The marbles where the rings cross move with the ring you turn.'],
    ['under', 'Slide the underside', 'Drag either small track. The two are halves of one ring, so both go round the same way and marbles pass from side to side.'],
    ['undo', 'Undo a move', 'Press the undo arrow at the top, or Z.'],
    ['solve', 'Solve it', 'This one is two moves from solved: a flip on the left, then a turn on the right.'],
  ];

  // ---- Saved between visits ----
  // best: your fewest moves by puzzle. going: every puzzle you're partway through. current: the last one
  // you played at each size. Add ?test to the address to try things without touching your real results
  const KEY = new URLSearchParams(location.search).has('test') ? 'flip-rings-test' : 'flip-rings';
  let saved = { size: '20', theme: 'auto', volume: 'normal', underside: 'off', lastVolume: 'normal', best: {}, going: {}, current: {} };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* start fresh */ }
  if (!SIZES[saved.size]) saved.size = '20';
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* play without saving */ }
  }

  let scene = 'title';      // 'title', 'puzzles', 'howto' or 'game'
  let game = null;          // the puzzle on the board: { id, index, tier, scramble, start }. index is null for a random one
  let learned = new Set(), resultTimer = 0;

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  // With the shared underside it's another set of puzzles, with its own results. Their key is u: games
  // saved as s came from a first version with other rules, and can't be carried over
  const shared = () => saved.underside === 'on';
  const setNow = () => saved.size + (shared() ? 'u' : '');
  const idOf = index => `${setNow()}:${index === null ? 'random' : index}`;
  const lessons = () => LESSONS.filter(([id]) => id !== 'under' || shared());
  const nextUnsolved = () => LEVELS.findIndex((_, i) => !saved.best[idOf(i)]);
  const solvedCount = () => LEVELS.filter((_, i) => saved.best[idOf(i)]).length;
  const nameOf = index => (index === null ? 'Random puzzle' : `Puzzle ${index + 1}`);

  // ---- Themes and sound ----
  const prefersDark = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => saved.theme === 'dark' || (saved.theme !== 'light' && prefersDark.matches);
  function applyLook() {
    const dark = isDark(), on = saved.volume !== 'off';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme').setAttribute('aria-checked', dark);
    $('theme').title = dark ? 'Dark mode is on' : 'Dark mode is off';
    document.body.classList.toggle('muted', !on);
    $('sound').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
    $('sound').title = on ? 'Sound is on' : 'Sound is off';
    Toy.setDark(dark);
    Toy.setVolume(VOLUMES[saved.volume] ?? 1);
  }

  // ---- Going from screen to screen ----
  function show(next) {
    clearTimeout(resultTimer);
    $('done').hidden = true;
    document.body.classList.remove('finished');
    scene = next;
    document.body.dataset.now = next;
    for (const el of document.querySelectorAll('[data-scene]')) el.hidden = !el.dataset.scene.split(' ').includes(next);
    Toy.setMode(next === 'title' ? 'demo' : next === 'puzzles' ? 'off' : 'play');
  }

  function toTitle() {
    show('title');
    Toy.setSize(+saved.size);
    Toy.startDemo();
    const id = saved.current[setNow()], going = saved.going[id], next = nextUnsolved();
    $('playLabel').textContent = going?.history.length ? `Continue ${nameOf(going.index).toLowerCase().replace(' ', '\u00a0')}`
      : solvedCount() && next >= 0 ? `Play puzzle\u00a0${next + 1}` : 'Play';
  }

  function play() {
    const going = saved.going[saved.current[setNow()]];
    if (going?.history.length) return resume(going);
    const next = nextUnsolved();
    if (next < 0) toPuzzles(); else open(next);
  }

  // Opens a numbered puzzle, where you left it if you're partway through
  function open(index) {
    const going = saved.going[idOf(index)];
    if (going) return resume(going);
    const { tier, scramble } = LEVELS[index];
    Toy.setSize(+saved.size);
    begin({ id: idOf(index), index, tier, scramble, start: Toy.makePuzzle(scramble, +saved.size * 1000 + index + 1 + (shared() ? 500000 : 0), shared()) });
  }
  function openRandom(tier) {
    Toy.setSize(+saved.size);
    const scramble = RANDOM_SCRAMBLE[tier];
    begin({ id: idOf(null), index: null, tier, scramble, start: Toy.makePuzzle(scramble, undefined, shared()) });
  }
  function begin(puzzle) {
    saved.going[puzzle.id] = { ...puzzle, state: puzzle.start, history: [] };
    resume(saved.going[puzzle.id]);
  }
  function resume(going) {
    const { id, index, tier, scramble, start } = going;
    game = { id, index, tier, scramble, start };
    saved.current[setNow()] = id;
    save();
    show('game');
    Toy.setSize(+saved.size);
    Toy.load(going.state, going.history);
    $('heading').textContent = nameOf(index);
    $('subheading').textContent = `${TIERS[tier].name} · ${SIZES[saved.size]} marbles${shared() ? ' · Shared' : ''}`;
    showCounts();
  }

  function showCounts() {
    const n = Toy.moves, best = scene === 'game' && game.index !== null && saved.best[game.id];
    $('moves').textContent = plural(n, 'move');
    $('bestSoFar').textContent = best ? `Best: ${best}` : '';
    $('undo').disabled = !n || Toy.won;
  }

  // ---- The puzzle picker ----
  function toPuzzles() {
    show('puzzles');
    $('sizes').replaceChildren(optionRow(SETTINGS[0], 'picker'));
    fillTray();
  }
  function fillTray() {
    const n = solvedCount();
    $('progress').textContent = n === LEVELS.length ? `All ${n} solved` : `${n} of ${LEVELS.length} solved`;
    $('tray').replaceChildren(...TIERS.map((tier, t) => {
      const row = document.createElement('section'), name = document.createElement('h2');
      row.className = 'tier';
      row.style.setProperty('--marble', tier.color);
      name.textContent = tier.name;
      row.append(name);
      LEVELS.forEach((level, i) => {
        if (level.tier !== t) return;
        const best = saved.best[idOf(i)], busy = saved.going[idOf(i)]?.history.length;
        const about = busy ? 'Started' : best ? `Best: ${best}` : 'Not solved';
        row.append(slot(i + 1, best || busy ? about : '', `level${best ? ' solved' : ''}${busy ? ' started' : ''}`, `Puzzle ${i + 1}, ${tier.name}. ${about}`, () => open(i)));
      });
      row.append(slot('?', 'Random', 'level random', `Random ${tier.name.toLowerCase()} puzzle`, () => openRandom(t)));
      return row;
    }));
  }
  function slot(mark, about, className, label, onclick) {
    const b = document.createElement('button'), hole = document.createElement('strong'), text = document.createElement('span');
    Object.assign(b, { className, onclick });
    b.setAttribute('aria-label', label);
    hole.textContent = mark; text.textContent = about;
    b.append(hole, text);
    return b;
  }

  // Your results as text, for play testers to paste into the feedback form
  async function copyResults() {
    const sets = ['', 'u'].flatMap(twist => Object.entries(SIZES).map(([size, marbles]) => [size + twist, marbles + (twist ? ' shared' : '')]));
    const lines = sets.map(([set, marbles]) => {
      const each = LEVELS.map((_, i) => `#${i + 1}: ${saved.best[`${set}:${i}`] || '-'}`);
      return `${marbles} marbles, ${each.filter(t => !t.endsWith('-')).length} of ${LEVELS.length} solved. Best moves: ${each.join(', ')}`;
    });
    const text = [...lines, '(- = not solved)'].join('\n'), b = $('copyResults');
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // The old way, for browsers that don't allow it for a page opened from a folder
      const box = Object.assign(document.createElement('textarea'), { value: text });
      document.body.append(box);
      box.select();
      copied = document.execCommand('copy');
      box.remove();
      b.focus();
    }
    b.textContent = copied ? 'Copied!' : 'Couldn’t copy';
    setTimeout(() => { b.textContent = 'Copy my results'; }, 2000);
  }

  // ---- How to play: a puzzle to practice on. Your own puzzle is kept as you left it ----
  function toHowTo() {
    show('howto');
    Toy.setSize(+saved.size);
    Toy.load(Toy.practice(shared()), []);
    learned = new Set();
    $('heading').textContent = 'How to play';
    $('subheading').textContent = 'Practice puzzle';
    showCounts();
    showLessons();
  }
  function showLessons() {
    const now = lessons().find(([id]) => !learned.has(id));
    $('lessons').replaceChildren(...lessons().map(lesson => {
      const [id, title, about] = lesson, li = document.createElement('li');
      const name = document.createElement('strong'), text = document.createElement('span');
      name.textContent = title; text.textContent = about;
      li.append(name, text);
      if (learned.has(id)) { li.className = 'learned'; name.append(Object.assign(document.createElement('i'), { textContent: ' (done)' })); }
      else if (lesson === now) li.className = 'now';
      return li;
    }));
  }

  // ---- What happens on each move ----
  function onMove(move, undoing, won) {
    if (scene === 'howto') {
      learned.add(undoing ? 'undo' : move.type);
      if (won) learned.add('solve');
      showLessons();
    } else if (scene === 'game' && won) {
      delete saved.going[game.id];
    } else if (scene === 'game') {
      Object.assign(saved.going[game.id], Toy.progress());
    } else return;
    if (won) showResult();
    showCounts();
    save();
  }

  function showResult() {
    const practice = scene === 'howto', n = Toy.moves, numbered = !practice && game.index !== null;
    const before = numbered ? saved.best[game.id] : 0, scramble = practice ? 2 : game.scramble;
    if (numbered) saved.best[game.id] = before ? Math.min(before, n) : n;
    $('yours').textContent = n;
    $('scrambled').textContent = scramble;
    $('bestBox').hidden = !numbered;
    $('best').textContent = numbered ? saved.best[game.id] : '';
    $('remark').textContent = [
      before && n < before ? 'That’s your new best.' : '',
      n < scramble ? 'Fewer moves than the scramble!' : n === scramble ? 'As few moves as the scramble.' : '',
    ].filter(Boolean).join(' ');
    $('next').textContent = practice ? 'Start playing' : !numbered ? 'Another random' : game.index + 1 === LEVELS.length ? 'All puzzles' : 'Next puzzle';
    $('donePuzzles').hidden = practice || $('next').textContent === 'All puzzles';
    // Once the last marbles have landed
    resultTimer = setTimeout(() => {
      $('done').hidden = false;
      document.body.classList.add('finished');
      Toy.fanfare();
    }, 750);
  }

  function restart() {
    if (scene === 'howto') toHowTo(); else begin(game);
  }
  function next() {
    if (scene === 'howto') play();
    else if (game.index === null) openRandom(game.tier);
    else if (game.index + 1 < LEVELS.length) open(game.index + 1);
    else toPuzzles();
  }

  // ---- Settings ----
  function optionRow([key, name, choices], where) {
    const set = document.createElement('fieldset'), legend = document.createElement('legend'), row = document.createElement('div');
    legend.textContent = name;
    // A track with a stop for each choice, and one marble that rolls to yours
    const values = Object.keys(choices), roll = value => row.style.setProperty('--at', values.indexOf(value));
    row.style.setProperty('--n', values.length);
    roll(saved[key]);
    for (const [value, text] of Object.entries(choices)) {
      const label = document.createElement('label'), input = document.createElement('input');
      Object.assign(input, { type: 'radio', name: `${where}-${key}`, id: `${where}-${key}-${value}`, value, checked: saved[key] === value });
      input.onchange = () => { roll(value); choose(key, value); };
      label.append(input, Object.assign(document.createElement('span'), { textContent: text }));
      row.append(label);
    }
    row.append(document.createElement('b'));
    set.append(legend, row);
    return set;
  }
  function showSettings() {
    $('options').replaceChildren(...SETTINGS.map(s => optionRow(s, 'settings')));
    $('erase').textContent = 'Erase all my results';
    $('erase').classList.remove('sure');
    $('erase').disabled = !Object.keys(saved.best).length;
  }
  function choose(key, value) {
    saved[key] = value;
    if (key === 'volume' && value !== 'off') saved.lastVolume = value;
    save();
    applyLook();
    if (key === 'volume') Toy.tick();
    if (key !== 'size' && key !== 'underside') return;
    // The other size has its own puzzles and its own puzzle in progress
    if (scene === 'title') toTitle();
    if (scene === 'howto') toHowTo();
    if (scene === 'game') play();
    if (scene === 'puzzles') {
      if ($('settings').open) toPuzzles(); else fillTray();   // not rebuilding the picker lets its marble roll
    }
  }
  function openSettings() {
    Toy.cancelDrag();
    showSettings();
    $('settings').showModal();
  }
  function erase() {
    const b = $('erase');
    if (!b.classList.contains('sure')) {
      b.classList.add('sure');
      b.textContent = 'Really erase them? Press again';
      return;
    }
    saved.best = {};
    save();
    showSettings();
    if (scene === 'title') toTitle();
    if (scene === 'puzzles') toPuzzles();
    if (scene === 'game') showCounts();
  }

  // ---- Getting going ----
  $('play').onclick = play;
  $('toPuzzles').onclick = $('donePuzzles').onclick = toPuzzles;
  $('toHowTo').onclick = toHowTo;
  $('toSettings').onclick = $('settingsButton').onclick = openSettings;
  $('menuButton').onclick = $('puzzlesBack').onclick = $('howToBack').onclick = toTitle;
  $('howToPlay').onclick = play;
  $('copyResults').onclick = copyResults;
  $('undo').onclick = () => Toy.undo();
  $('restart').onclick = $('again').onclick = restart;
  $('next').onclick = next;
  $('sound').onclick = () => choose('volume', saved.volume === 'off' ? saved.lastVolume : 'off');
  $('theme').onclick = () => choose('theme', isDark() ? 'light' : 'dark');
  $('closeSettings').onclick = () => $('settings').close();
  $('settings').onclick = e => { if (e.target === $('settings')) $('settings').close(); };
  $('erase').onclick = erase;
  prefersDark.addEventListener('change', applyLook);
  addEventListener('keydown', e => {
    if ($('settings').open || e.repeat) return;
    if (e.key === 'Escape' && scene !== 'title') toTitle();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'r' || e.key === 'R') && (scene === 'game' || scene === 'howto')) restart();
  });

  Toy.onMove = onMove;
  applyLook();
  for (const b of document.querySelectorAll('.menu button')) b.disabled = false;
  toTitle();
}
