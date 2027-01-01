// Run with node tests/grid.mjs. Exercise the same engine embedded in the browser worker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = source.indexOf('function polygonize(');
const polygonize = Function(source.slice(start, source.indexOf('// ---------- rotations', start)) + '\nreturn polygonize')();
const box = {mn: [-6, -6, -6], mx: [7, 7, 7]};

function check({positions: p, indices: ids}, oneShell = true) {
  assert.ok(ids.length > 0);
  const links = Array.from({length: p.length/3}, () => new Map());
  const xyz = new Set();
  for (let i = 0; i < p.length; i += 3) {
    const vertex = p.slice(i, i + 3);
    assert.ok(vertex.every(Number.isFinite));
    xyz.add(vertex.join(','));
  }
  assert.equal(xyz.size, links.length, 'Float32 vertices collapsed');
  for (let t = 0; t < ids.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = ids[t+e], b = ids[t+(e+1)%3], c = ids[t+(e+2)%3];
      assert.ok(a !== b && !links[a].has(b), 'doubled directed edge');
      links[a].set(b, c);
    }
  }
  // A single cycle around each vertex. Balanced edge counts alone miss two
  // otherwise watertight surfaces touching at one corner.
  for (const [v, next] of links.entries()) {
    const first = next.keys().next().value;
    let i = first, n = 0;
    do {
      assert.ok(next.has(i) && links[i].has(v), 'open boundary');
      i = next.get(i);
      assert.ok(++n <= next.size);
    } while (i !== first);
    assert.equal(n, next.size, 'split vertex fan');
  }
  if (oneShell) {
    const seen = new Set([0]);
    for (const i of seen) for (const j of links[i].keys()) seen.add(j);
    assert.equal(seen.size, links.length, 'disconnected shell');
  }
}

// Opposing material samples on all body diagonals and all three face planes.
const corner = (c, x, y, z) => Math.hypot(x-(c&1), y-((c>>1)&1), z-(c>>2));
for (const [a,b] of [[0,7],[1,6],[2,5],[3,4],[0,3],[0,5],[0,6]]) {
  const pair = (x,y,z) => Math.min(corner(a,x,y,z) - .48, corner(b,x,y,z) - .39);
  const cut = (x,y,z) => Math.max(Math.hypot(x,y,z) - 4.9, -pair(x,y,z));
  for (const [f,cavity] of [[pair,false], [pair,true], [cut,false], [cut,true]]) {
    const m = polygonize(f, box, 1, {project: 2, cavity});
    assert.ok(m.fixes > 0);
    check(m, f === pair);
  }
}

// Preserve a deliberate through-hole at each pitch, including exact zero samples.
for (const h of [1, .75, .6]) {
  const m = polygonize((x,y,z) => Math.hypot(Math.hypot(x,y)-3.5,z)-1.5, box, h, {project: 3});
  check(m);
  assert.equal(m.positions.length/3 - m.indices.length/6, 0, 'torus lost its opening');
}
console.log('Grid topology passed');
