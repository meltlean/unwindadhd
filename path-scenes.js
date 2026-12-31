/* The three path pictures (Home, Explore and the matching path pages): small, local movement over a picture that never moves.
   assets/garden/motion-*.webp says what may move: red is water, green is how far a leaf can sway (nothing at the stem),
   blue is where low mist may drift. Moon, mountains, stones, lilies and lily pads are outside the maps, so they can't move.
   One painter serves every picture. It works only while a picture is on screen, and never in Still mode.
   The small cards keep their own settled movement. A picture that fills a whole page (.f-world) adds two things of its own:
   a stream that flows, and the painted lights glowing and fading. */
window.UnwindPaths = (function () {
  'use strict';
  /* A small picture hides small movements, so little cards move a touch further and quicker than a full page (leaves more than water). */
  const SMALL = 760, FURTHER = 1.8, QUICKER = 1.35;
  /* water: far edge and depth in picture pixels, reach, speed. sway: sideways, up and down, speed, how late the tip follows. */
  const SCENES = {
    'quiet-the-noise': { water: [522, 125, 5, .75], sway: [5, 7, 1.05, .004], flutter: 3.2, mist: [.78, .95, .84, .16] },   // small leaves flutter, ferns nod
    'find-your-flow': { water: [560, 464, 9, 1], sway: [11, 2, .72, .011], flutter: 1.6, mist: [.74, .90, .90, .26] },        // willow strands swing from the branch
    'drift-off': { water: [505, 519, 8, .6], sway: [4, 6, .5, .003], flutter: .8, mist: [.70, .62, .88, .20] }                // broad leaves, slow and heavy
  };
  /* Whole-page worlds only. lights: where a warm light is already painted (x, y), how far its glow reaches, how strongly it fades.
     stream: the middle of the river at each height (y, x), traced from the picture, so ripples follow its bends down to us. */
  const WORLDS = {
    'quiet-the-noise': { lights: [[155, 318, 46, .7], [185, 426, 26, .6], [1389, 332, 30, .7], [1442, 348, 32, .7], [1458, 378, 34, .7]] },
    'find-your-flow': {
      map: 'world-find-your-flow', speed: 1.1,
      stream: [[505, 975], [518, 945], [526, 975], [536, 1060], [548, 1118], [558, 1118], [568, 1055], [582, 985], [602, 902], [628, 815], [665, 765], [720, 800], [800, 860], [900, 880], [1024, 890]],
      lights: [[221, 357, 48, .7], [409, 422, 40, .7], [443, 449, 24, .7], [574, 508, 42, .7], [1045, 459, 28, .7], [1265, 505, 54, .7]]
    },
    'drift-off': { lights: [[202, 691, 58, .3], [424, 757, 64, .3], [261, 843, 78, .3]] }                       // the glowing hearts of the lilies
  };
  const VERTEX = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FRAGMENT = `
    precision highp float;
    varying vec2 uv; uniform sampler2D scene, map; uniform float t, flutter, glow; uniform vec4 water, sway, mist;
    const vec2 SIZE = vec2(1536., 1024.);
    #ifdef STREAM
    uniform float current_speed; varying vec3 lane;   // the middle of the river here, how large a ripple looks here, how far downstream we are
    #endif
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec3 m = texture2D(map, uv).rgb; vec2 px = uv * SIZE;
      if (max(m.r, max(m.g, m.b)) < .03) { gl_FragColor = vec4(0.); return; }
      vec3 c; float a;
      #ifdef STREAM
      if (m.r >= .03 && m.r >= m.g) {
        vec2 q = vec2((px.x - lane.x) / lane.y, lane.z - t * current_speed);                         // everything on the water travels downstream together
        float broad = noise(q * vec2(.42, .7)), fine = noise(q * vec2(.72, 1.7) + vec2(7., 3.)), small = noise(q * vec2(1.5, 3.1) + 21.);
        float reach = min(lane.y * .30, water.z * 1.25) * m.r;
        c = texture2D(scene, uv + vec2(broad + fine * .7 - .85, (fine - .5) * .45) * reach / SIZE).rgb;
        float lit = smoothstep(.16, .6, max(c.r, max(c.g, c.b)));
        float crest = smoothstep(.48, .80, broad * .3 + fine * .45 + small * .25);
        c *= 1. + m.r * (lit * (crest * .46 - .12) + (broad - .5) * .10);
        c += m.r * crest * .045 * vec3(.62, 1., .98);
        a = smoothstep(.03, .4, m.r);
      } else
      #endif
      if (m.r >= .03 && m.r >= m.g) {
        float near = clamp((px.y - water.x) / water.y, 0., 1.), s = t * water.w;   // ripples widen as they come nearer
        float y = pow(near, .72) * 40.;
        float wander = noise(vec2(px.x * .008 + s * .2, y * .3 - s * .4)) * 3.6;
        float w = sin(y * 1.9 - s * 1.5 + wander) * .6 + sin(y * .85 - s * .95 + px.x * .01) * .6;
        float reach = water.z * mix(.35, 1., near) * m.r;
        c = texture2D(scene, uv + vec2(w * reach, cos(y * 1.3 - s * 1.1 + wander) * reach * .3) / SIZE).rgb;
        float lit = smoothstep(.18, .6, max(c.r, max(c.g, c.b)));                    // only reflections brighten and dim, slowly
        c *= 1. + lit * glow * m.r * sin(y * .8 - s * 1.1 + noise(vec2(px.x * .007, s * .2)) * 5.);
        a = smoothstep(.03, .4, m.r);
      } else if (m.g >= .03) {
        float ph = px.x * .0045 + px.y * sway.w, s = t * sway.z;
        float gust = .7 + .3 * sin(t * .31 + px.x * .002);                           // the breeze comes and goes
        vec2 d = vec2(sin(s - ph) + .3 * sin(s * 1.7 - ph * 1.6), sin(s * .9 - ph + 1.1)) * sway.xy * gust;
        d += (vec2(noise(px * .012 + t * .5), noise(px * .012 + 40. - t * .45)) - .5) * 2. * flutter;
        c = texture2D(scene, uv + d * m.g / SIZE).rgb;
        a = smoothstep(.03, .12, m.g);
      } else {
        float n = noise(vec2(px.x * .006 - t * .07, px.y * .018 + t * .02)) * .65 + noise(vec2(px.x * .013 - t * .11, px.y * .03)) * .35;
        c = mist.rgb; a = mist.a * m.b * smoothstep(.25, .8, n);
      }
      gl_FragColor = vec4(min(c, 1.) * a, a);
    }`;

  /* Each strip of the page-wide picture knows its place along the river. */
  const STREAM_VERTEX = 'attribute vec2 p;attribute vec3 along;varying vec2 uv;varying vec3 lane;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);lane=along;gl_Position=vec4(p,0.,1.);}';
  function river(stream) {
    const rows = [], N = 256, first = stream[0][0], span = 1024 - first;
    const middle = y => {
      if (y <= first) return stream[0][1];
      let i = 0; while (i < stream.length - 2 && stream[i + 1][0] < y) i++;
      const P = n => stream[Math.max(0, Math.min(stream.length - 1, n))], slope = n => (P(n + 1)[1] - P(n - 1)[1]) / (P(n + 1)[0] - P(n - 1)[0]);
      const [y0, x0] = P(i), [y1, x1] = P(i + 1), h = y1 - y0, u = (y - y0) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * x0 + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * x1 + (u3 - u2) * h * slope(i + 1);
    };
    let along = 0, was = middle(0);
    for (let r = 0; r <= N; r++) {
      const y = 1024 * r / N, x = middle(y), size = 9 + 66 * Math.max(0, (y - first) / span);
      if (y > first) along += Math.hypot(x - was, 1024 / N * 3) / size;   // water lies flat, so a little height is a lot of distance
      was = x;
      [-1, 1].forEach(side => rows.push(side, 1 - 2 * r / N, x, size, along));
    }
    return new Float32Array(rows);
  }
  /* One painted light: a soft glow when it is bright, and the painted spot sinking toward its surroundings when it is dim. */
  const LIGHT = `
    precision highp float;
    varying vec2 uv; uniform sampler2D scene; uniform vec4 light; uniform float level;
    const vec2 SIZE = vec2(1536., 1024.);
    void main(){
      vec2 away = uv * SIZE - light.xy; float d = length(away) / light.z;
      if (d > 1.) { gl_FragColor = vec4(0.); return; }
      vec3 here = texture2D(scene, uv).rgb, around = (texture2D(scene, (light.xy + vec2(light.z, 0.)) / SIZE).rgb + texture2D(scene, (light.xy - vec2(light.z, 0.)) / SIZE).rgb) * .5;
      float edge = 1. - smoothstep(.6, 1., d);
      float dim = clamp((here.r - around.r) * 2.6, 0., 1.) * (1. - level) * light.w * edge;   // whatever is brighter than its surroundings, evenly
      float glow = level * edge * (exp(-d * d * 9.) * .42 + exp(-d * d * 60.) * .38);
      gl_FragColor = vec4(around * dim * (1. - glow) + vec3(1., .84, .52) * glow, 1. - (1. - dim) * (1. - glow));
    }`;

  const RATIO = 1536 / 1024, WIDTHS = [512, 768, 1152, 1536];
  const places = new Map();   // picture box -> { name, canvas, out, onScreen, clock, crop }
  const textures = {};        // scene name -> its picture and map, once both have arrived
  const missed = {};          // scene name -> how often its map failed to arrive
  let gl = null, card = null, stream = null, glow = null, wanted = false, broken = false, lost = false, simple = false, frame = 0, last = 0;

  function start() {
    const canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) { simple = true; return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; halt(); showing(false); });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; Object.keys(textures).forEach(k => delete textures[k]); build(); update(); });
    build();
  }
  function make(vertex, fragment, names, data, stride) {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); });
    gl.bindAttribLocation(program, 0, 'p'); gl.bindAttribLocation(program, 1, 'along');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Path scenes: ' + gl.getProgramInfoLog(program));
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.useProgram(program);
    const at = {}; names.forEach(n => { at[n] = gl.getUniformLocation(program, n); });
    gl.uniform1i(at.scene, 0); if (at.map) gl.uniform1i(at.map, 1);
    return { program, at, buffer, stride, count: data.length / stride };
  }
  function use(kind) {
    gl.useProgram(kind.program); gl.bindBuffer(gl.ARRAY_BUFFER, kind.buffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, kind.stride * 4, 0);
    if (kind.stride > 2) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, kind.stride * 4, 8); } else gl.disableVertexAttribArray(1);
  }
  const PARTS = ['t', 'flutter', 'glow', 'water', 'sway', 'mist', 'scene', 'map'], WHOLE = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  function build() { card = make(VERTEX, FRAGMENT, PARTS, WHOLE, 2); stream = glow = null; }
  /* The worlds' own painters are made the first time a world is opened. */
  function buildWorlds() {
    stream = make(STREAM_VERTEX, '#define STREAM\n' + FRAGMENT, [...PARTS, 'current_speed'], river(WORLDS['find-your-flow'].stream), 5);
    glow = make(VERTEX, LIGHT, ['scene', 'light', 'level'], WHOLE, 2);
  }
  /* Each light keeps its own slow time, so no two brighten together. Always between dim and bright; never a blink. */
  const level = (n, t) => { const k = .5 + .26 * Math.sin(t * (.83 + n * .137) + n * 2.4) + .24 * Math.sin(t * (.47 + n * .091) + n * 4.1); return k * k * (3 - 2 * k); };
  function texture(image) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return made;
  }
  const arrived = image => image.complete && image.naturalWidth ? Promise.resolve(image) : new Promise((ok, no) => { image.addEventListener('load', () => ok(image), { once: true }); image.addEventListener('error', () => no(new Error('Path scenes: could not load ' + image.src)), { once: true }); });
  function prepare(place) {
    if (textures[place.key] || missed[place.key] > 3) return;
    const waiting = textures[place.key] = { ready: false }, map = new Image();
    map.src = 'assets/garden/' + (place.world?.map || 'motion-' + place.name) + '.webp';
    Promise.all([arrived(place.image), arrived(map)]).then(([picture, areas]) => {
      if (lost || textures[place.key] !== waiting) return;
      if (simple) { waiting.scene = picture; waiting.mask = waterOnly(areas); } else { waiting.scene = texture(picture); waiting.map = texture(areas); }
      waiting.ready = true;
    }).catch(err => {
      /* A dropped connection costs this one picture its movement for a moment. The others carry on, and it tries again. */
      if (textures[place.key] === waiting) delete textures[place.key];
      missed[place.key] = (missed[place.key] || 0) + 1;
      console.warn(err);
      if (missed[place.key] < 4) setTimeout(update, 2500 * missed[place.key]);
    });
  }
  /* If anything goes wrong, the pictures simply stay still. */
  function stop(err) { broken = true; halt(); showing(false); console.warn(err); }
  const showing = on => places.forEach(p => p.canvas.classList.toggle('p-moving', on && !!textures[p.key]?.ready));

  /* How wide the whole picture is on screen, and which part of its width the frame shows (start, share). */
  function measure(p) {
    const w = p.box.clientWidth, h = p.box.clientHeight;
    if (p.w === w && p.h === h) return;
    p.w = w; p.h = h; p.shown = Math.max(w, h * RATIO);
    const share = Math.min(1, w / p.shown), from = parseFloat(getComputedStyle(p.canvas).objectPosition) / 100;
    p.crop = [(1 - share) * (Number.isFinite(from) ? from : .5), share];
  }

  /* For a browser without WebGL: the water still ripples, the leaves stay still. */
  function waterOnly(areas) {
    const c = document.createElement('canvas'); c.width = areas.naturalWidth; c.height = areas.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(areas, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = d.data[i] > 8 ? Math.min(255, d.data[i] * 2) : 0;
    x.putImageData(d, 0, 0); return c;
  }
  function ripple(p, pair, water, w, h, further) {
    const out = p.out, k = w / 1536, t = p.clock * water[3], row = Math.max(2, Math.round(3 * k));
    out.globalCompositeOperation = 'source-over'; out.clearRect(0, 0, w, h);
    for (let y = Math.floor(water[0] * k); y < Math.min(h, (water[0] + water[1]) * k); y += row) {
      const near = (y / k - water[0]) / water[1], a = Math.pow(near, .72) * 40;
      const move = (Math.sin(a * 1.9 - t * 1.5) * .6 + Math.sin(a * .85 - t * .95) * .6) * water[2] * further * (.35 + .65 * near) * k;
      out.drawImage(pair.scene, 0, y / k, 1536, row / k, move, y, w, row);
    }
    out.globalCompositeOperation = 'destination-in'; out.drawImage(pair.mask, 0, 0, w, h);
  }

  /* Each light touches only its own small square of the picture. */
  function lights(p, w, h, x, wide) {
    const k = w / 1536; use(glow); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p.world.lights.forEach(([lx, ly, r, fade], n) => {
      const from = Math.max(x, Math.floor((lx - r) * k)), to = Math.min(x + wide, Math.ceil((lx + r) * k)); if (to <= from) return;
      gl.scissor(from, Math.max(0, Math.floor(h - (ly + r) * k)), to - from, Math.ceil(2 * r * k));
      gl.uniform4f(glow.at.light, lx, ly, r, fade); gl.uniform1f(glow.at.level, level(n, p.clock));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.disable(gl.BLEND);
  }
  function glimmer(p, w) {
    const k = w / 1536, out = p.out; out.globalCompositeOperation = 'source-over';
    p.world.lights.forEach(([lx, ly, r], n) => {
      const g = out.createRadialGradient(lx * k, ly * k, 0, lx * k, ly * k, r * k); g.addColorStop(0, 'rgba(255,214,133,.8)'); g.addColorStop(.3, 'rgba(255,214,133,.25)'); g.addColorStop(1, 'rgba(255,214,133,0)');
      out.globalAlpha = level(n, p.clock); out.fillStyle = g; out.fillRect((lx - r) * k, (ly - r) * k, 2 * r * k, 2 * r * k);
    });
    out.globalAlpha = 1;
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < 30) return;   // about 30 pictures a second, also when a phone is saving power
    const passed = Math.min(now - last, 100) / 1000; last = now;   // picks up where it paused, without a jump
    const live = [...places.values()].filter(p => p.onScreen && textures[p.key]?.ready);
    if (!live.length) return;
    live.forEach(measure);
    const needed = Math.max(...live.map(p => p.shown)) * Math.min(devicePixelRatio || 1, 2);
    const w = WIDTHS.find(n => n >= needed) || 1536, h = w / RATIO;
    if (!simple && gl.canvas.width !== w) { gl.canvas.width = w; gl.canvas.height = h; gl.viewport(0, 0, w, h); }
    live.forEach(p => {
      const s = SCENES[p.name], pair = textures[p.key], small = Math.min(Math.max((SMALL / p.shown - 1) / (FURTHER - 1), 0), 1), further = 1 + small * (FURTHER - 1), wetter = 1 + small * .35;
      p.clock = (p.clock + passed * (1 + small * (QUICKER - 1))) % 3600;
      if (p.canvas.width !== w) { p.canvas.width = w; p.canvas.height = h; }
      if (simple) { ripple(p, pair, s.water, w, h, wetter); if (p.world) glimmer(p, w); p.canvas.classList.add('p-moving'); return; }
      if (p.world && !glow) buildWorlds();
      const kind = p.world?.stream ? stream : card, at = kind.at; use(kind);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pair.scene);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pair.map);
      gl.uniform1f(at.t, p.clock); if (kind === stream) gl.uniform1f(at.current_speed, p.world.speed); gl.uniform1f(at.flutter, s.flutter * further); gl.uniform1f(at.glow, .2 * wetter);
      gl.uniform4f(at.water, s.water[0], s.water[1], s.water[2] * wetter, s.water[3]); gl.uniform4f(at.sway, s.sway[0] * further, s.sway[1] * further, s.sway[2], s.sway[3]); gl.uniform4fv(at.mist, s.mist);
      /* Only the part inside the frame is drawn: a phone shows about a third of the Focus picture. */
      const x = Math.floor(p.crop[0] * w), wide = Math.min(Math.ceil(p.crop[1] * w) + 2, w - x);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, 0, wide, h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, kind.count);
      if (p.world) lights(p, w, h, x, wide);
      p.out.clearRect(0, 0, w, h);
      p.out.drawImage(gl.canvas, x, 0, wide, h, x, 0, wide, h);
      p.canvas.classList.add('p-moving');
    });
  }
  function halt() { if (frame) { cancelAnimationFrame(frame); frame = 0; } }
  function update() {
    const seen = [...places.values()].filter(p => p.onScreen);
    if (!wanted || broken || lost || !seen.length) return halt();
    try { if (!gl && !simple) start(); seen.forEach(prepare); } catch (err) { return stop(err); }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  }
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(list => { list.forEach(e => { const p = places.get(e.target); if (p) p.onScreen = e.isIntersecting; }); update(); }) : null;

  /* Finds path pictures that have just been added to the page, and forgets any that are gone. */
  function refresh() {
    places.forEach((p, box) => { if (!box.isConnected) { watcher?.unobserve(box); places.delete(box); } });
    document.querySelectorAll('[data-scene]').forEach(box => {
      if (places.has(box) || !SCENES[box.dataset.scene]) return;
      const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
      const world = box.closest('.f-world') ? WORLDS[box.dataset.scene] : null;
      places.set(box, { box, world, key: world?.map || box.dataset.scene, name: box.dataset.scene, image: box.querySelector('img'), canvas, out: canvas.getContext('2d'), onScreen: false, clock: 0, crop: [0, 1] });
      watcher?.observe(box);
    });
    update();
  }
  refresh();
  return { refresh, move(on) { wanted = on; update(); }, get moving() { return !!frame; } };
})();
