/* Sustaina globe: a sunlit Earth with drifting clouds drawn in WebGL, with request routes into Georgia on a 2D layer. No libraries. */
(function () {
  var stage = document.getElementById('stage'), glc = document.getElementById('globe-gl'), arc = document.getElementById('globe-arcs');
  var world = document.getElementById('world');
  if (!stage || !glc) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches, R = Math.PI / 180;
  var HOME = [-84.0, 34.0];
  var FROM = {
    eu: [['Frankfurt', 8.7, 50.1], ['Paris', 2.3, 48.9], ['Milan', 9.2, 45.5], ['Stockholm', 18.1, 59.3]],
    ca: [['San Francisco', -122.4, 37.8], ['Los Angeles', -118.2, 34.1]],
    jp: [['Tokyo', 139.7, 35.7], ['Osaka', 135.5, 34.7]],
    ww: [['São Paulo', -46.6, -23.5], ['London', -0.1, 51.5], ['Johannesburg', 28, -26.2], ['Mexico City', -99.1, 19.4], ['Toronto', -79.4, 43.7]]
  };
  FROM.all = [FROM.eu[0], FROM.ww[0], FROM.ww[1], FROM.ww[3], FROM.ca[0], FROM.eu[3]];
  var VIEW = { all: [-50, 26, 1], eu: [-38, 42, 1.12], ca: [-101, 34, 1.4], jp: [-160, 50, 1], ww: [-46, 10, .95] };
  var sun = [.42, .50, .757], mode = 'all', cur = VIEW.all.slice(), drag = [0, 0], W, H, D, t0 = performance.now(), born = t0, gl, U = {}, loaded = 0, visible = true;

  function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function initGL() {
    gl = glc.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) return;
    var p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, [
      'precision highp float;uniform vec2 c;uniform float r;uniform vec2 v;uniform vec3 s;uniform sampler2D n,d,m;uniform float t;',
      'void main(){vec2 q=(gl_FragCoord.xy-c)/r;float l=length(q);',
      'float sunSide=.5+.5*dot(normalize(vec3(q,.0001)),s);',
      'if(l>1.){float g=exp(-(l-1.)*15.)*(.25+.75*sunSide);vec3 k=mix(vec3(.30,.70,.78),vec3(.78,.93,1.),sunSide)*g*.75;gl_FragColor=vec4(k,max(k.r,max(k.g,k.b)));return;}',
      'vec3 N=vec3(q,sqrt(1.-l*l));',
      'float cy=cos(v.y),sy=sin(v.y);vec3 w=vec3(N.x,N.y*cy+N.z*sy,N.z*cy-N.y*sy);',
      'float lat=asin(clamp(w.y,-1.,1.)),lon=atan(w.x,w.z)+v.x;',
      'vec2 uv=vec2(fract(lon/6.2831853+.5),.5-lat/3.14159265);',
      'vec3 night=texture2D(n,uv).rgb,day=texture2D(d,uv).rgb;',
      'float cl=texture2D(m,vec2(uv.x+t,uv.y)).r,sh=texture2D(m,vec2(uv.x+t-.0035,uv.y+.0035)).r;',
      'float L=dot(N,s),k=smoothstep(-.18,.3,L);',
      'day=pow(day,vec3(.80))*vec3(.98,1.08,.98);float gr=dot(day,vec3(.3,.59,.11));day=max(mix(vec3(gr),day,.95),0.);',
      'float sea=smoothstep(.0,.16,day.b-day.r);day=mix(day,day*.85+vec3(.0,.05,.075),sea);',
      'vec3 lit=day*(1.-.45*sh)*(.38+.82*max(L,0.));lit+=sea*(1.-cl)*pow(max(dot(reflect(-s,N),vec3(0.,0.,1.)),0.),22.)*.35;',
      'lit=mix(lit,vec3(1.)*(.5+.55*max(L,0.)),cl*.86);',
      'vec3 dark=day*vec3(.12,.24,.30)+smoothstep(.12,.6,night.r)*vec3(1.,.80,.48)*1.4*(1.-cl);',
      'vec3 col=mix(dark,lit,k);',
      'float rim=pow(1.-N.z,2.6);col=mix(col,vec3(.66,.88,.98)*(.35+.75*max(L,0.)),rim*.8);',
      'float e=smoothstep(1.,1.-2./r,l);gl_FragColor=vec4(col*e+(1.-e)*vec3(.45,.72,.78),1.);}'].join('\n')));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    ['c', 'r', 'v', 's', 'n', 'd', 'm', 't'].forEach(function (k) { U[k] = gl.getUniformLocation(p, k); });
    gl.uniform1i(U.n, 0); gl.uniform1i(U.d, 1); gl.uniform1i(U.m, 2);
    ['/world/night.webp', '/world/day.webp', '/world/clouds.webp'].forEach(function (src, i) {
      var im = new Image();
      im.onload = function () {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        var max = gl.getParameter(gl.MAX_TEXTURE_SIZE), pic = im;
        if (im.width > max) { pic = document.createElement('canvas'); pic.width = max; pic.height = max / 2; pic.getContext('2d').drawImage(im, 0, 0, max, max / 2); }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        if (++loaded === 3) { glc.classList.add('ready'); born = performance.now(); if (still) draw(born); }
      };
      im.src = src;
    });
  }
  /* No WebGL: use pre-rendered pictures of the same views (world/globe-*.webp, radius = 40% of width) */
  var stills = {};
  function stillGlobe(x, g) {
    var im = stills[mode];
    if (!im) { im = stills[mode] = new Image(); im.onload = function () { draw(performance.now()); }; im.src = '/world/globe-' + mode + '.webp'; }
    if (im.complete && im.naturalWidth) x.drawImage(im, g.x - g.r * 1.25, g.y - g.r * 1.25, g.r * 2.5, g.r * 2.5);
  }
  function size() {
    D = Math.min(devicePixelRatio || 1, 1.75);
    var b = glc.parentNode; W = b.clientWidth; H = b.clientHeight;
    [glc, arc].forEach(function (c) { c.width = W * D; c.height = H * D; });
  }
  function geo() {
    var phone = W <= 900;
    var r = phone ? Math.min(W * .47, H * .27) : Math.min(H * .43, W * .29);
    return phone ? { x: W / 2, y: mode === 'all' ? H * .775 : H * .3, r: r * (mode === 'all' ? 1 : Math.min(cur[2], 1.1)) }
                 : { x: W * .735, y: H * .53, r: r * cur[2] };
  }
  function vec(lon, lat) { var a = lon * R, b = lat * R; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; }
  function project(p, g) {
    var a = -cur[0] * R, x = p[0] * Math.cos(a) + p[2] * Math.sin(a), z = p[2] * Math.cos(a) - p[0] * Math.sin(a), b = cur[1] * R;
    var y = p[1] * Math.cos(b) - z * Math.sin(b), z2 = p[1] * Math.sin(b) + z * Math.cos(b);
    return { x: g.x + x * g.r, y: g.y - y * g.r, z: z2, front: z2 > 0 || x * x + y * y > 1 };
  }
  function route(a, b) {
    var w = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), out = [], n = 72;
    for (var i = 0; i <= n; i++) {
      var t = i / n, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w), h = 1 + Math.sin(Math.PI * t) * w * .13;
      out.push([0, 1, 2].map(function (k) { return (a[k] * s1 + b[k] * s2) * h; }));
    }
    return out;
  }
  var home = vec(HOME[0], HOME[1]);
  Object.keys(FROM).forEach(function (k) { FROM[k] = FROM[k].map(function (c) { return { name: c[0], pts: route(vec(c[1], c[2]), home) }; }); });

  function draw(now) {
    var g = geo(), x = arc.getContext('2d'), age = (now - born) / 1000;
    if (gl && loaded === 3) {
      gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.c, g.x * D, (H - g.y) * D); gl.uniform1f(U.r, g.r * D); gl.uniform2f(U.v, cur[0] * R, cur[1] * R);
      gl.uniform1f(U.t, still ? 0 : (now - t0) / 1.5e6); gl.uniform3f(U.s, sun[0], sun[1], sun[2]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H);
    if (gl && loaded < 3) return;
    if (!gl) stillGlobe(x, g);
    x.lineCap = 'round'; x.font = '500 13px Inter, system-ui, sans-serif'; x.textBaseline = 'middle';
    FROM[mode].forEach(function (f, i) {
      var P = f.pts.map(function (p) { return project(p, g); }), n = P.length - 1;
      var grow = still ? 1 : Math.max(0, Math.min(1, (age - i * .18) / 1.3)), end = Math.floor(n * grow);
      for (var j = 0; j < end; j++) if (P[j].front && P[j + 1].front) {
        x.strokeStyle = 'rgba(255,240,186,' + (.45 + .5 * j / n) + ')'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(P[j].x, P[j].y); x.lineTo(P[j + 1].x, P[j + 1].y); x.stroke();
      }
      if (!still && grow === 1) {
        var m = P[Math.floor(((now / 4200 + i * .37) % 1) * n)];
        if (m.front) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(m.x, m.y, 2.6, 0, 7); x.fill(); }
      }
      if (P[0].z > .06 && grow > 0) {
        x.fillStyle = '#fff0ba'; x.beginPath(); x.arc(P[0].x, P[0].y, 3, 0, 7); x.fill();
        if (mode !== 'all') label(x, f.name, P[0].x, P[0].y, i);
      }
    });
    var h = project(home, g);
    if (h.z > 0) {
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.5; x.beginPath(); x.arc(h.x, h.y, 8, 0, 7); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(h.x, h.y, 3.5, 0, 7); x.fill();
      x.font = '600 14px Inter, system-ui, sans-serif'; label(x, 'Your plant', h.x, h.y + 6, 1, true);
    }
  }
  function label(x, s, px, py, i, big) {
    var left = i % 2 === 1 && !big ? false : !big, w = x.measureText(s).width;
    var lx = big ? px - w / 2 : left ? px + 9 : px - w - 9, ly = big ? py + 18 : py - 3;
    x.lineWidth = 4; x.strokeStyle = 'rgba(4,34,32,.8)'; x.lineJoin = 'round'; x.strokeText(s, lx, ly);
    x.fillStyle = '#fff'; x.fillText(s, lx, ly);
  }
  function target(now) {
    var v = VIEW[mode].slice();
    if (!gl) { cur = v.slice(); return v; }
    if (!still) v[0] += Math.sin((now - t0) / 9000) * (mode === 'all' ? 9 : 2.5);
    v[0] += drag[0]; v[1] = Math.max(-80, Math.min(80, v[1] + drag[1])); return v;
  }
  function step(now) {
    var v = target(now), k = still ? 1 : .045, dl = ((v[0] - cur[0] + 540) % 360) - 180;
    cur[0] += dl * k; cur[1] += (v[1] - cur[1]) * k; cur[2] += (v[2] - cur[2]) * k;
  }
  function loop(now) { if (visible && !document.hidden) { step(now); draw(now); } requestAnimationFrame(loop); }
  function refresh() { if (still) { step(0); draw(performance.now()); } }
  function go(m) { if (m === mode) return; mode = m; drag = [0, 0]; born = performance.now(); refresh(); }

  var picked = 'eu', inWorld = false;
  document.getElementById('places').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; picked = b.dataset.place;
    this.querySelectorAll('button').forEach(function (o) {
      var on = o === b; o.setAttribute('aria-expanded', on); document.getElementById(o.getAttribute('aria-controls')).hidden = !on;
    });
    go(picked);
  });
  function scrolled() { var on = world.getBoundingClientRect().top < innerHeight * .5; if (on !== inWorld) { inWorld = on; stage.classList.toggle('in-world', on); go(on ? picked : 'all'); } }
  addEventListener('scroll', scrolled, { passive: true });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(stage);

  var from = null, box = glc.parentNode;
  box.style.cursor = gl ? 'grab' : '';
  box.addEventListener('pointerdown', function (e) { if (!gl || e.pointerType === 'touch') return; from = [e.clientX, e.clientY, drag[0], drag[1]]; box.setPointerCapture(e.pointerId); box.style.cursor = 'grabbing'; });
  box.addEventListener('pointermove', function (e) { if (!from) return; drag = [from[2] - (e.clientX - from[0]) * .3, from[3] + (e.clientY - from[1]) * .3]; refresh(); });
  ['pointerup', 'pointercancel'].forEach(function (n) { box.addEventListener(n, function () { from = null; box.style.cursor = 'grab'; }); });
  var menu = document.querySelector('.nav-menu');
  if (menu) menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') menu.open = false; });

  size(); initGL(); addEventListener('resize', function () { size(); refresh(); });
  scrolled();
  window.__globe = { still: function (m, view, g, s) { if (s) sun = s; visible = false; mode = m; cur = view || VIEW[m].slice(); if (g) geo = function () { return g; }; born = -1e9; draw(performance.now()); return gl && glc.toDataURL(g && g.png ? 'image/png' : 'image/jpeg', .92); } };
  if (still) refresh(); else requestAnimationFrame(loop);
})();
