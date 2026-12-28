// The 3D city. Reads the game state, never changes it.
const COLORS = ['#e02440', '#1f6fe0', '#ffd21f', '#8e3fd1', '#ff7a1a', '#ffffff'];
const TINT = { meat: '#cf6f82', weed: '#5c9e55', crystals: '#5aa3cf', bricks: '#b8623f' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeBoard(canvas, onPick, onHover, insets) {
  const T = THREE, scene = new T.Scene(); scene.background = new T.Color('#0b4157');
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  gl.outputEncoding = T.sRGBEncoding; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  const cam = new T.PerspectiveCamera(25, 1, 2, 700), orbit = new T.OrbitControls(cam, canvas);
  Object.assign(orbit, { enableDamping: !calm, screenSpacePanning: false, minDistance: 9, maxDistance: 260, maxPolarAngle: 1.4 });
  scene.add(new T.HemisphereLight('#dcefff', '#6a4a3a', .3));
  const sun = new T.DirectionalLight('#ffe0b0', 1.35); sun.position.set(-16, 22, 9); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; scene.add(sun);
  { // A small painted sky, baked once, for reflections in glass and crystal
    const sky = new T.Scene(), g = new T.SphereGeometry(20, 24, 16), c = [], p = g.attributes.position, k = new T.Color();
    for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 20; k.set(h < 0 ? '#1c4a58' : '#ffd2a0').lerp(new T.Color(h < 0 ? '#0d2c38' : '#5fa8e8'), Math.min(1, Math.abs(h) * 1.8)).convertSRGBToLinear(); c.push(k.r, k.g, k.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); sky.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    const lamp = new T.Mesh(new T.BoxGeometry(7, 7, 7), new T.MeshBasicMaterial({ color: new T.Color(9, 7, 5) })); lamp.position.set(-11, 11, 6); sky.add(lamp);
    const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(sky, .02).texture; pm.dispose();
  }

  // Drawing load: props are plain Object3D "pieces" in `world`, which is never drawn itself. Every piece with the
  // same shape and finish is copied into one InstancedMesh, so thousands of pieces cost a few dozen draw calls.
  const world = new T.Group(), bins = new Map(), mats = {}, geos = {}, M = new T.Matrix4(); let stale = true;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const std = (roughness, metalness, o) => new T.MeshStandardMaterial({ roughness, metalness, flatShading: true, envMapIntensity: .55, ...o });
  const FIN = { matte: std(.82, 0), satin: std(.42, .05, { envMapIntensity: .8 }), metal: std(.25, .85, { envMapIntensity: 1.2 }), gem: std(.1, .1, { envMapIntensity: 1.5 }), glow: new T.MeshBasicMaterial({ toneMapped: false }), shade: new T.MeshBasicMaterial({ transparent: true, opacity: .28, depthWrite: false }), fog: new T.MeshBasicMaterial({ transparent: true, opacity: .2, depthWrite: false }) };
  FIN.gem.onBeforeCompile = x => { x.fragmentShader = x.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor * vColor * .55;'); };
  const mat = (c, fin = 'matte') => mats[c + fin] || (mats[c + fin] = { col: lin(c), fin: FIN[fin] });
  // Sizes move into the matrix, so every box shares one cube, every cone one cone, and so on.
  const geo = (type, ...a) => {
    let size = [1, 1, 1], args = a;
    if (type === 'Box') { size = a; args = [1, 1, 1]; }
    else if (type === 'Cylinder' || type === 'Cone') { const [p, q, h, n] = type === 'Cone' ? [0, ...a] : a, m = Math.max(p, q); type = 'Cylinder'; size = [m, h, m]; args = [Math.round(p / m * 20) / 20, Math.round(q / m * 20) / 20, 1, n]; }
    else if (type !== 'Torus' && type !== 'Ring') { size = [a[0], a[0], a[0]]; args = [1, ...a.slice(1)]; }
    const k = type + args; return { g: geos[k] || (geos[k] = new T[type + 'Geometry'](...args)), size };
  };
  const add = (parent, g, m, x = 0, y = 0, z = 0) => { const o = new T.Object3D(), k = typeof m === 'string' ? mat(m) : m; o.shape = g.g; o.size = new T.Vector3(...g.size); o.look = k; o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const box = (p, w, h, d, m, x, y, z) => add(p, geo('Box', w, h, d), m, x, y, z);
  const cyl = (p, a, b, h, n, m, x, y, z) => add(p, geo('Cylinder', a, b, h, n), m, x, y, z);
  const flush = o => { o.updateMatrixWorld(true); o.traverseVisible(x => { if (x.bin) put(x); }); };
  function put(o) { const m = o.bin.mesh; m.setMatrixAt(o.slot, M.copy(o.matrixWorld).scale(o.size)); m.setColorAt(o.slot, o.look.col); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  function collect() { // runs only when something is built or replaced
    stale = false; bins.forEach(b => { b.list = []; }); world.updateMatrixWorld(true);
    world.traverseVisible(o => { if (!o.shape) return; const k = o.shape.uuid + o.look.fin.uuid + o.castShadow; let b = bins.get(k); if (!b) bins.set(k, b = { list: [], cap: 0, mesh: null }); o.bin = b; o.slot = b.list.push(o) - 1; });
    bins.forEach((b, k) => {
      if (b.list.length > b.cap || !b.list.length) { if (b.mesh) { scene.remove(b.mesh); b.mesh.dispose(); } if (!b.list.length) { bins.delete(k); return; }
        const o = b.list[0]; b.cap = Math.ceil(b.list.length * 1.4); b.mesh = new T.InstancedMesh(o.shape, o.look.fin, b.cap); b.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(b.cap * 3), 3);
        b.mesh.frustumCulled = false; b.mesh.castShadow = o.castShadow && !o.look.fin.transparent; b.mesh.receiveShadow = true; scene.add(b.mesh); }
      b.mesh.count = b.list.length; b.list.forEach(put);
    });
  }
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.anisotropy = gl.capabilities.getMaxAnisotropy(); t.encoding = T.sRGBEncoding; return t; };

  // Ground patterns, one per resource. They are near white, so the tile's own colour (and its ruin) shows through.
  const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
  const GROUND = {
    meat(x, r) { x.strokeStyle = '#ffffff'; x.lineWidth = 46; x.beginPath(); x.arc(256, 256, 146, 0, 7); x.stroke(); for (let i = 0; i < 1500; i++) { const g = 170 + r() * 85 | 0; x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 2; const a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 8 - 4, b - 5 - r() * 9); x.stroke(); } },
    weed(x, r) { for (let i = -20; i < 40; i++) { x.fillStyle = i % 2 ? '#bcbcbc' : '#f4f4f4'; x.fillRect(0, i * 26, 512, 13); } for (let i = 0; i < 2600; i++) { const g = 140 + r() * 115 | 0; x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 2.5; const a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 10 - 5, b - 7 - r() * 10); x.stroke(); } },
    crystals(x, r) { for (let i = 0; i < 46; i++) { const a = r() * 512, b = r() * 512, g = 185 + r() * 70 | 0; x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); for (let j = 0; j < 5; j++) { const w = j * 1.257 + r(), q = 40 + r() * 60; x.lineTo(a + Math.cos(w) * q, b + Math.sin(w) * q); } x.closePath(); x.fill(); x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.stroke(); } },
    bricks(x, r) { x.fillStyle = '#8f8f8f'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 20; j++) for (let i = -1; i < 11; i++) { const g = 190 + r() * 65 | 0; x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(i * 52 + (j % 2) * 26 + 2, j * 26 + 2, 48, 22); } },
  };
  const ground0 = {};
  // A wash over each pattern keeps it faint, so the numbers stand out.
  for (const k in GROUND) { const t = paint(512, 512, x => { x.fillStyle = '#dedede'; x.fillRect(0, 0, 512, 512); GROUND[k](x, seeded(77)); x.fillStyle = 'rgba(226,226,226,.72)'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#ffffff'; x.lineWidth = 5; x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(256 + Math.sin(i * Math.PI / 3) * 218, 256 + Math.cos(i * Math.PI / 3) * 218); x.closePath(); x.stroke(); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(.5, .5); t.offset.set(.5, .5); ground0[k] = std(k === 'crystals' ? .3 : .85, 0, { map: t, bumpMap: t, bumpScale: .004, flatShading: false, envMapIntensity: k === 'crystals' ? .9 : .4 }); }
  const slab = (r, h, b) => { const p = new T.Shape(); for (let i = 0; i < 6; i++) p[i ? 'lineTo' : 'moveTo'](Math.sin(i * Math.PI / 3) * (r - b), Math.cos(i * Math.PI / 3) * (r - b)); const g = new T.ExtrudeGeometry(p, { depth: h - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 3 }); g.translate(0, 0, b); g.rotateX(-Math.PI / 2); return { g, size: [1, 1, 1] }; };
  // A seven-fingered leaf standing on its stem, and an eight-sided wall whose windows repeat round it
  const LEAF = (() => { const v = []; for (let i = -3; i <= 3; i++) { const a = i * .52, l = 1 - Math.abs(i) * .2, w = .085, p = (u, q) => [0, Math.cos(a) * u * l - Math.sin(a) * q, Math.sin(a) * u * l + Math.cos(a) * q]; v.push(...p(0, 0), ...p(.45, w), ...p(1, 0), ...p(0, 0), ...p(1, 0), ...p(.45, -w)); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return { g, size: [1, 1, 1] }; })();
  const OCT = (() => { const g = new T.CylinderGeometry(1, 1, 1, 8, 1, true), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 4); return g; })();
  FIN.leaf = std(.7, 0, { side: T.DoubleSide });
  const HEX = slab(.95, .2, .035), STREET = slab(1.12, .3, .03), BEACH = slab(1.34, .2, .09);

  const labels = {};
  const label = n => labels[n] || (labels[n] = { col: lin('#ffffff'), fin: new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: paint(256, 256, x => {
    const hot = n === 6 || n === 8; x.fillStyle = '#14202e'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.fillStyle = hot ? '#d3123f' : '#fff8ea'; x.beginPath(); x.arc(128, 128, 114, 0, 7); x.fill();
    x.strokeStyle = hot ? '#ff8aa3' : '#d9c9a4'; x.lineWidth = 4; x.beginPath(); x.arc(128, 128, 103, 0, 7); x.stroke();
    x.fillStyle = hot ? '#fff' : '#14202e'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 132px Rubik, sans-serif'; x.fillText(n || '?', 128, n ? 114 : 136);
    for (let i = 0; i < PIPS(n); i++) { x.beginPath(); x.arc(128 + (i - (PIPS(n) - 1) / 2) * 25, 199, 9, 0, 7); x.fill(); }
  }) }) });
  const glassy = {}; // skyscraper walls: glass in the player's colour, with some rooms lit
  const windows = c => glassy[c] || (glassy[c] = (() => {
    const lit = (i, j) => (i * 5 + j * 3 + i * j) % 4 === 0, grid = (x, f) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) f(i, j, 10 + i * 61, 10 + j * 82); };
    const map = paint(256, 256, x => { x.fillStyle = c; x.fillRect(0, 0, 256, 256); grid(x, (i, j, a, b) => { const g = x.createLinearGradient(a, b, a + 52, b + 68); g.addColorStop(0, '#5c86a4'); g.addColorStop(1, '#14283c'); x.fillStyle = lit(i, j) ? '#ffe7a3' : g; x.fillRect(a, b, 52, 66); }); });
    const emissiveMap = paint(256, 256, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); grid(x, (i, j, a, b) => { if (lit(i, j)) { x.fillStyle = '#ffc65c'; x.fillRect(a, b, 52, 66); } }); });
    map.wrapS = emissiveMap.wrapS = T.RepeatWrapping;
    return { col: lin('#ffffff'), fin: std(.24, .1, { map, emissiveMap, emissive: '#ffffff', emissiveIntensity: .75, envMapIntensity: 1 }) };
  })());
  const sign = (text, c) => { const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, toneMapped: false, map: paint(512, 192, x => { const r = (a, b, w, h, q) => { x.beginPath(); x.moveTo(a + q, b); x.arcTo(a + w, b, a + w, b + h, q); x.arcTo(a + w, b + h, a, b + h, q); x.arcTo(a, b + h, a, b, q); x.arcTo(a, b, a + w, b, q); x.fill(); }; x.fillStyle = c; r(4, 14, 504, 164, 40); x.fillStyle = '#14202e'; r(14, 24, 484, 144, 32); x.fillStyle = '#fff'; x.font = '700 82px Rubik, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 100, 450); }) })); s.scale.set(1.25, .47, 1); s.renderOrder = 4; return s; };

  // Each resource builds its props and returns pose(k, t): k runs from 0 (thriving) to 1 (ruined by
  // the Reaper) and back again when it leaves. dye() makes a colour that fades as the tile dies.
  const DEAD = { meat: '#a8959a', weed: '#ab9a70', crystals: '#93a5ae', bricks: '#a3928a' };
  const part = (k, a, b) => Math.min(1, Math.max(0, (k - a) / (b - a)));
  const props = {
    meat(g, dye) { // a stall, with a cow, a pig and a sheep wandering round it
      const stall = new T.Group(); stall.position.set(0, 0, -.3); g.add(stall);
      box(stall, .42, .18, .22, dye('#fffaf0', '#a59d9a'), 0, .09, 0); const cloth = [dye('#fffaf0', '#aaa3a0'), dye('#b3203c', '#5d4a50')];
      for (let i = 0; i < 5; i++) box(stall, .09, .04, .3, cloth[(i + 1) % 2], -.18 + i * .09, .4, 0).rotation.x = .25;
      for (const x of [-.2, .2]) cyl(stall, .015, .015, .4, 5, '#5a3a2a', x, .2, .08);
      for (let i = 0; i < 5; i++) box(stall, .09, .05, .02, cloth[i % 2], -.18 + i * .09, .345, .15);
      for (const [x, w] of [[-.12, .1], [.02, .08], [.13, .1]]) box(stall, w, .05, .1, dye('#c8203f', '#5b464b', 'satin'), x, .2, .04);
      box(stall, .5, .02, .26, dye('#a8703f', '#6a5c52'), 0, .01, .02); for (const x of [-.17, 0, .17]) box(stall, .13, .07, .012, dye('#c98d55', '#76685c'), x, .09, .114); box(stall, .2, .07, .02, dye('#2b3646', '#4b4a4e'), 0, .5, -.02); for (const x of [-.05, 0, .05]) box(stall, .028, .02, .024, dye('#fff4d0', '#8f8a80'), x, .5, -.018);
      const herd = [['#fffaf0', '#3a2a2a', 1.15], ['#ff9fb5', '#e0708c', .95], ['#f4f0e6', '#4a4048', 1]].map(([coat, dark, size], i) => {
        const a = new T.Group(), b = new T.Group(); g.add(a); a.add(b); a.scale.setScalar(size); const c = dye(coat, '#9a9496'), d = dye(dark, '#575156'), ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(b, geo('Sphere', r, 10, 7), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
        if (i === 2) for (const [x, y, z] of [[-.07, .13, .02], [.05, .14, .025], [0, .17, 0], [-.05, .15, -.03], [.04, .13, -.03], [0, .12, .04]]) add(b, geo('Icosahedron', .06, 0), c, x, y, z); else ball(.075, c, 0, .135, 0, 1.75, .95, .95);
        if (i === 0) { ball(.05, d, -.05, .155, .035, 1, .9, .8); ball(.042, d, .055, .15, -.04, 1, .9, .7); for (const z of [-.035, .035]) add(b, geo('Cone', .01, .05, 5), '#e8d9b0', .15, .265, z); }
        ball(.05, i === 2 ? d : c, .16, .19, 0, 1.05, .95, .9); if (i !== 2) ball(.028, i ? d : dye('#f3b6b6', '#8a8284'), .208, .178, 0, .8, .85, 1.05); for (const z of [-1, 1]) { box(b, .02, .012, .035, i ? d : c, .145, .22, z * .05); add(b, geo('Sphere', .008, 5, 4), '#14181d', .195, .205, z * .028); }
        for (const x of [-.08, .08]) for (const z of [-.035, .035]) cyl(b, .013, .011, .1, 5, i ? d : c, x, .045, z); const tail = cyl(b, .005, .007, .08, 4, d, -.14, .13, 0); tail.rotation.z = -.4;
        b.traverse(o => { o.castShadow = false; }); const spot = add(a, geo('Circle', .13, 14), shade, 0, .008, 0); spot.rotation.x = -Math.PI / 2; spot.castShadow = false; return { a, b };
      });
      return (k, t) => {
        stall.rotation.z = part(k, .3, 1) * .35; stall.scale.y = 1 - part(k, .3, 1) * .45;
        herd.forEach(({ a, b }, i) => {
          const pace = t * .4 + i * 2, w = [Math.PI, .1, -1.1][i] + [.45, .45, .3][i] * Math.sin(pace), q = part(k, i * .18, i * .18 + .5), rad = .77 + .03 * Math.sin(t * .7 + i), back = (1 - Math.max(-1, Math.min(1, Math.cos(pace) * 5))) / 2; // each paces its own side, clear of the number
          a.position.set(Math.cos(w) * rad, 0, Math.sin(w) * rad); a.rotation.y = -Math.atan2(Math.cos(w), -Math.sin(w)) + back * Math.PI;
          b.rotation.x = q * q * Math.PI / 2; b.position.y = q * .065 + (1 - q) * Math.abs(Math.sin(t * 5 + i)) * .012;
        });
      };
    },
    weed(g, dye) { // planters of leafy stalks
      const stem = dye('#2c7a34', '#5c4a30'), l1 = dye('#1f9440', '#6b5230'), l2 = dye('#8fe04f', '#9b7a45'), bud = dye('#d5f07a', '#8a7448'), soil = dye('#3d2618', '#3d332c'); l1.fin = l2.fin = FIN.leaf;
      const plants = [[-.5, -.16], [0, -.45], [.5, -.16]].map(([x, z]) => {
        box(g, .32, .12, .24, '#a8683a', x, .06, z); box(g, .34, .025, .26, '#d99a5c', x, .115, z); box(g, .28, .01, .2, soil, x, .13, z);
        const p = new T.Group(); p.position.set(x, .12, z); g.add(p); cyl(p, .015, .02, .46, 5, stem, 0, .22, 0); cyl(p, .02, .05, .14, 6, bud, 0, .48, 0);
        const leaves = [...Array(9)].map((_, k) => { const h = new T.Group(), y = .09 + k * .045; h.position.y = y; h.rotation.y = k * 2.4; p.add(h); const l = add(h, LEAF, k % 2 ? l1 : l2), z = .25 - k * .016; return { l, h, y, z, a: -(1.25 - k * .075) }; });
        return { p, leaves };
      });
      const litter = [...Array(9)].map((_, i) => { const o = add(g, geo('Cone', .035, .16, 4), l2, Math.cos(i * 2.4) * (.3 + i % 3 * .12), .02, Math.sin(i * 2.4) * .3 - .15); o.rotation.set(1.5, i, 0); return o; });
      return (k, t) => {
        plants.forEach(({ p, leaves }, i) => { p.rotation.z = (i - 1 || .6) * -.75 * k + (1 - k) * Math.sin(t * 1.3 + i) * .04; p.rotation.x = k * .35; p.scale.y = 1 - k * .3; leaves.forEach(({ l, h, a, y, z }) => { l.rotation.z = a - k * 1.1; h.position.y = y - k * .06; l.scale.set(z * (1 - k * .4), z * (1 - k * .3), z * (1 - k * .4)); }); });
        litter.forEach((o, i) => o.scale.setScalar(Math.max(.001, part(k, .4 + i * .04, .65 + i * .04))));
      };
    },
    crystals(g, dye) { // each crystal is a base and a tip, so the tip can snap off
      const a = dye('#e23cf5', '#5d5063', 'gem'), b = dye('#35d6ff', '#5e6e76', 'gem'), all = [];
      [[0, -.42, .38], [-.2, -.34, .24], [.22, -.36, .28], [-.54, -.05, .24], [.54, -.05, .29], [.42, -.16, .15]].forEach(([x, z, h], i) => {
        const m = i % 2 ? b : a, c = new T.Group(); c.position.set(x, 0, z); c.rotation.z = (i % 3 - 1) * .22; g.add(c);
        cyl(c, h * .42, h * .28, h, 6, m, 0, h / 2, 0); const tip = new T.Group(); tip.position.y = h; c.add(tip); cyl(tip, .001, h * .42, h * .85, 6, m, 0, h * .425, 0);
        const cracks = [0, 1, 2].map(j => { const o = box(c, h * .06, h * .5, h * .06, '#241530', Math.cos(j * 2.1 + .8) * h * .34, h * (.4 + j * .12), Math.sin(j * 2.1 + .8) * h * .34); o.rotation.z = j % 2 ? .6 : -.5; return o; });
        all.push({ tip, cracks, h, s: i % 2 ? 1 : -1 });
      });
      for (const [x, z, r] of [[-.08, -.38, .13], [.13, -.33, .1], [-.5, -.02, .09], [.5, -.02, .1]]) { const o = add(g, geo('Dodecahedron', r, 0), dye('#5f7f96', '#6f757a'), x, .02, z); o.scale.y = .45; o.rotation.y = x * 9; } // the rock they grow from
      const shards = [...Array(12)].map((_, i) => { const o = add(g, geo('Tetrahedron', .055, 0), i % 2 ? a : b, Math.cos(i * 2.4) * (.32 + i % 3 * .1), .03, Math.sin(i * 2.4) * .3 - .12); o.rotation.set(i, i * 2, 0); return o; });
      return k => {
        all.forEach(({ tip, cracks, h, s }, i) => { const c = part(k, i * .04, .3 + i * .04), q = part(k, .35 + i * .05, .7 + i * .05); cracks.forEach(o => o.scale.setScalar(Math.max(.001, c))); tip.rotation.z = s * q * q * 1.9; tip.position.set(-s * q * h * .75, h - q * q * h * .72, q * h * .3); });
        shards.forEach((o, i) => o.scale.setScalar(Math.max(.001, part(k, .5 + i * .02, .75 + i * .02))));
      };
    },
    bricks(g, dye) { // a kiln and stacks that get flattened to rubble
      const kiln = new T.Group(); kiln.position.set(0, 0, -.4); g.add(kiln); cyl(kiln, .16, .22, .3, 9, dye('#8c3b22', '#5f4a44'), 0, .15, 0);
      const stack = new T.Group(); stack.position.y = .28; kiln.add(stack); cyl(stack, .07, .09, .4, 8, dye('#d9774f', '#83706a'), 0, .2, 0); cyl(stack, .09, .09, .05, 8, dye('#fffaf0', '#a09a96'), 0, .4, 0);
      for (const y of [.05, .17]) cyl(kiln, .235 - y * .2, .24 - y * .2, .025, 9, dye('#5b3a30', '#4d423e'), 0, y, 0);
      box(kiln, .13, .12, .04, '#2a1a18', 0, .08, .185); const fire = dye('#ff9a2e', '#3a302c', 'glow'); box(kiln, .09, .08, .04, fire, 0, .07, .195);
      const smoke = [0, 1, 2].map(() => { const o = add(kiln, geo('Icosahedron', .07, 0), '#d9d2cc', 0, .8, 0); o.castShadow = false; return o; });
      for (const x of [-.52, .52]) { for (const z of [-.13, -.03, .07]) box(g, .3, .018, .045, dye('#b98a55', '#6e6258'), x, .012, z); } // pallets
      for (let i = 0; i < 7; i++) { const w = Math.PI * i / 6, o = box(kiln, .03, .035, .03, dye('#e0b48a', '#857a72'), Math.cos(w) * .085, .09 + Math.sin(w) * .075, .2); o.rotation.z = w; }
      const c = [dye('#a84020', '#6a5550'), dye('#f08a55', '#8f7e78')], pile = [];
      for (const x of [-.52, .52]) for (let i = 0; i < 6; i++) { const from = [x + (i % 2 ? .06 : -.06), .045 + Math.floor(i / 2) * .085, i % 2 ? .02 : -.1], n = pile.length; pile.push({ o: box(g, .17, .08, .1, c[i % 2], ...from), from, to: [x * .82 + Math.cos(n * 2.4) * .2, .02 + (n % 3) * .012, -.08 + Math.sin(n * 2.4) * .24], n }); }
      const crumbs = [...Array(14)].map((_, i) => { const o = add(g, geo('Dodecahedron', .035, 0), c[i % 2], Math.cos(i * 2.4) * (.3 + i % 4 * .08), .015, Math.sin(i * 2.4) * .32 - .1); o.rotation.set(i, i, 0); return o; });
      return (k, t) => {
        smoke.forEach((o, i) => { const u = (t * .22 + i / 3) % 1; o.position.set(Math.sin(u * 3 + i) * .05 + u * .12, .74 + u * .5, 0); o.scale.setScalar(Math.max(.001, Math.sin(u * Math.PI) * (.6 + u) * (1 - part(k, 0, .3)))); });
        const q = part(k, .1, .6), f = q * q; kiln.scale.set(1 + f * .25, 1 - f * .62, 1 + f * .25); stack.rotation.z = -f * 1.75; stack.position.x = f * .12;
        pile.forEach(({ o, from, to, n }) => { const e = part(k, n * .03, n * .03 + .5); o.position.set(...from.map((v, j) => v + (to[j] - v) * e)); o.rotation.set(e * (n % 3 - 1) * .4, e * n * 1.3, e * (n % 2 ? .3 : -.3)); o.scale.set(1 - e * .3, 1 - e * .5, 1 - e * .15); });
        crumbs.forEach((o, i) => o.scale.setScalar(Math.max(.001, part(k, .35 + i * .02, .6 + i * .02))));
      };
    },
  };
  const shade = { col: lin('#1a1020'), fin: FIN.shade };
  const roofs = [
    (g, c, y) => { cyl(g, .01, .27, .21, 4, c, 0, y + .105, 0).rotation.y = Math.PI / 4; },
    (g, c, y) => { cyl(g, .01, .22, .3, 12, c, 0, y + .15, 0); add(g, geo('Sphere', .03, 8, 6), mat('#ffd98a', 'glow'), 0, y + .31, 0); },
    (g, c, y) => { box(g, .37, .07, .37, c, 0, y + .035, 0); box(g, .13, .12, .13, c, .06, y + .13, 0); box(g, .09, .06, .09, '#8d99a6', -.1, y + .1, .08); },
    (g, c, y) => { add(g, geo('Sphere', .19, 14, 7, 0, 6.3, 0, 1.57), c, 0, y, 0); cyl(g, .01, .01, .12, 5, '#dfe6ee', 0, y + .23, 0); },
    (g, c, y) => { const o = cyl(g, .19, .19, .36, 3, c, 0, y + .09, 0); o.rotation.set(Math.PI / 2, Math.PI, 0); },
    (g, c, y) => { box(g, .35, .06, .35, c, 0, y + .03, 0); cyl(g, .015, .02, .3, 5, '#5c6875', 0, y + .2, 0); add(g, geo('Sphere', .045, 8, 6), mat('#ff3355', 'glow'), 0, y + .37, 0); },
  ];
  const LAMP = '#ffd98a', shrub = (g, x, y, z, r) => add(g, geo('Icosahedron', r, 0), '#4d9a4a', x, y, z);
  function house(g, c, hue, lamp) {
    cyl(g, .3, .32, .05, 8, '#39465a', 0, .02, 0); cyl(g, .27, .27, .012, 8, '#7fb069', 0, .05, 0);
    box(g, .3, .24, .28, '#fff4e2', 0, .16, -.01); box(g, .32, .05, .3, hue, 0, .07, -.01); box(g, .35, .025, .33, hue, 0, .278, -.01);
    const s = c % 2 ? 1 : -1; box(g, .13, .15, .17, '#f3e2c8', s * .19, .12, .02); box(g, .16, .025, .2, hue, s * .19, .205, .02); box(g, .05, .06, .012, lamp, s * .19, .13, .11); // side wing
    box(g, .075, .14, .02, '#5a3322', -s * .05, .125, .135); box(g, .13, .015, .08, hue, -s * .05, .21, .17); for (const x of [-.055, .055]) box(g, .012, .15, .012, '#ffffff', -s * .05 + x, .13, .2); box(g, .12, .025, .07, '#cbbfae', -s * .05, .055, .17); // porch
    for (const [x, z, w, d] of [[s * .07, .132, .06, .012], [-s * .152, .05, .012, .07], [-s * .152, -.08, .012, .07], [0, -.152, .1, .012]]) { box(g, w + .015, .095, d, '#ffffff', x, .185, z); box(g, w, .08, d + .008, lamp, x, .185, z); }
    box(g, .075, .025, .03, '#a8683a', s * .07, .13, .145); for (const x of [-.02, .02]) add(g, geo('Icosahedron', .016, 0), '#ff6f91', s * .07 + x, .15, .147);
    box(g, .05, .17, .05, '#a4553a', s * .09, .42, -.09); box(g, .06, .015, .06, '#5c4a44', s * .09, .505, -.09); shrub(g, -s * .19, .08, .15, .05); shrub(g, -s * .22, .07, .06, .035);
    roofs[c](g, hue, .288);
  }
  // Every player builds in their own style, so a tower is recognisable by shape as well as colour.
  function building(g, lvl, c) {
    const hue = mat(COLORS[c], 'satin'), lamp = mat(LAMP, 'glow'), steel = mat('#c9d4de', 'metal'), glass = windows(COLORS[c]), pale = '#f4f1ea';
    if (lvl === 1) { house(g, c, hue, lamp); return; }
    const f = lvl + 1, H = .34; let y = .13;
    cyl(g, .33, .35, .06, 8, '#39465a', 0, .03, 0); box(g, .46, .07, .46, pale, 0, .095, 0); box(g, .16, .05, .02, lamp, 0, .095, .232); box(g, .2, .014, .07, hue, 0, .13, .26); for (const x of [-.18, .18]) shrub(g, x, .09, .25, .035);
    const block = (w, d, x, z, turn = 0) => { const b = add(g, geo('Box', w, H, d), glass, x, y + H / 2, z); b.rotation.y = turn; const t = box(g, w + .04, .035, d + .04, hue, x, y + H + .01, z); t.rotation.y = turn; };
    const rail = (w, x, yy, z, d) => { box(g, w, .012, d, pale, x, yy, z); box(g, w, .035, .008, steel, x, yy + .025, z + d / 2); };
    for (let i = 0; i < f; i++) {
      if (c === 0) { const w = .41 - i * .04; block(w, w, 0, 0); for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { box(g, .026, H, .03, hue, a * w / 2, y + H / 2, b * w / 2); if (a === 0) box(g, .03, H, .026, hue, b * w / 2, y + H / 2, 0); } } // stepped, with stone fins
      if (c === 1) { const r = .225 - i * .014; add(g, { g: OCT, size: [r, H, r] }, glass, 0, y + H / 2, 0); cyl(g, r + .035, r + .035, .03, 8, hue, 0, y + H + .01, 0); cyl(g, r + .045, r + .045, .008, 8, steel, 0, y + H + .05, 0); } // round, ringed with balconies
      if (c === 2) { block(.18, .36, -.115, 0); if (i < f - 1) block(.18, .36, .115, 0); if (i === 1) box(g, .1, .1, .12, steel, 0, y + .17, 0); } // twin slabs and a skybridge
      if (c === 3) block(.36 - i * .012, .36 - i * .012, 0, 0, i * .22); // twisting
      if (c === 4) { const w = .43 - i * .045; block(w, w, 0, -i * .02); if (i) for (const x of [-.32, 0, .32]) shrub(g, x * w, y + .03, w / 2 - i * .02 + .035, .03); } // terraces planted with gardens
      if (c === 5) { block(.3, .32, .04, 0); box(g, .1, H + .045, .16, '#93a0ad', -.17, y + H / 2, 0); rail(.12, i % 2 ? .11 : -.03, y + .06, .2, .08); rail(.12, i % 2 ? -.03 : .11, y + .2, .2, .08); } // slim, with a lift shaft and balconies
      y += H + .03;
    }
    if (lvl > 2) { const x = c === 2 ? .215 : .2; box(g, .02, .3, .07, '#14202e', x, .42, .13); for (let i = 0; i < 4; i++) box(g, .026, .045, .045, lamp, x + .002, .32 + i * .067, .13); } // lit sign
    if (lvl > 3) for (const b of [-1, 1]) box(g, .3, .018, .012, lamp, c === 5 ? .04 : 0, y - .03, b * (c === 2 ? .2 : .19));
    if (c === 2) { const top = y - H - .03; for (const [x, z] of [[.09, -.1], [.15, .02], [.1, .11]]) shrub(g, x, top + .035, z, .035); cyl(g, .1, .1, .02, 16, '#39465a', -.115, y + .01, .06); for (const x of [-.03, .03]) box(g, .014, .006, .09, '#ffffff', -.115 + x, y + .023, .06); box(g, .06, .006, .014, '#ffffff', -.115, y + .023, .06); box(g, .12, .07, .1, hue, -.115, y + .035, -.11); return; }
    const cap = new T.Group(); if (c === 4) cap.position.z = -.02 * (f - 1); if (c === 5) cap.position.x = .04; cap.scale.setScalar(c === 0 || c === 4 ? .82 : .95); cap.position.y = y * (1 - cap.scale.y); g.add(cap); roofs[c](cap, hue, y);
    if (c === 0) { cyl(g, .008, .014, .22, 5, steel, 0, y + .25, 0); add(g, geo('Sphere', .02, 6, 5), lamp, 0, y + .36, 0); }
    if (c === 5) { cyl(g, .045, .045, .08, 8, '#a8683a', -.17, y + .07, 0); cyl(g, .005, .055, .04, 8, '#6d4526', -.17, y + .13, 0); }
  }

  // The Reaper
  const reaper = new T.Group(), robe = { col: new T.Color(), fin: FIN.satin }, trim = { col: new T.Color(), fin: FIN.matte }, halo = { col: new T.Color(), fin: FIN.glow }; reaper.visible = false; world.add(reaper);
  { const k = robe, d = new T.Group(); d.name = 'body'; reaper.add(d);
    cyl(d, .1, .33, .8, 9, k, 0, .55, 0); add(d, geo('Sphere', .18, 10, 8), k, 0, 1.02, 0); add(d, geo('Cone', .17, .3, 9), k, 0, 1.2, -.06).rotation.x = -.35; add(d, geo('Sphere', .15, 10, 8), '#1c1226', 0, 1.01, .055); add(d, geo('Sphere', .115, 8, 6), '#f3ead8', 0, 1, .11); cyl(d, .335, .35, .07, 9, trim, 0, .16, 0); cyl(d, .19, .22, .06, 9, trim, 0, .84, 0);
    for (const x of [-.05, .05]) { add(d, geo('Sphere', .034, 6, 5), '#1c1226', x, 1.02, .2); add(d, geo('Sphere', .014, 6, 5), halo, x, 1.02, .232); }
    const s = new T.Group(); s.position.set(.33, .62, .1); s.rotation.z = -.12; d.add(s); cyl(s, .02, .02, 1.35, 6, '#7a4a2a', 0, 0, 0); const b = add(s, geo('Torus', .32, .035, 4, 12, 1.7), mat('#eef4fa', 'metal'), -.02, .34, 0); b.rotation.z = .75; b.scale.z = .5;
    const arm = cyl(d, .05, .08, .36, 6, k, .18, .7, .06); arm.rotation.z = 1.1;
    const r = add(reaper, geo('Ring', .76, .84, 48), halo, 0, .03, 0); r.rotation.x = -Math.PI / 2; r.castShadow = false;
    for (let i = 0; i < 8; i++) { const o = add(reaper, geo('Sphere', .16, 10, 7), { col: lin('#b7b0c8'), fin: FIN.fog }, Math.cos(i * .785) * .5, .1, Math.sin(i * .785) * .5); o.scale.y = .4; o.castShadow = false; } }

  // The sea: colour and foam come from a small map of how far each point is from the shore
  const sea = new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, r: { value: 10 }, shore: { value: null } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp float; varying vec2 p; uniform float t, r; uniform sampler2D shore;
      void main() {
        float d = texture2D(shore, p / (2. * r) + .5).r * 4.;
        float a = sin(p.x * 1.7 + t * .7 + sin(p.y * 1.3 - t * .4) * 1.5), b = sin(p.y * 2.3 - t * .6 + sin(p.x * 1.9 + t * .5) * 1.3), w = (a + b) * .5;
        vec3 c = mix(vec3(.2, .78, .78), vec3(.06, .5, .62), smoothstep(.0, 1.1, d + w * .12));
        c = mix(c, vec3(.043, .255, .341), smoothstep(.8, 4., d + w * .25));
        c += vec3(.35, .5, .5) * pow(1. - abs(sin(p.x * 2.9 + b * 1.6 + t * .3) * sin(p.y * 3.3 + a * 1.4)), 12.) * .05 * (1. - smoothstep(.6, 3.4, d));
        float ring = smoothstep(.86, .98, sin(d * 9. - t * 1.1 + w * 1.3)) * (1. - smoothstep(.2, 1., d)) * .35, edge = 1. - smoothstep(.05, .12, d + w * .03);
        gl_FragColor = vec4(mix(c, vec3(.93, 1., .98), max(ring, edge)), 1.);
      }` })); sea.position.y = -.2; sea.renderOrder = 1; scene.add(sea); // after the city, so covered water is never shaded
  function chart(s) {
    const n = 256, r = Math.max(ext.x, ext.z) + 6, px = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + .5) / n * 2 - 1) * r, z = ((j + .5) / n * 2 - 1) * r; let sum = 0; for (const t of s.tiles) { const e = (t.x - x) ** 2 + (t.z - z) ** 2; if (e < 36) sum += Math.exp(-5 * Math.sqrt(e)); } for (const o of isles) sum += Math.exp(-5 * (Math.hypot(o.x - x, o.z - z) + 1 - o.r)); px[j * n + i] = sum ? Math.max(0, Math.min(255, (-Math.log(sum) / 5 - 1.18) * 64)) : 255; }
    const u = sea.material.uniforms; if (u.shore.value) u.shore.value.dispose(); const m = u.shore.value = new T.DataTexture(px, n, n, T.LuminanceFormat); m.minFilter = m.magFilter = T.LinearFilter; m.needsUpdate = true; u.r.value = r;
  }

  // Dice
  const faces = [3, 4, 1, 6, 2, 5].map(n => std(.28, 0, { flatShading: false, envMapIntensity: .7, map: paint(256, 256, x => { x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 256, 256); const s = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n]; s.forEach(i => { x.fillStyle = '#d3123f'; x.beginPath(); x.arc(64 + i % 3 * 64, 64 + Math.floor(i / 3) * 64, 23, 0, 7); x.fill(); }); }) }));
  const cube = new T.BoxGeometry(.8, .8, .8, 8, 8, 8); // rounded by pulling every point in to a sphere-swept box
  { const p = cube.attributes.position, m = cube.attributes.normal, v = new T.Vector3(), c = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.copy(v).clampScalar(-.28, .28); v.sub(c).normalize(); m.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(.12).add(c); p.setXYZ(i, v.x, v.y, v.z); } }
  const up = { 1: [0, 0], 6: [Math.PI, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0] };
  const dice = [0, 1].map(() => { const o = new T.Mesh(cube, faces); o.castShadow = true; scene.add(o); return o; }); let spin = 0;

  // Short bursts: dust under a new building, shards under the Reaper, sparks for the winner. Nothing is drawn between them.
  const dust = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial(), 120); dust.instanceColor = new T.InstancedBufferAttribute(new Float32Array(360), 3); dust.frustumCulled = false; dust.count = 0; scene.add(dust);
  let bits = [], jolt = 0, flight = null, goal = -1;
  function puff(x, y, z, colors, n, speed, up) {
    if (calm) return; const cs = colors.map(lin);
    for (let i = 0; i < n && bits.length < 120; i++) { const a = i / n * 6.283 + Math.random() * .5, v = speed * (.6 + Math.random() * .6); bits.push({ x: x + Math.cos(a) * .2, y, z: z + Math.sin(a) * .2, u: Math.cos(a) * v, v: up * (.5 + Math.random()), w: Math.sin(a) * v, life: 1, r: .035 + Math.random() * .045, c: cs[i % cs.length] }); }
    stir();
  }
  const bit = new T.Object3D();
  function drift(dt) {
    bits = bits.filter(b => (b.life -= dt * 1.5) > 0);
    bits.forEach((b, i) => { b.x += b.u * dt; b.y = Math.max(LAND, b.y + b.v * dt); b.z += b.w * dt; b.v -= 5 * dt; b.u *= 1 - 2 * dt; b.w *= 1 - 2 * dt; bit.position.set(b.x, b.y, b.z); bit.rotation.set(b.life * 5, i, 0); bit.scale.setScalar(b.r * Math.min(1, b.life * 2)); bit.updateMatrix(); dust.setMatrixAt(i, bit.matrix); dust.setColorAt(i, b.c); });
    dust.count = bits.length; dust.instanceMatrix.needsUpdate = dust.instanceColor.needsUpdate = true;
  }
  function cheer(p) { state.verts.filter(v => v.b && v.b.p === p).sort((a, b) => b.b.lvl - a.b.lvl).slice(0, 6).forEach((v, i) => setTimeout(() => puff(v.x, 1.4 + v.b.lvl * .3, v.z, [COLORS[state.players[p].color], '#ffd98a', '#ffffff'], 18, 1.5, 2.4), i * 260)); }

  let ships = [], isles = [], boats = [], signs = [], wake = 0, pending = true, away = false, turn = 0, state = null, city = null, tiles = [], spots = [], lastDice = '', marks = [], kind = '', hot = -1, chosen = -1, ext = { x: 6, z: 6 };
  const LAND = .2;
  function reset(s) {
    if (city) world.remove(city);
    signs.forEach(o => { scene.remove(o); o.material.map.dispose(); o.material.dispose(); }); signs = []; boats = [];
    city = new T.Group(); world.add(city); state = s; marks = []; lastDice = JSON.stringify(s.dice);
    ext = { x: Math.max(...s.verts.map(v => Math.abs(v.x))) + .8, z: Math.max(...s.verts.map(v => Math.abs(v.z))) + .8 };
    surround(s); chart(s); s.tiles.forEach(t => { add(city, BEACH, '#f0d9a0', t.x, -.32, t.z); add(city, STREET, '#2b3646', t.x, -.25, t.z); });
    tiles = s.tiles.map(t => { const g = new T.Group(); g.position.set(t.x, 0, t.z); city.add(g); const top = add(g, HEX, '#aaa'); const face = new T.Group(); g.add(face); const n = add(face, geo('Circle', .4, 40), label(0), 0, LAND + .05, .16); n.rotation.x = -Math.PI / 2; n.castShadow = false; cyl(face, .4, .42, .045, 40, '#14202e', 0, LAND + .022, .16); const d = new T.Group(); d.position.set(0, LAND, -.05); d.scale.setScalar(.86); face.add(d); return { g, face, top, n, d, sig: '', hop: 0, k: 0, t: g.position.x * 3 + g.position.z, own: [] }; });
    spots = [...s.verts.map(v => { const g = new T.Group(); g.position.set(v.x, LAND, v.z); city.add(g); return { g, sig: '', hop: 0 }; }), ...s.edges.map(e => { const a = s.verts[e.a], b = s.verts[e.b], g = new T.Group(); g.position.set((a.x + b.x) / 2, LAND, (a.z + b.z) / 2); g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); city.add(g); return { g, sig: '-', hop: 0 }; })];
    s.docks.forEach(d => {
      const e = s.edges[d.e], a = s.verts[e.a], b = s.verts[e.b], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, c = d.kind === 'night' ? '#ffc93c' : TINT[d.kind], g = new T.Group();
      const land = s.tiles.find(t => t.e.includes(d.e)), ox = (x - land.x) / .866, oz = (z - land.z) / .866; // points out to the water
      g.position.set(x, 0, z); g.rotation.y = Math.atan2(ox, oz); city.add(g);
      for (let i = 0; i < 6; i++) box(g, .3, .035, .085, i % 2 ? '#b97d47' : '#a56c3a', 0, .15, .02 + i * .095); for (const px of [-.13, .13]) for (const pz of [.12, .48]) cyl(g, .025, .03, .46, 6, '#5a3a2a', px, .02, pz);
      const boat = new T.Group(); boat.position.set(0, -.14, .82); g.add(boat); boats.push({ boat, i: boats.length });
      box(boat, .5, .13, .22, mat('#ffffff', 'satin'), 0, .06, 0); const bow = cyl(boat, .127, .127, .13, 3, mat('#ffffff', 'satin'), .285, .06, 0); bow.rotation.y = Math.PI / 2; box(boat, .52, .035, .235, mat(c, 'satin'), 0, .11, 0);
      box(boat, .16, .12, .15, '#f4e8d2', -.12, .19, 0); box(boat, .17, .05, .16, mat('#ffd98a', 'glow'), -.12, .2, 0); box(boat, .19, .025, .18, mat(c, 'satin'), -.12, .26, 0); for (const px of [.06, .17]) box(boat, .09, .09, .13, c, px, .165, 0);
      for (const [px, pz, w] of [[-.09, .3, .075], [-.09, .39, .06], [.1, .2, .065]]) box(g, w, w, w, px > 0 ? c : '#c99a62', px, .17 + w / 2, pz); cyl(g, .008, .01, .26, 5, '#2b3646', .13, .3, .52); add(g, geo('Sphere', .022, 6, 5), mat(LAMP, 'glow'), .13, .44, .52);
      for (const px of [-.42, .42]) { add(g, geo('Sphere', .045, 8, 6), mat(c, 'satin'), px, -.16, .95); cyl(g, .006, .01, .1, 5, '#ffffff', px, -.09, .95); }
      for (const v of [a, b]) { const o = add(city, geo('Ring', .2, .33, 28), mat(c, 'satin'), v.x, LAND + .02, v.z); o.rotation.x = -Math.PI / 2; o.castShadow = false; cyl(city, .33, .34, .06, 28, '#3a4a5c', v.x, LAND - .015, v.z); }
      const l = sign(d.kind === 'night' ? 'any 2 for 1' : d.kind + ' 2:1', c); l.position.set(x + ox * 1.25, .42, z + oz * 1.25); scene.add(l); signs.push(l);
    });
    Object.assign(sun.shadow.camera, { left: -ext.x * 1.3, right: ext.x * 1.3, top: ext.x * 1.2, bottom: -ext.x * 1.2, far: 80 }); sun.shadow.camera.updateProjectionMatrix();
    reaper.visible = false; goal = -1; bits = []; jolt = 0; sync(s); flight = null; if (s.reaper) reaper.position.set(s.tiles[s.reaper.t].x, LAND, s.tiles[s.reaper.t].z); tiles.concat(spots).forEach(t => { t.hop = 0; }); view();
  }
  // Everything beyond the hexagons: beaches, rocks and palms, three islets in the free corners, ships and far hills
  function palm(p, x, y, z, h, lean) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = lean * 2; p.add(g); const a = cyl(g, .016, .024, h * .55, 5, '#a27a4c', .03, h * .26, 0); a.rotation.z = -.22; const b = cyl(g, .012, .016, h * .5, 5, '#b58a58', .11, h * .74, 0); b.rotation.z = -.12;
    for (let i = 0; i < 7; i++) { const f = new T.Group(); f.position.set(.14, h, 0); f.rotation.y = i * .9 + lean; g.add(f); const l = add(f, geo('Cone', .04, .26, 4), i % 2 ? '#3f9444' : '#5cb052', .1, -.02, 0); l.rotation.z = -1.95; l.scale.z = 1.6; } add(g, geo('Icosahedron', .02, 0), '#6d4526', .14, h - .03, .02);
  }
  const rock = (p, x, y, z, r, i) => { const o = add(p, geo('Dodecahedron', r, 0), i % 3 ? '#8b8f92' : '#a39a8b', x, y, z); o.rotation.set(i, i * 2, i * 3); o.scale.y = .7; };
  function surround(s) {
    s.edges.forEach((e, i) => { // shoreline, leaving the ports clear
      if (e.n !== 1 || s.docks.some(d => d.e === i)) return; const a = s.verts[e.a], b = s.verts[e.b], land = s.tiles.find(q => q.e.includes(i)), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, ox = (x - land.x) / .866, oz = (z - land.z) / .866;
      const at = (out, side) => [x + ox * out - oz * side, z + oz * out + ox * side];
      if (i % 3 === 0) { const [u, w] = at(.2, .1); palm(city, u, -.14, w, .42 + i % 4 * .04, i); if (i % 2) { const [u2, w2] = at(.18, -.14); palm(city, u2, -.14, w2, .32, i + 2); } }
      else for (let k = 0; k < 3; k++) { const [u, w] = at(.27 + k % 2 * .07, -.26 + k * .2 + i % 2 * .1); rock(city, u, -.17, w, .05 + (i + k) % 3 * .022, i + k); }
    });
    isles = [[1.1, -.8, 1.05], [-1.14, -.7, 1], [1.1, .8, 1]].map(([x, z, r]) => ({ x: ext.x * x, z: ext.z * z, r }));
    isles.forEach(({ x, z, r }, k) => {
      const g = new T.Group(); g.position.set(x, 0, z); city.add(g); cyl(g, r * .86, r, .16, 11, '#f0d9a0', 0, -.2, 0); cyl(g, r * .55, r * .7, .16, 9, '#6fae5e', -.05, -.08, 0); for (let i = 0; i < 7; i++) rock(g, Math.cos(i * .9 + k) * r * .9, -.16, Math.sin(i * .9 + k) * r * .9, .07 + i % 3 * .035, i);
      if (k === 0) { // lighthouse
        cyl(g, .28, .34, .2, 9, '#8b8f92', 0, .06, 0); for (let i = 0; i < 5; i++) cyl(g, .17 - i * .016, .186 - i * .016, .2, 12, i % 2 ? '#d8324a' : '#fffaf0', 0, .26 + i * .2, 0); cyl(g, .16, .16, .03, 12, '#2b3646', 0, 1.17, 0); cyl(g, .075, .075, .13, 10, mat('#ffe9a8', 'glow'), 0, 1.25, 0); cyl(g, .01, .13, .12, 12, '#d8324a', 0, 1.375, 0);
        box(g, .26, .16, .2, '#fff4e2', -.34, .08, .12); const o = cyl(g, .12, .12, .3, 3, '#b5533a', -.34, .19, .12); o.rotation.set(0, 0, Math.PI / 2); box(g, .05, .06, .01, mat(LAMP, 'glow'), -.34, .08, .225);
      } else if (k === 1) { // pine hill and a waterfall
        cyl(g, .16, .46, .5, 7, '#7d8a86', -.1, .2, -.08); cyl(g, .05, .17, .16, 7, '#f7fbff', -.1, .52, -.08); const w = box(g, .07, .42, .03, mat('#d8f6ff', 'satin'), .1, .16, .2); w.rotation.x = -.5;
        for (let i = 0; i < 9; i++) { const a = i * .75 + .4, q = .5 + i % 2 * .1, h = .2 + i % 3 * .05; cyl(g, .012, .012, .08, 5, '#6d4526', Math.cos(a) * q, .03, Math.sin(a) * q); for (let j = 0; j < 3; j++) cyl(g, .005, .085 - j * .02, h * .5, 6, j % 2 ? '#3c7f49' : '#2f6e40', Math.cos(a) * q, .1 + j * h * .3, Math.sin(a) * q); }
      } else { // beach hut
        for (let i = 0; i < 4; i++) palm(g, Math.cos(i * 1.7) * .42, 0, Math.sin(i * 1.7) * .38, .5 + i % 2 * .12, i * 2); box(g, .3, .03, .26, '#b97d47', 0, .05, .08); for (const a of [-.12, .12]) for (const b of [-.02, .18]) cyl(g, .012, .012, .24, 5, '#7a5230', a, .16, b); cyl(g, .02, .27, .17, 8, '#d9b45f', 0, .36, .08); box(g, .2, .06, .05, '#c8804a', 0, .1, .2);
        for (const [a, b, c] of [[.5, .42, '#d8324a'], [.18, .62, '#2f7fd0']]) { cyl(g, .008, .008, .2, 5, '#ffffff', a, -.02, b); cyl(g, .01, .11, .06, 8, c, a, .09, b); }
      }
    });
    ships = [0, 1, 2].map(k => {
      const g = new T.Group(); city.add(g); const white = mat('#fffaf0', 'satin');
      if (k === 1) { box(g, .95, .16, .26, mat('#b23a3a', 'satin'), 0, .07, 0); const n = cyl(g, .15, .15, .16, 3, mat('#b23a3a', 'satin'), .55, .07, 0); n.rotation.y = Math.PI / 2; box(g, .15, .24, .2, white, -.38, .26, 0); box(g, .155, .04, .16, mat('#17222e', 'satin'), -.375, .31, 0); cyl(g, .03, .035, .12, 8, '#e0a030', -.4, .43, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(g, .14, .07, .2, ['#3d7fb0', '#d98a3a', '#4f9a62', '#cfd6dc'][(i + j) % 4], -.2 + i * .15, .185 + j * .072, 0); }
      else { box(g, .38, .07, .14, white, 0, .04, 0); const n = cyl(g, .081, .081, .07, 3, white, .22, .04, 0); n.rotation.y = Math.PI / 2; cyl(g, .01, .01, .6, 5, '#7a5230', .03, .36, 0); const a = cyl(g, .001, .2, .5, 3, white, -.06, .36, 0); a.scale.z = .12; const b = cyl(g, .001, .12, .38, 3, k ? '#f0a030' : '#e0607a', .13, .3, 0); b.scale.z = .12; }
      return { ship: g, x: ext.x + 2.9 + k * .5, z: ext.z + 2.7 + k * .5, at: k * 2.1 + .3, speed: k === 1 ? .012 : .02 };
    });
    ships.forEach(({ ship, x, z, at }) => { ship.position.set(Math.cos(at) * x, -.18, Math.sin(at) * z); });
    for (let i = 0; i < 9; i++) { const a = i * .7 + .35, q = ext.x + 60 + i % 3 * 14, h = 5 + i % 4 * 2; for (let k = 0; k < 3; k++) cyl(city, .3, h * (1 - k * .22), h * (.75 - k * .15), 7, ['#2c6272', '#336d7b', '#28596a'][k], Math.cos(a) * q + (k - 1) * h * .9, h * .3 - .3, Math.sin(a) * q + k % 2 * h * .5); }
  }
  function road(g, e, p) {
    if (p === null || p < 0) return null;
    const hue = mat(COLORS[state.players[p].color], 'satin'); box(g, .7, .08, .27, '#1a2432', 0, .02, 0); box(g, .68, .08, .22, hue, 0, .075, 0); for (const z of [-.1, .1]) box(g, .68, .03, .025, hue, 0, .125, z); for (const x of [-.24, -.08, .08, .24]) box(g, .08, .008, .02, '#14202e', x, .118, 0);
    for (const [x, z] of [[-.17, -.125], [.17, .125]]) { box(g, .012, .2, .012, '#2b3646', x, .2, z); box(g, .012, .012, .05, '#2b3646', x, .3, z * .85); box(g, .025, .012, .025, mat(LAMP, 'glow'), x, .29, z * .7); }
    const car = new T.Group(), body = mat(['#f4f1ea', '#2f3b4c', '#9fb4c4'][e.a % 3], 'satin'); g.add(car); box(car, .11, .03, .052, body, 0, .03, 0); box(car, .058, .025, .044, mat('#17222e', 'satin'), -.006, .055, 0); box(car, .006, .012, .04, mat(LAMP, 'glow'), .056, .03, 0); for (const x of [-.034, .034]) box(car, .024, .02, .058, '#14181d', x, .014, 0);
    car.traverse(o => { o.castShadow = false; }); return { car, at: (e.a * .37) % 1, way: e.b % 2 ? 1 : -1 };
  }
  function sync(s) {
    state = s; const veil = hidden(s), wave = s.tiles.filter((t, i) => tiles[i].sig !== (veil ? '?' : t.res + t.n)).length > 4;
    s.tiles.forEach((t, i) => {
      const v = tiles[i], sig = veil ? '?' : t.res + t.n; if (v.sig === sig) return;
      v.sig = sig; v.hop = wave ? 1 + Math.hypot(t.x, t.z) * .14 : 1; v.n.look = label(veil ? 0 : t.n); v.d.clear(); v.own = []; stale = true;
      const dye = (from, to, fin = 'matte') => { const m = { col: lin(from), fin: FIN[fin] }; v.own.push({ m, from: lin(from), to: lin(to) }); return m; };
      v.top.look = veil ? mat('#46607a') : dye(TINT[t.res], DEAD[t.res]); if (!veil) v.top.look.fin = ground0[t.res]; v.pose = veil ? null : props[t.res](v.d, dye); wither(v);
    });
    s.verts.forEach((x, i) => { const v = spots[i], sig = x.b ? x.b.p + '/' + x.b.lvl : ''; if (v.sig !== sig) { v.falls = !v.sig; v.tall = true; v.sig = sig; v.hop = 1; stale = true; v.g.clear(); if (x.b) { const h = new T.Group(); h.scale.set(1.3, 1, 1.3); v.g.add(h); building(h, x.b.lvl, s.players[x.b.p].color); } } });
    s.edges.forEach((e, i) => { const v = spots[s.verts.length + i], sig = '' + e.p; if (v.sig !== sig) { v.sig = sig; v.hop = 1; stale = true; v.g.clear(); v.car = road(v.g, e, e.p); } });
    if (s.reaper) { const t = s.tiles[s.reaper.t], c = COLORS[s.players[s.reaper.p].color]; if (!reaper.visible) { stale = reaper.visible = true; reaper.position.set(t.x, 5, t.z); } if (goal !== s.reaper.t) { goal = s.reaper.t; const { x, y, z } = reaper.position; flight = { x, y, z, k: 0 }; } robe.col.copy(lin(c)); trim.col.copy(robe.col).multiplyScalar(.3); halo.col.copy(robe.col); }
    const d = JSON.stringify(s.dice); if (d !== lastDice) { lastDice = d; spin = calm ? 0 : 1; }
    if (s.dice && !spin) settle(); stir();
  }
  function wither(v) { if (!v.pose) return; v.own.forEach(o => o.m.col.copy(o.from).lerp(o.to, v.k)); v.pose(v.k, v.t); }
  const stir = () => { pending = true; wake = performance.now() + 250; gl.shadowMap.needsUpdate = true; }; // something changed: draw at full speed for a moment
  const settle = () => dice.forEach((o, i) => { const [x, z] = up[state.dice[i]]; o.rotation.set(x, 0, z); o.position.y = .12; });
  const pay = (list, wait) => { list.forEach(i => { tiles[i].hop = 1 + (calm ? 0 : wait * 1.7); }); stir(); };
  const where = i => { const t = state.tiles[i]; pv.set(t.x, LAND + .2, t.z).project(cam); return [(pv.x + 1) / 2 * innerWidth, (1 - pv.y) / 2 * innerHeight]; };

  // Glowing markers on the spots that fit
  let markers = null; const beam = new T.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: .95, toneMapped: false }), WHITE = new T.Color('#ffffff'), HOT = lin('#ffa000'), pin = new T.Object3D();
  function place(k, i) { if (k === 'v') return [state.verts[i].x, LAND + .06, state.verts[i].z]; if (k === 't') return [state.tiles[i].x, LAND + .05, state.tiles[i].z]; const p = spots[state.verts.length + i].g.position; return [p.x, LAND + .1, p.z]; }
  function mark(k, list, picked = -1) {
    kind = k; marks = list; hot = -1; chosen = picked; if (markers) { scene.remove(markers); markers.dispose(); markers = null; }
    if (list.length) { markers = new T.InstancedMesh((k === 'v' ? geo('Ring', .14, .23, 32) : k === 'e' ? geo('Box', 1, 1, 1) : geo('Ring', .78, .9, 6)).g, beam, list.length); markers.instanceColor = new T.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); markers.frustumCulled = false; markers.renderOrder = 5; scene.add(markers); }
    stir();
  }
  function pulse(t) {
    marks.forEach((i, j) => {
      const on = i === hot || i === chosen, z = on ? 1.2 : calm ? 1 : 1 + Math.sin(t * 5) * .06; pin.position.set(...place(kind, i)); pin.rotation.set(0, 0, 0); pin.scale.setScalar(z);
      if (kind === 'e') { pin.rotation.y = spots[state.verts.length + i].g.rotation.y; pin.scale.set(.5 * z, .05, .12 * z); } else { pin.rotation.x = -Math.PI / 2; if (kind === 't') pin.rotation.z = Math.PI / 6; }
      pin.updateMatrix(); markers.setMatrixAt(j, pin.matrix); markers.setColorAt(j, on ? HOT : WHITE);
    });
    markers.instanceMatrix.needsUpdate = markers.instanceColor.needsUpdate = true;
  }
  const pv = new T.Vector3(), ray = new T.Raycaster(), flat = new T.Plane(new T.Vector3(0, 1, 0), -LAND);
  function ground(x, y) { ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam); return ray.ray.intersectPlane(flat, pv); }
  function tileAt(x, y) { const p = ground(x, y); if (!p || !state) return -1; let b = -1, d = .92; state.tiles.forEach((t, i) => { const e = Math.hypot(t.x - p.x, t.z - p.z); if (e < d) { d = e; b = i; } }); return b; }
  function near(x, y) { // nearest marker on screen, so small spots are easy to hit
    if (kind === 't') { const t = tileAt(x, y); return marks.includes(t) ? t : -1; }
    let b = -1, d = 30; marks.forEach(i => { pv.set(...place(kind, i)).project(cam); const e = Math.hypot((pv.x + 1) / 2 * innerWidth - x, (1 - pv.y) / 2 * innerHeight - y); if (e < d) { d = e; b = i; } }); return b;
  }
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = e.isPrimary && !e.button ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7 && marks.length) onPick(near(e.clientX, e.clientY)); down = null; });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons && state) { hot = near(e.clientX, e.clientY); canvas.style.cursor = hot >= 0 ? 'pointer' : ''; onHover(tileAt(e.clientX, e.clientY), e.clientX, e.clientY); } });
  canvas.addEventListener('pointerleave', () => onHover(-1));

  function size() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  // Frames the city as large as it goes between the score bar and the control panel.
  // On a tall screen the city is viewed from its end, so its long side runs up the screen.
  // Both directions are tried and the one that shows the city larger wins.
  let touched = false; orbit.addEventListener('start', () => { touched = true; });
  function fit(tall, w, h, top, bottom, left) {
    const dir = new T.Vector3(tall ? 1 : 0, 1.9, tall ? 0 : 1).normalize(), aim = new T.Vector3(), room = h - top - bottom;
    const pts = state.verts.flatMap(v => [new T.Vector3(v.x + Math.sign(v.x) * .9, 0, v.z + Math.sign(v.z) * .9), new T.Vector3(v.x, .7, v.z)]);
    const bounds = d => { cam.position.copy(dir).multiplyScalar(d).add(aim); cam.lookAt(aim); cam.updateMatrixWorld(); const b = [1e9, -1e9, 1e9, -1e9]; for (const p of pts) { pv.copy(p).project(cam); const x = (pv.x + 1) / 2 * w, y = (1 - pv.y) / 2 * h; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); } return b; };
    let d = 40;
    for (let k = 0; k < 5; k++) {
      let lo = 9, hi = 260; for (let i = 0; i < 18; i++) { d = (lo + hi) / 2; const b = bounds(d); if (b[1] - b[0] > w - left - 24 || b[3] - b[2] > room - 12) lo = d; else hi = d; }
      const b = bounds(d), off = (b[2] + b[3]) / 2 - (top + h - bottom) / 2; aim[tall ? 'x' : 'z'] += off * 2 * d * Math.tan(cam.fov * Math.PI / 360) / h / dir.y;
    }
    return { d, aim, dir, tall };
  }
  function view() {
    const w = innerWidth, h = innerHeight, { top, bottom, left } = insets(); touched = false;
    cam.setViewOffset(w, h, -left / 2, (bottom - top) / 2, w, h); if (!state) { cam.position.set(0, 30, 18); orbit.target.set(0, 0, 0); orbit.update(); return; }
    const a = fit(false, w, h, top, bottom, left), b = fit(true, w, h, top, bottom, left), { d, aim, dir, tall } = b.d < a.d * .97 ? b : a;
    orbit.maxDistance = d * 1.5; cam.position.copy(dir).multiplyScalar(d).add(aim); orbit.target.copy(aim); orbit.update();
    tiles.forEach(t => { t.face.rotation.y = tall ? Math.PI / 2 : 0; }); turn = tall ? Math.PI / 2 : 0;
    const [x, z] = tall ? [-ext.x * .84, ext.z * .9] : [-ext.x * .97, ext.z * .72]; dice.forEach((o, i) => { o.position.x = x + (tall ? 0 : i * 1); o.position.z = z - (tall ? i * 1 : 0); }); tiles.forEach(t => { t.turned = true; }); stir();
  }
  addEventListener('resize', () => { size(); view(); stir(); }); size(); view();

  // Full speed (60) while something moves, 30 for idle life such as waves and animals, and nothing at all
  // while the player is in another window, until the game itself changes.
  orbit.addEventListener('change', () => { wake = Math.max(wake, performance.now() + 250); });
  addEventListener('blur', () => { away = true; }); for (const e of ['focus', 'pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => { away = false; });
  let last = 0, t = 0, lastHot = -1, odd = false, settled = true;
  (function frame(now = performance.now()) {
    requestAnimationFrame(frame); const awake = pending || now < wake; // pending: a change not yet fully drawn, however slow the browser is
    if (!awake && (away || calm && hot === lastHot) || now - last < (awake ? 1000 / 60 : 1000 / 30) - 3) return;
    const dt = Math.min((now - last) / 1000, .05); last = now; t += dt; lastHot = hot; pending = false;
    if (state) {
      let moving = false; const dirty = new Set();
      for (const v of tiles) if (v.hop > 0) { v.hop = Math.max(0, v.hop - dt * 1.7); v.g.position.y = calm ? 0 : Math.sin(Math.min(1, v.hop) * Math.PI) * .25; dirty.add(v.g); moving = true; }
      const here = state.reaper && !flight;
      tiles.forEach((v, i) => {
        const to = here && state.reaper.t === i ? 1 : 0, was = v.k; v.k = calm ? to : v.k < to ? Math.min(to, v.k + dt / 2.2) : Math.max(to, v.k - dt / 1.4);
        if (v.turned) { v.turned = false; dirty.add(v.g); }
        if (v.k !== was) { wither(v); dirty.add(v.g); moving = true; } else if (!calm && v.k < 1 && v.pose && !v.sig.startsWith('crystals')) { v.t += dt; v.pose(v.k, v.t); dirty.add(v.d); }
      });
      for (const v of spots) if (v.hop > 0) {
        const was = v.hop; v.hop = calm ? 0 : Math.max(0, v.hop - dt * (v.tall ? 1.6 : 2.5)); const k = 1 - v.hop, p = v.g.position, z = v.g.scale;
        if (!v.tall) z.y = Math.max(.01, 1 - v.hop * v.hop);
        else if (v.falls) { // a new house drops in, lands with dust and settles
          const f = Math.min(1, k / .45), q = Math.max(0, (k - .45) / .55), w = Math.sin(q * Math.PI * 2) * (1 - q) * .3; p.y = LAND + 1.5 * (1 - f * f); z.set(1 + w * .5, 1 - w, 1 + w * .5); if (was > .55 && v.hop <= .55) puff(p.x, LAND + .05, p.z, ['#e8dcc4', '#cbbd9f'], 12, 1.1, .8);
        } else { const q = k - 1; z.set(1, .5 + .5 * (1 + 2.7 * q * q * q + 1.7 * q * q), 1); if (was === 1) puff(p.x, LAND + .05, p.z, ['#e8dcc4', '#cbbd9f'], 14, 1.2, .9); } // taller towers push up past their height and settle
        dirty.add(v.g); moving = true;
      }
      if (spin > 0) { spin = Math.max(0, spin - dt * 1.3); dice.forEach((o, i) => { const [x, z] = up[state.dice[i]]; o.rotation.set(x + spin * spin * (9 + i * 3), 0, z + spin * spin * (11 - i * 4)); o.position.y = .12 + Math.abs(Math.sin(spin * 9)) * spin * 2.2; }); if (!spin) settle(); moving = true; }
      if (state.reaper) { const q = state.tiles[state.reaper.t];
        if (flight) { // rises, glides over, hangs, then slams down
          const f = flight, k = f.k = calm ? 1 : Math.min(1, f.k + dt / .95), g = Math.min(1, k / .7), e = g * g * (3 - 2 * g), d = Math.max(0, (k - .7) / .3); reaper.position.set(f.x + (q.x - f.x) * e, d ? LAND + 2.6 * (1 - d * d) : f.y + (LAND + 2.6 - f.y) * Math.sin(g * Math.PI / 2), f.z + (q.z - f.z) * e); moving = true;
          if (k === 1) { flight = null; if (!calm) jolt = 1; puff(q.x, LAND + .1, q.z, [COLORS[state.players[state.reaper.p].color], '#2a2430', '#6b6470'], 22, 2.2, 1.8); }
        }
         const b = reaper.getObjectByName('body'); b.scale.setScalar(.88); b.position.x = turn ? -.36 : 0; b.position.z = turn ? 0 : -.36; b.rotation.y = turn; if (!calm) { b.position.y = Math.sin(t * 1.8) * .05; b.rotation.y = turn + Math.sin(t * .7) * .25; } dirty.add(reaper); }
      if (!calm) for (const v of spots) if (v.car && v.hop <= 0) { const { car, at, way } = v.car, u = (t * .09 + at) % 1; car.position.set((u - .5) * .6 * way, .115, way * .05); car.rotation.y = way > 0 ? 0 : Math.PI; car.scale.setScalar(Math.max(.001, Math.min(1, Math.sin(u * Math.PI) * 5))); dirty.add(car); }
      if (!calm) ships.forEach(({ ship, x, z, at, speed }) => { const w = at + t * speed; ship.position.set(Math.cos(w) * x, -.18 + Math.sin(t + at) * .02, Math.sin(w) * z); ship.rotation.y = -Math.atan2(Math.cos(w) * z, -Math.sin(w) * x); ship.rotation.x = Math.sin(t * .9 + at) * .04; dirty.add(ship); });
      if (!calm) boats.forEach(({ boat, i }) => { boat.position.y = -.14 + Math.sin(t * 1.3 + i) * .02; boat.rotation.x = Math.sin(t * 1.1 + i * 2) * .06; dirty.add(boat); });
      if (bits.length || dust.count) { drift(dt); wake = now + 250; pending = true; } if (jolt > 0) { jolt = Math.max(0, jolt - dt * 2.8); moving = true; }
      if (moving) { pending = true; wake = now + 250; settled = false; if (odd = !odd) gl.shadowMap.needsUpdate = true; } else if (!settled) { settled = true; gl.shadowMap.needsUpdate = true; }
      if (stale) collect(); else dirty.forEach(flush);
      if (markers) pulse(t);
    }
    sea.material.uniforms.t.value = calm ? 0 : t; orbit.update(); const sway = Math.sin(t * 75) * jolt * jolt * .12; cam.position.y += sway; gl.render(scene, cam); cam.position.y -= sway;
  })();
  return { reset, sync, mark, pay, where, cheer, view, refit() { if (!touched) view(); }, focus(i) { hot = i; stir(); } };
}
