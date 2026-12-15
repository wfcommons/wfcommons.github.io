/* WfCommons hero animation: a workflow's life cycle in four steps.
     1. Collect   a real execution (12 tasks) appears, as parsed from its logs
     2. Analyze   the repeated branch is highlighted: the recipe's pattern
     3. Generate  the pattern is cloned into a 29-task synthetic workflow
     4. Simulate  the synthetic workflow runs; tasks light up as they finish
   The same model renders the static final frame (see scripts/render_flow.js),
   which is what visitors without JS or with reduced motion see. */
(function (root) {
  'use strict';

  var W = 560, H = 300;
  var XS = [40, 160, 280, 400, 520];                        // level columns
  var COLORS = ['#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6', '#fbbf24'];
  var REAL = [1, 4, 4, 2, 1], SYN = [1, 12, 12, 3, 1];
  var MAKESPAN = 4 * 3600 + 12 * 60 + 36;                    // simulated seconds

  /* Timeline (ms) */
  var T = { analyze: 2400, generate: 4600, simulate: 7400, done: 12400, fade: 17000, loop: 17600 };

  function rng(seed) {                                       // mulberry32
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function ys(count, i, maxGap) {
    var gap = count > 1 ? Math.min(maxGap, (H - 44) / (count - 1)) : 0;
    return H / 2 + (i - (count - 1) / 2) * gap;
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { v = clamp(v); return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }

  /* ------------------------------------------------------------------ model */
  function model() {
    var nodes = [], byLevel = [[], [], [], [], []];
    var rand = rng(7);
    for (var L = 0; L < 5; L++) {
      for (var i = 0; i < SYN[L]; i++) {
        /* Which real node this synthetic node was cloned from, and whether it
           is that real node itself */
        var src, orig;
        if (L === 0 || L === 4) { src = 0; orig = true; }
        else if (L === 3) { src = i === 2 ? 1 : 0; orig = i !== 1; }      // 3 merges from 2
        else { src = Math.floor(i / 3); orig = i % 3 === 1; }               // 3 branches from each
        var n = {
          id: nodes.length, level: L, index: i, src: src, orig: orig,
          sx: XS[L], sy: ys(SYN[L], i, 34),                  // synthetic layout
          rx: XS[L], ry: ys(REAL[L], src, 58),               // real layout of its source
          parents: [], start: 0, end: 0
        };
        nodes.push(n); byLevel[L].push(n);
      }
    }
    var edges = [], realEdges = [];
    function link(list, a, b) { list.push({ a: a, b: b }); if (list === edges) b.parents.push(a); }
    byLevel[1].forEach(function (n) { link(edges, byLevel[0][0], n); });
    byLevel[2].forEach(function (n) { link(edges, byLevel[1][n.index], n); });
    byLevel[2].forEach(function (n) { link(edges, n, byLevel[3][Math.floor(n.index / 4)]); });   // 4 branches per merge
    byLevel[3].forEach(function (n) { link(edges, n, byLevel[4][0]); });

    /* Real workflow edges, between the original nodes only */
    var o = function (L, src) { return byLevel[L].filter(function (n) { return n.orig && n.src === src; })[0]; };
    for (var r = 0; r < 4; r++) {
      link(realEdges, o(0, 0), o(1, r));
      link(realEdges, o(1, r), o(2, r));
      link(realEdges, o(2, r), o(3, Math.floor(r / 2)));
    }
    link(realEdges, o(3, 0), o(4, 0));
    link(realEdges, o(3, 1), o(4, 0));

    /* Schedule for the simulation: each task starts when its parents end */
    var dur = [[.05, .05], [.08, .17], [.14, .3], [.07, .12], [.05, .06]];
    var span = 0;
    nodes.forEach(function (n) {
      n.start = n.parents.reduce(function (m, p) { return Math.max(m, p.end); }, 0);
      n.end = n.start + dur[n.level][0] + rand() * (dur[n.level][1] - dur[n.level][0]);
      span = Math.max(span, n.end);
    });
    nodes.forEach(function (n) { n.start /= span; n.end /= span; });

    /* Recipe pattern boxes around each real branch */
    var boxes = [0, 1, 2, 3].map(function (r) {
      var a = o(1, r), b = o(2, r);
      return { x: a.rx - 18, y: a.ry - 15, w: b.rx - a.rx + 36, h: 30 };
    });
    return { nodes: nodes, edges: edges, realEdges: realEdges, boxes: boxes };
  }

  /* --------------------------------------------------------------- one frame */
  function frame(m, t) {
    var s = { nodes: [], edges: [], realEdges: [], boxes: 0, step: 0, status: '', p: 0 };
    var collect = t < T.analyze, generate = clamp((t - T.generate) / (T.simulate - T.generate - 400));
    var g = ease(generate);
    var p = clamp((t - T.simulate) / (T.done - T.simulate));
    var fade = 1 - clamp((t - T.fade) / (T.loop - T.fade));
    s.p = p;

    m.nodes.forEach(function (n) {
      var appear = clamp((t - n.level * 360) / 320);                 // collect: level by level
      var op = n.orig ? appear : g;
      var x = n.rx + (n.sx - n.rx) * g, y = n.ry + (n.sy - n.ry) * g;
      var r = 8.5 + (6.5 - 8.5) * g;
      var status = 'idle';
      if (t >= T.simulate) status = p >= n.end ? 'done' : p >= n.start ? 'run' : 'wait';
      s.nodes.push({ x: x, y: y, r: r, op: op * fade, status: status, scale: n.orig ? .6 + .4 * ease(appear) : .4 + .6 * g });
    });
    m.edges.forEach(function (e) {
      var na = s.nodes[e.a.id], nb = s.nodes[e.b.id];
      var bStatus = nb.status;
      s.edges.push({ x1: na.x, y1: na.y, x2: nb.x, y2: nb.y,
        op: Math.min(na.op, nb.op) * g,
        state: bStatus === 'run' ? 'run' : bStatus === 'done' ? 'done' : 'idle' });
    });
    m.realEdges.forEach(function (e) {
      var na = s.nodes[e.a.id], nb = s.nodes[e.b.id];
      s.realEdges.push({ x1: na.x, y1: na.y, x2: nb.x, y2: nb.y, op: Math.min(na.op, nb.op) * (1 - g) });
    });

    /* Recipe boxes: in during Analyze, out as Generate starts */
    s.boxes = clamp((t - T.analyze) / 500) * (1 - clamp((t - T.generate) / 500));

    var real = 12, synth = m.nodes.length;
    var shownTasks = collect ? m.nodes.filter(function (n, i) { return n.orig && s.nodes[i].op > .5; }).length
                             : Math.round(real + (synth - real) * g);
    var shownDeps = collect ? s.realEdges.filter(function (e) { return e.op > .5; }).length
                            : Math.round(m.realEdges.length + (m.edges.length - m.realEdges.length) * g);
    var done = s.nodes.filter(function (n) { return n.status === 'done'; }).length;

    if (t < T.analyze) { s.step = 0; s.status = 'Parsing logs'; }
    else if (t < T.generate) { s.step = 1; s.status = 'Building recipe'; }
    else if (t < T.simulate) { s.step = 2; s.status = 'Generating'; }
    else if (p < 1) { s.step = 3; s.status = 'Simulating'; }
    else { s.step = 4; s.status = 'Complete'; }

    s.tasks = t >= T.simulate ? done + ' / ' + synth : String(shownTasks);
    s.deps = String(shownDeps);
    var sec = Math.round(p * MAKESPAN);
    s.clock = t >= T.simulate ? pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60) : '--:--:--';
    return s;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* -------------------------------------------------------------- SVG markup */
  function f1(v) { return Math.round(v * 10) / 10; }
  function svg(m, s) {
    var out = ['<svg class="flow__svg" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" focusable="false">'];
    out.push('<g class="fl-real">');
    s.realEdges.forEach(function (e) {
      out.push('<line x1="' + f1(e.x1) + '" y1="' + f1(e.y1) + '" x2="' + f1(e.x2) + '" y2="' + f1(e.y2) + '" opacity="' + f1(e.op) + '"/>');
    });
    out.push('</g><g class="fl-edges">');
    s.edges.forEach(function (e) {
      out.push('<line class="is-' + e.state + '" x1="' + f1(e.x1) + '" y1="' + f1(e.y1) + '" x2="' + f1(e.x2) + '" y2="' + f1(e.y2) + '" opacity="' + f1(e.op) + '"/>');
    });
    out.push('</g><g class="fl-boxes" opacity="' + f1(s.boxes) + '">');
    m.boxes.forEach(function (b) {
      out.push('<rect x="' + f1(b.x) + '" y="' + f1(b.y) + '" width="' + f1(b.w) + '" height="' + f1(b.h) + '" rx="15"/>');
    });
    out.push('</g><g class="fl-nodes">');
    s.nodes.forEach(function (n, i) {
      var c = COLORS[m.nodes[i].level];
      out.push('<g class="is-' + n.status + '" style="--c:' + c + '" opacity="' + f1(n.op) + '" transform="translate(' + f1(n.x) + ' ' + f1(n.y) + ') scale(' + f1(n.scale) + ')">' +
        '<circle class="fl-halo" r="' + f1(n.r + 6) + '"/><circle class="fl-dot" r="' + f1(n.r) + '"/></g>');
    });
    out.push('</g></svg>');
    return out.join('');
  }

  var api = { model: model, frame: frame, svg: svg, T: T };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.WfFlow = api;

  /* ------------------------------------------------------------ browser run */
  var el = document.getElementById('flow');
  if (!el) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !window.requestAnimationFrame) return;        // keep the static final frame

  var m = model();
  var canvas = el.querySelector('.flow__canvas');
  var steps = Array.prototype.slice.call(el.querySelectorAll('[data-step]'));
  var statusEl = el.querySelector('[data-flow-status]');
  var tasksEl = el.querySelector('[data-flow-tasks]');
  var depsEl = el.querySelector('[data-flow-deps]');
  var clockEl = el.querySelector('[data-flow-clock]');
  var bar = el.querySelector('.flow__progress i');

  canvas.innerHTML = svg(m, frame(m, 0));
  var realLines = canvas.querySelectorAll('.fl-real line');
  var lines = canvas.querySelectorAll('.fl-edges line');
  var groups = canvas.querySelectorAll('.fl-nodes > g');
  var boxes = canvas.querySelector('.fl-boxes');
  var halos = canvas.querySelectorAll('.fl-halo');
  var dots = canvas.querySelectorAll('.fl-dot');

  function apply(s) {
    s.realEdges.forEach(function (e, i) {
      var l = realLines[i];
      l.setAttribute('x1', e.x1); l.setAttribute('y1', e.y1); l.setAttribute('x2', e.x2); l.setAttribute('y2', e.y2);
      l.setAttribute('opacity', e.op);
    });
    s.edges.forEach(function (e, i) {
      var l = lines[i];
      l.setAttribute('x1', e.x1); l.setAttribute('y1', e.y1); l.setAttribute('x2', e.x2); l.setAttribute('y2', e.y2);
      l.setAttribute('opacity', e.op);
      l.setAttribute('class', 'is-' + e.state);
    });
    s.nodes.forEach(function (n, i) {
      var gEl = groups[i];
      gEl.setAttribute('transform', 'translate(' + n.x + ' ' + n.y + ') scale(' + n.scale + ')');
      gEl.setAttribute('opacity', n.op);
      gEl.setAttribute('class', 'is-' + n.status);
      dots[i].setAttribute('r', n.r);
      halos[i].setAttribute('r', n.r + 6);
    });
    boxes.setAttribute('opacity', s.boxes);
    steps.forEach(function (st, i) {
      st.classList.toggle('is-active', i === s.step);
      st.classList.toggle('is-done', i < s.step);
    });
    el.classList.toggle('is-done', s.step === 4);
    statusEl.textContent = s.status;
    tasksEl.textContent = s.tasks;
    depsEl.textContent = s.deps;
    clockEl.textContent = s.clock;
    bar.style.width = (s.p * 100).toFixed(2) + '%';
  }

  var start = null, visible = true, raf = null;
  function tick(ts) {
    if (start === null) start = ts;
    apply(frame(m, (ts - start) % T.loop));
    raf = visible ? window.requestAnimationFrame(tick) : null;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !raf) raf = window.requestAnimationFrame(tick);
    }).observe(el);
  }
  raf = window.requestAnimationFrame(tick);
})(this);
