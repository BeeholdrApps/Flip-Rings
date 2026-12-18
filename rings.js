// Two-sided Hungarian rings. Two rings cross at two points and share the marbles there. The middle,
// the lens between the crossings, is the fixed core of the toy. The rest of each ring, the C outside
// the other ring, is a separate part with a track on its back too. It flips over on an axle that runs
// along the line through both centers, from the handle to the edge of the core: its front marbles go
// to the back and its back marbles come to the front, mirrored top to bottom (angle a ends up at -a).
// The C is symmetric about that line, so it lands back in the same place and the tracks still join.
// Turning a ring moves the marbles along its whole front track, core and C, as in the normal toy.
// The screens around it (title, puzzles, how to play, settings) are in screens.js.
// three.js is in vendor/, as a plain script, so the game runs offline and by double-clicking index.html
(async () => {
  const THREE = window.THREE, { RoomEnvironment } = THREE;
  // N slots per ring, packed so neighbouring marbles touch, like the real toy. The rings cross X slots
  // either side of the line through both centers, which puts their centers D ring radii apart.
  // All sizes below are in ring radii: MR is a marble's radius, BAND half the track's width
  // Sizes that fit: N slots per ring, crossing X slots from the line through the centers. Fewer slots
  // means bigger marbles and wider tracks, still touching. N must be even for the crossings to be
  // mirror images. (16 doesn't fit: either the middle hole closes up, or marbles next to the
  // crossings overlap. 14 fits with a narrow middle hole. 12, with X 2, fits too but felt too small.)
  const SIZES = { 14: 2, 18: 3, 20: 3 };
  // The look of a classic wooden toy: the moving Cs in soft cherry, the fixed core in pale beech like
  // a toy's wheels, on a clean white backdrop. The marbles are painted beads in five colors far apart
  // in hue and lightness. The keys r b w y g are just the marbles' roles: each ring's own color, the
  // crossings, and the two backs
  const PAL = { wood: true, bg: '#f1efec', core: '#d4b991', c: '#7c5639', strip: '#e0d9cf',
                // The flip handles: the red and blue of the title, and a deeper shade while pointed at
                arrow: { L: '#c4524a', R: '#4d7dbf' }, hot: { L: '#8c2822', R: '#23508f' },
                marbles: { r: '#c4524a', b: '#4d7dbf', w: '#f6f3ee', y: '#e2b94a', g: '#5b9a64' } };
  const WOOD_GRAIN = 0.32;     // how strong the wood grain is
  const COLORS = { ...PAL.marbles };
  const RINGS = ['L', 'R'];
  let N, X, STEP, D, MR, BAND, CELLS, SHARED, OUTER, LOOP;
  const mod = i => ((i % N) + N) % N;
  const mirror = i => mod(-i);

  function configure(n) {
    N = n; X = SIZES[n]; STEP = Math.PI * 2 / N;
    D = 2 * Math.cos(X * STEP); MR = Math.sin(STEP / 2); BAND = MR * 1.35;
    // Front cells: the left ring's slots are cells 0 to N-1 (slot i at angle i*STEP, clockwise from the
    // right). The right ring's slots at N/2 - X and N/2 + X are the left's X and -X, where they cross
    CELLS = { L: [], R: [] };
    for (let i = 0, next = N; i < N; i++) {
      CELLS.L.push(i);
      CELLS.R.push(i === N / 2 - X ? X : i === N / 2 + X ? mod(-X) : next++);
    }
    SHARED = new Set([X, mod(-X)]);
    // The slots on each ring's flipping C: the ones whose centers are outside the other ring's outer edge
    OUTER = { L: [], R: [] };
    for (let i = 0; i < N; i++) {
      const x = Math.cos(i * STEP), y = Math.sin(i * STEP);
      if (Math.hypot(x - D, y) > 1 + BAND) OUTER.L.push(i);
      if (Math.hypot(x + D, y) > 1 + BAND) OUTER.R.push(i);
    }
    // In order round the C. The right one's runs through slot 0, at its middle, so it starts with the last slots
    const signed = i => (i > N / 2 ? i - N : i);
    OUTER.R.sort((a, b) => signed(a) - signed(b));
    // Both backs as one ring, clockwise as the previews show it: down the right side, then up the left
    LOOP = ['R', 'L'].flatMap(k => OUTER[k].map(i => [k, mirror(i)]));
  }
  // Shared underside, a twist to play test: the two backs are halves of one ring. Sliding it passes marbles
  // from each side to the other. A flip still only swaps the half under that C
  const readLoop = s => LOOP.map(([k, i]) => s.back[k][i]);

  const solved = (shared = false) => {
    const front = [];
    for (const c of CELLS.L) front[c] = 'r';
    for (const c of CELLS.R) front[c] = 'b';
    for (const c of SHARED) front[c] = 'w';
    const back = { L: Array(N).fill(null), R: Array(N).fill(null) };
    for (const i of OUTER.L) back.L[i] = 'y';
    for (const i of OUTER.R) back.R[i] = 'g';
    return { front, back, up: { L: 0, R: 0 }, shared };
  };
  // up: which way up each C is (0 or 1), only for showing it: the grain shows which face is on top
  const clone = s => ({ front: s.front.slice(), back: { L: s.back.L.slice(), R: s.back.R.slice() }, up: { ...s.up }, shared: !!s.shared });

  function apply(s, m) {
    if (m.type === 'under') {
      // d: how many places clockwise the ring slides
      const was = readLoop(s), len = was.length;
      LOOP.forEach(([k, i], t) => { s.back[k][i] = was[(((t - m.d) % len) + len) % len]; });
      return;
    }
    const cells = CELLS[m.ring], f = cells.map(c => s.front[c]);
    if (m.type === 'rot') {
      f.forEach((v, i) => { s.front[cells[((i + m.d) % N + N) % N]] = v; });
    } else {
      const b = s.back[m.ring].slice();
      for (const i of OUTER[m.ring]) { s.front[cells[i]] = b[mirror(i)]; s.back[m.ring][mirror(i)] = f[i]; }
      if (s.up) s.up[m.ring] ^= 1;
    }
  }
  const inverse = m => m.type === 'flip' ? m : { ...m, d: -m.d };   // a flip undoes itself

  function isSolved(s) {
    const mono = a => a.every(x => x === a[0]);
    const own = k => CELLS[k].filter(c => !SHARED.has(c)).map(c => s.front[c]);
    const back = k => OUTER[k].map(i => s.back[k][i]);
    return mono(own('L')) && mono(own('R')) && mono(back('L')) && mono(back('R')) && [...SHARED].every(c => s.front[c] === 'w');
  }

  // random: where the dice come from, so a numbered puzzle is the same every time
  function scramble(n, random = Math.random, shared = false) {
    const s = solved(shared);
    const made = [];
    // Two turns of a ring merge and two flips of a C cancel, even with moves in between that could
    // just as well come first: a flip and a move on the other ring don't affect each other
    const same = (a, b) => a.type === b.type && (a.type === 'under' || a.ring === b.ring);
    // Sliding the underside only gets in the way of flips
    const commute = (a, b) => {
      if (a.type === 'under' || b.type === 'under') return a.type === 'rot' || b.type === 'rot';
      return a.ring !== b.ring && (a.type === 'flip' || b.type === 'flip');
    };
    const wasted = m => {
      // A slide of half way round from solved just swaps the two sides, which is still solved
      if (m.type === 'under' && !made.length && m.d === OUTER.L.length) return true;
      for (let j = made.length - 1; j >= 0; j--) {
        if (same(made[j], m)) return true;
        if (!commute(made[j], m)) return false;
      }
      return false;
    };
    for (let k = 0; k < n; k++) {
      let m;
      do {
        const ring = random() < 0.5 ? 'L' : 'R';
        m = shared && random() < 0.25 ? { type: 'under', ring: 'L', d: 1 + Math.floor(random() * (LOOP.length - 1)) }
          : random() < 0.4 ? { type: 'flip', ring } : { type: 'rot', ring, d: 1 + Math.floor(random() * (N - 1)) };
      } while (wasted(m));
      apply(s, m);
      made.push(m);
    }
    return isSolved(s) ? scramble(n, random, shared) : s;
  }
  // The same numbers every time for the same seed (mulberry32)
  function seeded(seed) {
    let a = seed;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- State ----
  let state, history, moves, won;
  let drag = null, anim = null;
  const tilt = { L: 0, R: 0 };     // how far each C is tipped toward flipping while its control is pointed at
  let volume = 1;
  let mode = 'demo';      // 'play', 'demo' (the title screen's toy) or 'off' (not showing)
  let onMove = () => {};  // screens.js hears of every move here
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flipTime = 650;     // ms a flip takes
  const $ = id => document.getElementById(id);

  function setSize(n) {
    if (n === N) return;
    settle();
    configure(n);
    state = solved();
    buildToy();
  }
  // Puts down whatever is moving. A flip that wasn't finished, or is falling back, didn't happen
  function settle() {
    if (drag?.flip && anim) state = anim.prev;
    else if (anim?.onEnd) anim.onEnd();
    drag = anim = null;
    hover = null;
    cv.style.cursor = 'default';
  }
  function load(s, past = []) {
    settle();
    state = clone(s);
    history = past.map(m => ({ ...m }));
    moves = history.length; won = false;
  }

  // The title screen's toy shows off both moves, and ends each round solved again
  const DEMO = [{ type: 'rot', ring: 'R', d: 3 }, { type: 'flip', ring: 'L' }, { type: 'flip', ring: 'L' }, { type: 'rot', ring: 'R', d: -3 },
                { type: 'rot', ring: 'L', d: -3 }, { type: 'flip', ring: 'R' }, { type: 'flip', ring: 'R' }, { type: 'rot', ring: 'L', d: 3 }];
  let demoStep = 0, demoAt = Infinity;
  function startDemo() {
    load(solved());
    demoStep = 0; demoAt = calm ? Infinity : performance.now() + 1800;
  }
  function playDemo(now) {
    if (anim || now < demoAt) return;
    const m = DEMO[demoStep++ % DEMO.length], prev = clone(state);
    apply(state, m);
    anim = m.type === 'flip' ? { ...flipAnim(m.ring, prev, 0, 1), dur: 1300 }
      : { type: 'snap', ring: m.ring, from: -m.d * STEP, t0: now, dur: 1100 };
    demoAt = now + 2600;
  }

  // Counts a move that has happened, and checks for the win
  function record(m, undoing = false) {
    if (undoing) moves--; else { history.push(m); moves++; }
    if (!undoing && !won && isSolved(state)) won = true;
    onMove(m, undoing, won);
  }
  // A flip being shown, from p0 to p1 (0 = as it was, 1 = turned over). The state is already flipped;
  // prev is how it was before. dir: 1 if the half nearest you comes up and over, -1 for the far half.
  // onEnd runs when it gets to p1
  const flipAnim = (ring, prev, p0, p1, dir = 1, onEnd) =>
    ({ type: 'flip', ring, prev, p0, p1, dir, t0: performance.now(), dur: flipTime * Math.abs(p1 - p0), onEnd });
  function doMove(m, undoing = false) {
    const prev = clone(state);
    apply(state, m);
    record(m, undoing);
    if (m.type === 'flip') { anim = flipAnim(m.ring, prev, 0, 1); whoosh(); }
    else if (undoing && m.type === 'under') anim = { type: 'slide', from: -m.d, t0: performance.now(), dur: 180 };
    else if (undoing) anim = { type: 'snap', ring: m.ring, from: -m.d * STEP, t0: performance.now(), dur: 180 };
  }
  function undo() {
    if (mode !== 'play' || !history.length || won || (anim && anim.type === 'flip') || drag) return;
    doMove(inverse(history.pop()), true);
  }

  // ---- The 3D toy ----
  // The toy lies flat in the x-z plane, y up, held a little above the table. Board coordinates (x, y)
  // used by the rules and input are world (x, z), so +y on the board is toward you, like the screen.
  // Units are ring radii.
  const cv = $('board');
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(devicePixelRatio || 1);
  // Neutral tone mapping keeps the colors true to their values and only softens the brightest
  // highlights, so lit plastic doesn't glare
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.8;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const TILT = 0.4;       // how far the camera leans back from straight down, in radians

  // Little fill light, so the shapes keep their contrast: lit tops, shaded walls
  scene.add(new THREE.HemisphereLight('#f4f7ff', '#5a5470', 0.25));
  const sun = new THREE.DirectionalLight('#fffaf2', 1.8);
  // One faint, soft shadow: the ring pieces onto the table under them. Nothing else casts or
  // receives one, so the marbles and the back preview stay clean
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  sun.position.set(-1.5, 6, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 20 });
  sun.shadow.radius = 18; sun.shadow.blurSamples = 16;
  scene.add(sun);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.2 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.9; table.receiveShadow = true;
  scene.add(table);

  // Pastel molded plastic: a lavender core and peach Cs, so you can see at once which parts turn over
  // The cross-section of a ring: a thick rounded band with a round channel inside it for the marbles,
  // like the real toy. The channel is open along a slot narrower than a marble, so its lips curve over
  // the marbles and hold them in, with just their tops showing. There's another on the back (the C's
  // back track; the core's back is never seen). base: the radius the channel runs along
  let H, GROOVE, MARBLE_Y;
  function sectionSizes() {
    const g = MR * 1.03, w = MR * 0.84;              // the channel's radius, and half the slot's width
    const lip = Math.sqrt(g * g - w * w);            // from the channel's center up to the face
    H = lip + g + MR * 0.08;                         // half the toy's thickness: just room for both channels
    const yc = H - lip;
    GROOVE = { g, yc, w };
    MARBLE_Y = yc - (g - MR);                        // a marble's center, resting in the channel
  }
  function profile(base) {
    const B = BAND, rc = MR * 0.2, { g, yc, w } = GROOVE, pts = [];
    const arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    // The channel's wall, from the outer lip round under the marble to the inner lip
    const t1 = Math.atan2(H - yc, w), groove = [];
    for (let i = 0; i <= 32; i++) { const a = t1 + (-Math.PI - 2 * t1) * i / 32; groove.push([g * Math.cos(a), yc + g * Math.sin(a)]); }
    arc(B - rc, H - rc, rc, 0, Math.PI / 2, 6);                  // outer top corner
    pts.push(...groove);                                          // the front groove, outside in
    arc(-(B - rc), H - rc, rc, Math.PI / 2, Math.PI, 6);         // inner top corner
    arc(-(B - rc), -(H - rc), rc, Math.PI, Math.PI * 1.5, 6);     // inner bottom corner
    pts.push(...groove.slice().reverse().map(([u, y]) => [u, -y])); // the back groove, inside out
    arc(B - rc, -(H - rc), rc, Math.PI * 1.5, Math.PI * 2, 6);    // outer bottom corner
    pts.push(pts[0]);
    return pts.map(([u, y]) => new THREE.Vector2(base + u, y));
  }

  // Each ring is turned whole on a lathe, then trimmed in its shader: the core keeps the part inside the
  // other ring's outer edge, with the other ring's channel and slot carved through it where they cross;
  // a C keeps the part outside it. Cut faces show the solid plastic inside. A thin seam marks each joint
  const CUT_GLSL = `
    varying vec3 vLocal;
    uniform vec2 uOther; uniform float uMode, uEdge, uSeam; uniform vec3 uGroove; uniform vec3 uCap;
    uniform float uGrain, uSeed;
    // Wood grain, worked out from where the point is in the piece, as in Burr Puzzle: smooth 3D noise,
    // fine across the grain and long along it, so it makes streaks. The grain runs round the ring
    float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise3(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      vec2 o = vec2(0.0, 1.0);
      return mix(
        mix(mix(hash3(i), hash3(i + o.yxx), f.x), mix(hash3(i + o.xyx), hash3(i + o.yyx), f.x), f.y),
        mix(mix(hash3(i + o.xxy), hash3(i + o.yxy), f.x), mix(hash3(i + o.xyy), hash3(i + o.yyy), f.x), f.y), f.z);
    }
    float streaks(vec3 g) { return noise3(g) * 0.6 + noise3(g * 2.1) * 0.4; }
    // Each piece is cut from a board, like the wooden toys it's modeled on: the grain runs straight
    // across it, left to right. The growth rings show as long, gently wavering dark lines, with soft
    // streaks between them
    vec3 woodTint(vec3 base) {
      vec3 p = vLocal + vec3(uSeed * 3.7, 0.0, uSeed * 1.3);
      // A strong, slow warp, so the lines bunch up and spread out instead of being evenly spaced
      float warp = noise3(p * vec3(0.8, 3.0, 3.0)) * 3.2 + noise3(p * vec3(2.5, 8.0, 8.0)) * 0.5;
      float bands = p.z * 5.0 + p.y * 2.0 + warp;                  // which growth ring this is
      // Each growth ring has its own strength: most lines are faint, a few are dark
      float id = floor(bands), fr = fract(bands);
      float weight = pow(hash3(vec3(id, uSeed, 7.0)), 2.5);
      float line = exp(-pow((fr - 0.5) / 0.09, 2.0)) * weight;    // a thin line in the middle of the ring
      line *= clamp(1.0 - fwidth(bands) * 3.0, 0.0, 1.0);          // faded out where it'd be finer than a pixel
      float blotch = (noise3(p * vec3(0.7, 4.0, 4.0)) - 0.5) * 0.6; // soft lighter and darker patches
      float streak = streaks(p * vec3(1.5, 26.0, 26.0));           // fine streaks along the grain
      float f = 1.0 + uGrain * ((streak - 0.5) * 1.1 + blotch) - line * uGrain * 1.3;
      // The late wood is darker and a little redder, like real grain
      return base * f * mix(vec3(1.0), vec3(0.92, 0.82, 0.76), line);
    }
    // How much light gets to this point: less the deeper it is inside a channel, on either face, or in
    // the opening the other ring's channel cuts through the core
    float channelLight() {
      float y = abs(vLocal.y), u = length(vLocal.xz) - 1.0, v = y - uGroove.y, r = uGroove.x * 1.02;
      bool inside = u * u + v * v < r * r;
      if (uMode < 0.5 && vLocal.y > 0.0) {
        float o = length(vLocal.xz - uOther) - 1.0;
        inside = inside || o * o + v * v < r * r;
      }
      float top = uGroove.y + sqrt(uGroove.x * uGroove.x - uGroove.z * uGroove.z);
      return inside ? mix(0.38, 1.0, smoothstep(uGroove.y - uGroove.x * 0.6, top, y)) : 1.0;
    }
    float cutTest() {
      float d = length(vLocal.xz - uOther);
      if (uMode > 0.5) { if (d < uEdge - uSeam) discard; }
      else {
        if (d > uEdge) discard;
        // Inside the other ring's front channel (a round tube) or the slot above it: carved away
        float u = d - 1.0, y = vLocal.y - uGroove.y, e = 0.0005;
        bool inTube = u * u + y * y < (uGroove.x - e) * (uGroove.x - e);
        bool inSlot = abs(u) < uGroove.z - e && y > 0.0;
        if (vLocal.y > 0.0 && (inTube || inSlot)) discard;
      }
      return step(uEdge - uSeam, d) * step(d, uEdge);
    }
  `;
  function cutShader(mat, u) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      sh.fragmentShader = CUT_GLSL + sh.fragmentShader
        .replace('void main() {', 'void main() {\n  float seam = cutTest();')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  if (uGrain > 0.0) diffuseColor.rgb = woodTint(diffuseColor.rgb);\n  diffuseColor.rgb *= mix(1.0, 0.55, seam);')
        .replace('#include <opaque_fragment>', 'outgoingLight *= channelLight();\n  #include <opaque_fragment>')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(uCap * mix(1.0, channelLight(), 0.6), 1.0);');
    };
    mat.customProgramCacheKey = () => 'ringcut';
    return mat;
  }
  // wood: true for a wooden piece, plain color plus grain, matte like Burr Puzzle's sticks
  function ringMesh(k, mode, color, wood = false) {
    const other = new THREE.Vector2(k === 'L' ? D : -D, 0);
    const u = {
      uOther: { value: other }, uMode: { value: mode }, uEdge: { value: 1 + BAND }, uSeam: { value: MR * 0.1 },
      uGroove: { value: new THREE.Vector3(GROOVE.g, GROOVE.yc, GROOVE.w) },
      // Written straight to the screen, so given in screen (sRGB) values
      uCap: { value: new THREE.Color(color).convertLinearToSRGB().multiplyScalar(wood ? 0.9 : 0.8) },
      uGrain: { value: wood ? WOOD_GRAIN : 0 }, uSeed: { value: (k === 'L' ? 1 : 2) + mode * 3 },
    };
    const mat = cutShader(new THREE.MeshPhysicalMaterial(wood
      // Oiled and waxed: a soft, broad sheen, not a hard gloss
      ? { color, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45, side: THREE.DoubleSide }
      : { color, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide }), u);
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile(1), 240), mat);
    mesh.position.x = k === 'L' ? -D / 2 : D / 2;
    mesh.castShadow = true;     // its shadow is trimmed the same way it is
    mesh.customDepthMaterial = cutShader(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), u);
    return mesh;
  }

  // The marbles reflect a plain studio, light above fading to dark below, with no lamps in it to show
  // up as specks. It has to be each material's own envMap: three.js ignores a material's envMapIntensity
  // when the map comes from scene.environment
  function softStudio() {
    const geo = new THREE.SphereGeometry(10, 32, 16), pos = geo.attributes.position, shade = [];
    for (let i = 0; i < pos.count; i++) {
      const v = 0.12 + 0.88 * THREE.MathUtils.smoothstep(pos.getY(i) / 10, -0.5, 1);
      shade.push(v, v, v);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), studio = new THREE.Scene();
    studio.add(new THREE.Mesh(geo, mat));
    const pmrem = new THREE.PMREMGenerator(renderer), map = pmrem.fromScene(studio).texture;
    geo.dispose(); mat.dispose(); pmrem.dispose();
    return map;
  }
  // A marble gets darker the farther it sits down in its channel, where the wood shuts out the light.
  // Worked out on the marble rather than cast as a shadow, so nothing falls on the back preview.
  // Its own +y always points out of its channel: put() turns it over with its C
  function sunkShader(mat) {
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'varying float vOut;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = normal.y;');
      sh.fragmentShader = 'varying float vOut;\n' + sh.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(0.3, 1.0, smoothstep(-0.35, 0.7, vOut));\n  #include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'sunk';
    return mat;
  }
  // Marbles: one broad, soft highlight from the sun, one material per color, and faded ones for the back preview
  const marbleMat = {}, ghostMat = {};
  const MARBLE = { roughness: 0.28, envMap: softStudio(), envMapIntensity: 1.15 };
  for (const [k, col] of Object.entries(COLORS)) {
    marbleMat[k] = sunkShader(new THREE.MeshPhysicalMaterial({ ...MARBLE, color: col }));
    // The preview's marbles: lit the same, but not sunk in a channel, so not shaded
    ghostMat[k] = new THREE.MeshPhysicalMaterial({ ...MARBLE, color: col, transparent: true, opacity: 0.8, depthWrite: false });
  }
  let toy = null, G, marbleGeo, pool = [], arrowMat = {};
  // The flip handle for ring k: two arrows curving round the outside of its faded track, from near
  // the middle of the side out toward the top and bottom ends. Click anywhere along there to flip
  const ARROW_FROM = 0.34, ARROW_TO = 0.8;     // radians either side of the middle of the C
  const sideAngle = k => (k === 'L' ? Math.PI : 0);
  // The faded back marbles: packed so they touch, in the same order as the C's slots, centered on the
  // middle of the C. ghostStep() is the angle between two of them; ghostAngle(k, j) is where the j-th sits
  const GHOST_SCALE = 0.68;     // the preview's marbles, and their track, are clearly smaller than the real ones
  const ghostStep = () => 2 * Math.asin(G.mr * GHOST_SCALE / G.ghost);
  const ghostAngle = (k, j) => sideAngle(k) + (j - (OUTER[k].length - 1) / 2) * ghostStep();

  // Drawn as linework, like the title: thin arcs with a marble dot at one end and an open arrowhead at
  // the other. Sized in ring radii rather than marbles, so they're as fine at every number of marbles
  const LINE = { width: 0.015, dot: 0.055, head: 0.15, letter: 0.26, spacing: 0.22, y: 0.04 };
  function flipHandle(k, mat) {
    const c = G.c[k], r = G.arrows, base = sideAngle(k), group = new THREE.Group();
    const on = a => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    const flat = geo => {
      geo.rotateX(Math.PI / 2);            // drawn in (x, y), laid on the board's (x, z)
      const m = new THREE.Mesh(geo, mat);
      m.position.y = LINE.y;
      group.add(m);
      return m;
    };
    const dot = ([x, y], size) => flat(new THREE.CircleGeometry(size, 24).translate(x, y, 0));
    // A straight stroke with round ends
    const stroke = (p, q) => {
      const dx = q[0] - p[0], dy = q[1] - p[1];
      flat(new THREE.PlaneGeometry(Math.hypot(dx, dy), LINE.width * 2).rotateZ(Math.atan2(dy, dx)).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0));
      dot(p, LINE.width); dot(q, LINE.width);
    };
    for (const dir of [1, -1]) {
      const from = base + dir * ARROW_FROM, e = base + dir * ARROW_TO, tip = on(e);
      flat(new THREE.RingGeometry(r - LINE.width, r + LINE.width, 64, 1, Math.min(from, e), Math.abs(e - from)).translate(c[0], c[1], 0));
      dot(on(from), LINE.dot);
      // The arrowhead: two strokes back from the tip, either side of the line
      const back = Math.atan2(-Math.cos(e) * dir, Math.sin(e) * dir);
      for (const side of [0.65, -0.65]) stroke(tip, [tip[0] + LINE.head * Math.cos(back + side), tip[1] + LINE.head * Math.sin(back + side)]);
    }
    // FLIP, top to bottom in the gap between the arrows, each letter on the same circle as them and
    // turned to follow it, so the word curves round with the toy. In the same lettering as the screens
    const size = LINE.letter, step = LINE.spacing / r, labels = [], font = getComputedStyle(document.body).fontFamily;
    [...'FLIP'].forEach((ch, i) => {
      const tex = document.createElement('canvas'); tex.width = tex.height = 96;
      const t = tex.getContext('2d');
      t.fillStyle = '#fff'; t.font = `700 81px ${font}`; t.textAlign = 'center'; t.textBaseline = 'alphabetic';
      t.fillText(ch, 48, 48 + t.measureText(ch).actualBoundingBoxAscent / 2);     // capitals, centered on the line
      const map = new THREE.CanvasTexture(tex); map.colorSpace = THREE.SRGBColorSpace;
      map.minFilter = THREE.LinearFilter; map.generateMipmaps = false;     // mipmaps blur letters this small
      const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
      const letter = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
      letter.geometry.rotateX(-Math.PI / 2);        // lying flat, its top toward the back of the board
      // Down the screen is +y on the board: on the left ring that's round the circle backwards
      const dir = k === 'L' ? -1 : 1, a = base + dir * (i - 1.5) * step, [x, z] = on(a);
      letter.position.set(x, LINE.y, z);
      const tx = -dir * Math.sin(a), ty = dir * Math.cos(a);     // which way is down the word here
      letter.rotation.y = Math.atan2(tx, ty);
      labels.push(m);
      group.add(letter);
    });
    mat.userData.labels = labels;     // recolored with the arrows
    return group;
  }

  function buildToy() {
    if (toy) {
      scene.remove(toy.group);
      toy.group.traverse(o => {
        o.geometry?.dispose();
        o.customDepthMaterial?.dispose();
        if (o.material && o.material !== arrowMat.L && o.material !== arrowMat.R) { o.material.map?.dispose(); o.material.dispose(); }
      });
    }
    sectionSizes();
    // In ring radii: the faded back marbles ride on their own track just outside each C, the flip
    // arrows curve round outside that
    const ghost = 1 + BAND * (1 + GHOST_SCALE) + MR * 0.25, arrows = ghost + BAND * GHOST_SCALE + 0.2;
    G = { R: 1, mr: MR, ghost, arrows, reach: arrows + LINE.letter / 2, c: { L: [-D / 2, 0], R: [D / 2, 0] } };
    const group = new THREE.Group();
    // extras: what's around the toy to play with it, which the title screen's one doesn't have
    toy = { group, core: {}, C: {}, extras: new THREE.Group(), strips: [] };
    group.add(toy.extras);
    for (const k of RINGS) {
      group.add(toy.core[k] = ringMesh(k, 0, PAL.core, PAL.wood));
      group.add(toy.C[k] = ringMesh(k, 1, PAL.c, PAL.wood));
      // The back preview's track: it isn't part of the toy, so just a flat strip with round ends that
      // its marbles sit on, drawn before them
      const a = ghostAngle(k, 0), b = ghostAngle(k, OUTER[k].length - 1), c = G.c[k], w = BAND * GHOST_SCALE, strip = new THREE.Shape();
      const at = (ang, r) => [c[0] + r * Math.cos(ang), c[1] + r * Math.sin(ang)];
      strip.moveTo(...at(a, ghost + w));
      strip.absarc(c[0], c[1], ghost + w, a, b, false);
      strip.absarc(...at(b, ghost), w, b, b + Math.PI, false);
      strip.absarc(c[0], c[1], ghost - w, b, a, true);
      strip.absarc(...at(a, ghost), w, a + Math.PI, a + Math.PI * 2, false);
      const sg = new THREE.ShapeGeometry(strip, 48); sg.rotateX(Math.PI / 2);
      const gt = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: PAL.strip, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      gt.position.y = MARBLE_Y - MR; gt.renderOrder = 1;
      toy.strips.push(gt);
      toy.extras.add(gt);
      arrowMat[k] ||= new THREE.MeshBasicMaterial({ color: PAL.arrow[k], toneMapped: false, side: THREE.DoubleSide });
      toy.extras.add(flipHandle(k, arrowMat[k]));
    }
    scene.add(group);
    paint();
    marbleGeo?.dispose();
    marbleGeo = new THREE.SphereGeometry(MR * 0.985, 40, 24);
    pool.forEach(m => scene.remove(m)); pool = [];
    resize();
  }

  // What changes with the theme. The table and the background are the page's
  let look = PAL;
  function paint() {
    for (const s of toy?.strips || []) s.material.color.set(look.strip);
  }
  function setDark(dark) {
    look = dark ? { ...PAL, hot: { L: '#f2968e', R: '#93bdf2' }, strip: '#595a5e' } : PAL;   // tone mapping darkens it to the menu track's grey
    paint();
  }

  // Fit the toy in the canvas, seen from in front and above
  let W = 1, H_PX = 1;
  function resize() {
    if (!G || !cv.clientWidth || !cv.clientHeight) return;
    W = cv.clientWidth; H_PX = cv.clientHeight;
    renderer.setSize(W, H_PX, false);
    camera.aspect = W / H_PX;
    // Seen at a slant, the toy looks shorter top to bottom than it is
    const bare = mode === 'demo', halfW = D / 2 + (bare ? 1 + BAND + 0.2 : G.reach + 0.06);
    const halfH = ((bare ? 1.15 : G.ghost) + BAND) * Math.cos(TILT) + 0.12, t =Math.tan(camera.fov * Math.PI / 360);
    const dist = Math.max(halfH / t, halfW / (t * camera.aspect)) * 1.02;
    camera.position.set(0, dist * Math.cos(TILT), dist * Math.sin(TILT));
    camera.lookAt(0, 0, 0.04);
    camera.updateProjectionMatrix();
  }

  // ---- Drawing ----
  const ease = p => 1 - (1 - p) ** 3;
  let used = 0;
  function put(x, y, z, col, over, ghost = false, size = 1) {
    let m = pool[used];
    if (!m) { m = new THREE.Mesh(marbleGeo); scene.add(m); pool.push(m); }
    m.material = ghost ? ghostMat[col] : marbleMat[col];
    m.renderOrder = ghost ? 2 : 0;
    m.scale.setScalar(ghost ? GHOST_SCALE * size : 1);
    m.position.set(x, y, z); m.visible = true;
    m.rotation.x = over;     // turned about the axle, so its +y points out of its channel
    used++;
  }
  // A point on ring k's C, turned th about the axle (the x axis)
  const turn = (x, y, z, th) => [x, y * Math.cos(th) - z * Math.sin(th), y * Math.sin(th) + z * Math.cos(th)];

  function frame(now) {
    if (mode === 'off') { requestAnimationFrame(frame); return; }
    if (mode === 'demo') playDemo(now);
    toy.extras.visible = mode === 'play';
    // p: how far the animation has got; for a flip, how far over the C is (0 to 1), which a drag sets
    let p = 1;
    const a = anim;
    if (a) {
      if (a.manual) p = a.p;
      else {
        const t = a.dur > 0 ? Math.min(1, (now - a.t0) / a.dur) : 1;
        p = a.type === 'flip' ? a.p0 + (a.p1 - a.p0) * t : t;
        if (t >= 1) { anim = null; if (a.onEnd) a.onEnd(); }
      }
    }
    const off = { L: 0, R: 0 }, th = { L: 0, R: 0 };
    if (drag && drag.ring) off[drag.ring] = drag.offset;
    if (anim && anim.type === 'snap') off[anim.ring] = anim.from * (1 - ease(p));
    const flipK = anim && anim.type === 'flip' ? anim.ring : null;
    // Pointing at a C's flip control tips it up a little, as if it's about to turn over
    for (const k of RINGS) {
      tilt[k] += ((hover === k && !busy() && !drag ? 1 : 0) - tilt[k]) * 0.2;
      th[k] = -0.25 * tilt[k];
    }
    if (flipK) {
      const f = anim, sm = f.manual ? p : p * p * (3 - 2 * p) * 0.5 + p * 0.5;   // eased a touch, never backwards
      th[flipK] = -f.dir * Math.PI * sm;
    }
    // The C model is the same shape either way up, but its grain isn't: start from the way up it is
    for (const k of RINGS) toy.C[k].rotation.x = Math.PI * ((flipK === k ? anim.prev : state).up[k] || 0) + th[k];

    used = 0;
    const turning = (anim && anim.type === 'snap' && anim.ring) || (drag && drag.ring) || null;   // carries the shared marbles
    // While a C turns over it carries the marbles it had before, front and back
    const src = k => (flipK === k ? anim.prev : state);
    const addSlot = (k, i, cell) => {
      const onC = OUTER[k].includes(i), ang = i * STEP + off[k], c = G.c[k];
      const over = onC ? th[k] : 0, [x, y, z] = turn(c[0] + Math.cos(ang), MARBLE_Y, Math.sin(ang), over);
      put(x, y, z, (onC ? src(k) : state).front[cell], over);
    };
    for (const k of RINGS) CELLS[k].forEach((cell, i) => { if (!(turning && turning !== k && SHARED.has(cell))) addSlot(k, i, cell); });
    if (turning) CELLS[turning].forEach((cell, i) => { if (SHARED.has(cell)) addSlot(turning, i, cell); });   // on top at the crossings
    for (const k of RINGS) {
      const c = G.c[k];
      // The real back marbles, in the groove under the C: back index j sits under slot j
      for (const j of OUTER[k]) {
        const [x, y, z] = turn(c[0] + Math.cos(j * STEP), -MARBLE_Y, Math.sin(j * STEP), th[k]);
        put(x, y, z, src(k).back[k][j], th[k] + Math.PI);
      }
      if (mode !== 'play') continue;
      // The faded preview of them, flat on its track outside the C, in the order of the slots they come
      // to when it flips. It isn't part of the toy, so it doesn't turn; it shows the new back once the
      // C is past edge on
      const shown = flipK === k && p < 0.5 ? anim.prev : state;
      const slid = drag?.under ? drag.offset : anim?.type === 'slide' ? anim.from * (1 - ease(p)) : 0;
      const M = OUTER[k].length, len = LOOP.length, first = k === 'R' ? 0 : M;     // where this side starts on the ring
      const at = (j, col, size) => {
        const g = ghostAngle(k, j);
        put(c[0] + G.ghost * Math.cos(g), MARBLE_Y - MR * (1 - GHOST_SCALE), G.ghost * Math.sin(g), col, 0, true, size);
      };
      readLoop(shown).forEach((col, t) => {
        const q = (((t + slid - first) % len) + len) % len;
        // Leaving this side it shrinks off the end, as it grows in at the end of the other
        if (q <= M - 1) at(q, col, 1);
        else if (q < M) at(q, col, M - q);
        else if (q > len - 1) at(q - len, col, q - (len - 1));
      });
      arrowMat[k].color.set(hover === k ? look.hot[k] : look.arrow[k]);
      arrowMat[k].userData.labels?.forEach(m => m.color.copy(arrowMat[k].color));
    }
    for (let i = used; i < pool.length; i++) pool[i].visible = false;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // ---- Input ----
  let hover = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const px = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // Where the pointer is on the toy's top surface, in board coordinates
  const pt = e => {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    boardPlane.constant = -H;
    return ray.ray.intersectPlane(boardPlane, hit) ? [hit.x, hit.z] : [1e6, 1e6];
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const angle = (p, k) => Math.atan2(p[1] - G.c[k][1], p[0] - G.c[k][0]);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // On a ring's flip arrows: near their circle, anywhere from one arrowhead round to the other
  const onHandle = p => RINGS.find(k => Math.abs(dist(p, G.c[k]) - G.arrows) < G.mr * 1.6 &&
    Math.abs(wrap(angle(p, k) - sideAngle(k))) < ARROW_TO + 0.15);
  const onRings = p => RINGS.filter(k => Math.abs(dist(p, G.c[k]) - G.R) < G.mr * 1.7);
  // Which ring's C the point is on, if any: on its track, outside the other ring
  const onC = p => RINGS.find(k => Math.abs(dist(p, G.c[k]) - G.R) < G.mr * 1.7 &&
    dist(p, G.c[k === 'L' ? 'R' : 'L']) > G.R + G.mr * 1.35);
  // On a preview's track, which slides when the underside is shared
  const onUnder = p => !state.shared ? undefined : RINGS.find(k => Math.abs(dist(p, G.c[k]) - G.ghost) < BAND * GHOST_SCALE + 0.02 &&
    Math.abs(wrap(angle(p, k) - sideAngle(k))) < OUTER[k].length / 2 * ghostStep() + 0.04);
  const busy = () => mode !== 'play' || won || (anim && anim.type === 'flip');

  cv.addEventListener('pointerdown', e => {
    if (busy() || drag || e.button !== 0) return;
    const p = pt(e), u = onUnder(p), h = !u && onHandle(p);
    if (u) {
      anim = null; hover = null;
      drag = { under: u, offset: 0, last: angle(p, u), step: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch { /* a pointer that's already gone */ }
      cv.style.cursor = 'grabbing';
      return;
    }
    if (h) { doMove({ type: 'flip', ring: h }); return; }
    const cands = onRings(p);
    if (!cands.length) return;
    if (anim) anim = null;
    // What the drag does is decided once it has moved a little: along the track turns the ring, across
    // it toward the axle line flips the C
    drag = { cands, c: onC(p), start: p, startPx: px(e), ring: null, offset: 0, last: 0, step: 0 };
    try { cv.setPointerCapture(e.pointerId); } catch { /* a pointer that's already gone */ }
    cv.style.cursor = 'grabbing';
  });
  cv.addEventListener('pointermove', e => {
    const p = pt(e);
    if (!drag) {
      const u = onUnder(p);
      hover = busy() || u ? null : onHandle(p) || null;
      cv.style.cursor = hover ? 'pointer' : (u || onRings(p).length) && !busy() ? 'grab' : 'default';
      return;
    }
    if (drag.under) {
      const a = angle(p, drag.under);
      // In places clockwise, whichever side you drag
      drag.offset += wrap(a - drag.last) / ghostStep();
      drag.last = a;
      const s = Math.round(drag.offset);
      if (s !== drag.step) { drag.step = s; tick(); }
      return;
    }
    if (drag.flip) {
      // The point you grabbed follows the pointer toward the axle: at distance h from it, it's at
      // h cos(turn), so the C is edge on when it reaches the axle line and over when it's as far past
      const h = drag.flip.h, y = h + (p[1] - drag.start[1]);
      anim.p = Math.acos(Math.max(-1, Math.min(1, y / h))) / Math.PI;
      return;
    }
    if (!drag.ring) {
      const q = px(e);
      if (Math.hypot(q[0] - drag.startPx[0], q[1] - drag.startPx[1]) < 6) return;
      const mx = p[0] - drag.start[0], my = p[1] - drag.start[1], m = Math.hypot(mx, my) || 1e-9;
      const along = k => {
        const dx = drag.start[0] - G.c[k][0], dy = drag.start[1] - G.c[k][1], len = Math.hypot(dx, dy);
        return Math.abs(mx * -dy / len + my * dx / len) / m;
      };
      // A flip: grabbed on a C, well away from its axle, dragged toward the axle line more than along
      // the track. The half you grabbed comes up toward you and over
      if (drag.c) {
        const h = drag.start[1] - G.c[drag.c][1], toward = (-Math.sign(h) * my) / m;
        if (Math.abs(h) > G.R * 0.3 && toward > along(drag.c) + 0.15) {
          const prev = clone(state);
          apply(state, { type: 'flip', ring: drag.c });
          anim = { type: 'flip', ring: drag.c, prev, manual: true, p: 0, dir: Math.sign(h) };
          drag.flip = { ring: drag.c, h };
          return;
        }
      }
      // At a crossing both rings are under the pointer: take the one whose track runs the way you drag
      let best = -1;
      for (const k of drag.cands) if (along(k) > best) { best = along(k); drag.ring = k; }
      drag.last = angle(drag.start, drag.ring);
    }
    const a = angle(p, drag.ring);
    drag.offset += wrap(a - drag.last);
    drag.last = a;
    const s = Math.round(drag.offset / STEP);
    if (s !== drag.step) { drag.step = s; tick(); }
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null; cv.style.cursor = 'grab';
    if (d.flip) {
      // Past edge on, it carries on over and counts as a move; short of that, it falls back
      const f = anim, ring = d.flip.ring;
      if (f.p >= 0.5) { record({ type: 'flip', ring }); anim = { ...flipAnim(ring, f.prev, f.p, 1, f.dir), manual: false }; whoosh(); }
      else anim = flipAnim(ring, f.prev, f.p, 0, f.dir, () => { state = f.prev; });
      return;
    }
    if (d.under) {
      const by = Math.round(d.offset);
      if (by % LOOP.length) doMove({ type: 'under', ring: 'L', d: by });
      anim = { type: 'slide', from: d.offset - by, t0: performance.now(), dur: 140 };
      return;
    }
    if (!d.ring) return;
    const steps = Math.round(d.offset / STEP);
    const ring = d.ring, resid = d.offset - steps * STEP;
    if (((steps % N) + N) % N !== 0) doMove({ type: 'rot', ring, d: steps });
    anim = { type: 'snap', ring, from: resid, t0: performance.now(), dur: 140 };
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  cv.addEventListener('pointerleave', () => { if (!drag) hover = null; });
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'z' || e.key === 'Z') undo();
    if (busy() || drag || e.ctrlKey || e.metaKey || e.altKey) return;
    const keys = { q: ['L', -1], e: ['L', 1], w: ['L', 0], u: ['R', -1], o: ['R', 1], i: ['R', 0] }[e.key.toLowerCase()];
    if (!keys) return;
    const [ring, d] = keys;
    if (d === 0) doMove({ type: 'flip', ring });
    else { doMove({ type: 'rot', ring, d }); anim = { type: 'snap', ring, from: -d * STEP, t0: performance.now(), dur: 140 }; tick(); }
  });

  // ---- Sound ----
  let ac;
  function tone(f, d, type = 'triangle', v = 0.06, at = 0) {
    if (!volume) return;
    try {
      ac ||= new AudioContext();
      const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v * volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
    } catch { /* no audio */ }
  }
  const tick = () => tone(1200, 0.03, 'square', 0.025);
  const whoosh = () => { tone(260, 0.2, 'sine', 0.08); tone(420, 0.18, 'sine', 0.06, 0.2); };
  const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, i * 0.1));

  // The canvas changes size with the screen it's on, as well as with the window
  // Resizing wipes the canvas, so it's drawn again at once rather than showing a blank frame
  new ResizeObserver(() => { resize(); renderer.render(scene, camera); }).observe(cv);
  // What screens.js gets to use
  startScreens({
    set onMove(f) { onMove = f; },
    get moves() { return moves; },
    get won() { return won; },
    setSize, load, undo, startDemo, setDark, fanfare, tick,
    cancelDrag() { if (drag) settle(); },
    setVolume(v) { volume = v; },
    setMode(next) { settle(); mode = next; resize(); },
    progress: () => ({ state: clone(state), history: history.map(m => ({ ...m })) }),
    makePuzzle: (n, seed, shared) => scramble(n, seed === undefined ? Math.random : seeded(seed), shared),
    practice(shared) {
      const s = solved(shared);
      apply(s, { type: 'rot', ring: 'R', d: 2 });
      apply(s, { type: 'flip', ring: 'L' });
      return s;
    },
  });
  window.RINGS_DEBUG = { get state() { return state; }, apply, isSolved, solved, readLoop, scramble, seeded, get CELLS() { return CELLS; }, get OUTER() { return OUTER; }, configure, doMove,
    set flipTime(ms) { flipTime = ms; }, setFlip(ring, p, dir = 1) { anim = { type: 'flip', ring, prev: clone(state), manual: true, p, dir }; },
    clearFlip() { anim = null; } };
  requestAnimationFrame(frame);
})().catch(err => {
  // No WebGL 2, or the vendor folder is missing
  console.error(err);
  document.querySelector('.menu').hidden = true;
  document.getElementById('broken').hidden = false;
});
