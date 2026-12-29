/* The three path pictures (Home, Explore and the matching path pages): small, local movement over a picture that never moves.
   assets/garden/motion-*.webp says what may move: red is water, green is how far a leaf can sway (nothing at the stem),
   blue is where low mist may drift. Moon, mountains, stones, lilies and lily pads are outside the maps, so they can't move.
   One painter serves every picture. It works only while a picture is on screen, and never in Still mode. */
window.UnwindPaths = (function () {
  'use strict';
  /* water: far edge and depth in picture pixels, reach, speed. sway: sideways, up and down, speed, how late the tip follows. */
  const SCENES = {
    'quiet-the-noise': { water: [522, 125, 5, .75], sway: [5, 7, 1.05, .004], flutter: 3.2, mist: [.78, .95, .84, .16] },   // small leaves flutter, ferns nod
    'find-your-flow': { water: [560, 464, 9, 1], sway: [11, 2, .72, .011], flutter: 1.6, mist: [.74, .90, .90, .26] },        // willow strands swing from the branch
    'drift-off': { water: [505, 519, 8, .6], sway: [4, 6, .5, .003], flutter: .8, mist: [.70, .62, .88, .20] }                // broad leaves, slow and heavy
  };
  const VERTEX = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FRAGMENT = `
    precision highp float;
    varying vec2 uv; uniform sampler2D scene, map; uniform float t, flutter; uniform vec4 water, sway, mist;
    const vec2 SIZE = vec2(1536., 1024.);
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec3 m = texture2D(map, uv).rgb; vec2 px = uv * SIZE;
      if (max(m.r, max(m.g, m.b)) < .03) { gl_FragColor = vec4(0.); return; }
      vec3 c; float a;
      if (m.r >= .03 && m.r >= m.g) {
        float near = clamp((px.y - water.x) / water.y, 0., 1.), s = t * water.w;   // ripples widen as they come nearer
        float y = pow(near, .72) * 40.;
        float wander = noise(vec2(px.x * .008 + s * .2, y * .3 - s * .4)) * 6.28;
        float w = sin(y * 1.9 - s * 1.5 + wander) * .6 + sin(y * .85 - s * .95 + px.x * .01) * .6;
        float reach = water.z * mix(.35, 1., near) * m.r;
        c = texture2D(scene, uv + vec2(w * reach, cos(y * 1.3 - s * 1.1 + wander) * reach * .3) / SIZE).rgb;
        float lit = smoothstep(.18, .6, max(c.r, max(c.g, c.b)));                    // only reflections brighten and dim, slowly
        c *= 1. + lit * .20 * m.r * sin(y * .8 - s * 1.1 + noise(vec2(px.x * .007, s * .2)) * 5.);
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

  const RATIO = 1536 / 1024, WIDTHS = [512, 768, 1152, 1536];
  const places = new Map();   // picture box -> { name, canvas, out, onScreen }
  const textures = {};        // scene name -> its picture and map, once both have arrived
  let gl = null, at = {}, wanted = false, broken = false, lost = false, frame = 0, last = 0, clock = 0;

  function start() {
    const canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('Path scenes: no WebGL here');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; halt(); showing(false); });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; Object.keys(textures).forEach(k => delete textures[k]); build(); update(); });
    build();
  }
  function build() {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Path scenes: ' + gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    ['t', 'flutter', 'water', 'sway', 'mist', 'scene', 'map'].forEach(n => { at[n] = gl.getUniformLocation(program, n); });
    gl.uniform1i(at.scene, 0); gl.uniform1i(at.map, 1);
  }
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
    if (textures[place.name]) return;
    const waiting = textures[place.name] = { ready: false }, map = new Image();
    map.src = 'assets/garden/motion-' + place.name + '.webp';
    Promise.all([arrived(place.image), arrived(map)]).then(([picture, areas]) => {
      if (lost || textures[place.name] !== waiting) return;
      waiting.scene = texture(picture); waiting.map = texture(areas); waiting.ready = true;
    }).catch(stop);
  }
  /* If anything goes wrong, the pictures simply stay still. */
  function stop(err) { broken = true; halt(); showing(false); console.warn(err); }
  const showing = on => places.forEach(p => p.canvas.classList.toggle('p-moving', on && !!textures[p.name]?.ready));

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < 40) return;   // about 24 pictures a second is plenty for a slow breeze
    clock += Math.min(now - last, 100) / 1000; last = now;   // picks up where it paused, without a jump
    const live = [...places.values()].filter(p => p.onScreen && textures[p.name]?.ready);
    if (!live.length) return;
    const needed = Math.max(...live.map(p => Math.max(p.box.clientWidth, p.box.clientHeight * RATIO))) * Math.min(devicePixelRatio || 1, 2);
    const w = WIDTHS.find(n => n >= needed) || 1536, h = w / RATIO;
    if (gl.canvas.width !== w) { gl.canvas.width = w; gl.canvas.height = h; gl.viewport(0, 0, w, h); }
    live.forEach(p => {
      const s = SCENES[p.name], pair = textures[p.name];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pair.scene);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pair.map);
      gl.uniform1f(at.t, clock % 3600); gl.uniform1f(at.flutter, s.flutter);
      gl.uniform4fv(at.water, s.water); gl.uniform4fv(at.sway, s.sway); gl.uniform4fv(at.mist, s.mist);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (p.canvas.width !== w) { p.canvas.width = w; p.canvas.height = h; } else p.out.clearRect(0, 0, w, h);
      p.out.drawImage(gl.canvas, 0, 0);
      p.canvas.classList.add('p-moving');
    });
  }
  function halt() { if (frame) { cancelAnimationFrame(frame); frame = 0; } }
  function update() {
    const seen = [...places.values()].filter(p => p.onScreen);
    if (!wanted || broken || lost || !seen.length) return halt();
    try { if (!gl) start(); seen.forEach(prepare); } catch (err) { return stop(err); }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  }
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(list => { list.forEach(e => { const p = places.get(e.target); if (p) p.onScreen = e.isIntersecting; }); update(); }) : null;

  /* Finds path pictures that have just been added to the page, and forgets any that are gone. */
  function refresh() {
    places.forEach((p, box) => { if (!box.isConnected) { watcher?.unobserve(box); places.delete(box); } });
    document.querySelectorAll('[data-scene]').forEach(box => {
      if (places.has(box) || !SCENES[box.dataset.scene]) return;
      const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
      places.set(box, { box, name: box.dataset.scene, image: box.querySelector('img'), canvas, out: canvas.getContext('2d'), onScreen: false });
      watcher?.observe(box);
    });
    update();
  }
  refresh();
  return { refresh, move(on) { wanted = on; update(); }, get moving() { return !!frame; } };
})();
