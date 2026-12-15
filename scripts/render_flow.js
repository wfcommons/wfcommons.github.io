// Renders the final frame of the hero animation (assets/js/flow.js) to
// _includes/hero-flow.svg: what visitors without JS or with reduced motion
// see. Re-run after changing flow.js:  node scripts/render_flow.js
const path = require('path');
const fs = require('fs');
const flow = require(path.join(__dirname, '..', 'assets', 'js', 'flow.js'));
const m = flow.model();
const s = flow.frame(m, flow.T.done + 1000);
const out = path.join(__dirname, '..', '_includes', 'hero-flow.svg');
fs.writeFileSync(out, flow.svg(m, s) + '\n');
console.log('wrote', out, s.status, s.tasks, s.deps, s.clock);
