'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const C = require('../model-config.js');
const D = require('../dynamics.js');
const config = {
  schema: C.SCHEMA, equation: C.EQUATION, title: 'Sleep, fatigue & "worry"',
  nodes: ['Sleep', 'Fatigue', 'Worry'].map((label, i) => ({ id: `symptom_${i+1}`, label,
    beta: -.7-i*.1, alpha_self: i === 1 ? -.2 : .3, delta: 2+i, sigma: 0, initial: .8-i*.15 })),
  edges: [{ source: 'symptom_1', target: 'symptom_2', weight: .2 },
    { source: 'symptom_2', target: 'symptom_3', weight: .3 },
    { source: 'symptom_3', target: 'symptom_1', weight: -.15 }]
};
assert.deepEqual(C.validate(config), config);
const invalid = mutate => { const copy = structuredClone(config); mutate(copy); assert.throws(() => C.validate(copy)); };
invalid(c => { c.equation = 'linear'; });
invalid(c => { c.nodes[0].sigma = -1; });
invalid(c => { c.nodes[0].initial = NaN; });
invalid(c => { c.nodes[1].id = c.nodes[0].id; });
invalid(c => { c.edges[0].target = 'missing'; });
invalid(c => { c.edges.push({ ...c.edges[0] }); });
invalid(c => { c.edges[0].target = c.edges[0].source; });
invalid(c => { c.nodes = []; });
invalid(c => { c.nodes[0].label = ''; });
for (const n of [1, 2, 3, 12]) {
  const varied = { ...config, nodes: Array.from({ length: n }, (_, i) => ({ ...config.nodes[0], id: `node_${i}` })), edges: [] };
  const model = D.createModel(varied), state = D.initialState(model);
  assert.equal(state.length, n);
  assert.ok(Math.abs(D.mean(state) - .8) < 1e-12);
  assert.equal(D.step(model, state, D.randomGenerator()).length, n);
  assert.equal(D.intervene(model, state, 'field', n-1, .2).length, n);
  assert.ok(C.layout(varied).every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
}
const model = D.createModel(config);
assert.equal(model.edges[2].weight, -.15);
assert.deepEqual(D.initialState(D.cloneModel(model)), config.nodes.map(n => n.initial));
assert.deepEqual(C.fromModel(model, config.nodes, config.title), config);
const f = D.forecast(model, D.initialState(model), 'edge', 2, 4, .5);
assert.ok(Number.isFinite(f.projectedMean));
assert.equal(model.edges[2].weight, -.15, 'A forecast cannot mutate a signed custom model.');
console.log('Builder checks passed: validation, signed connections, 1–12 nodes, clone/restart state and custom forecasts.');

if (process.env.CHECK_CAUSALNET === '1') {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'causalnet-builder-'));
  try {
    const rFile = path.join(folder, 'model.R');
    fs.writeFileSync(rFile, C.toR(config));
    let state = D.initialState(model); const rng = D.randomGenerator(), expected = [state];
    for (let i = 0; i < 2000; i++) { state = D.step(model, state, rng); expected.push(state); }
    fs.writeFileSync(path.join(folder, 'expected.csv'), expected.map(row => row.join(',')).join('\n') + '\n');
    const check = path.join(folder, 'check.R');
    const rString = JSON.stringify;
    fs.writeFileSync(check, `setwd(${rString(folder)})
source(${rString(rFile)})
expected <- as.matrix(read.csv('expected.csv', header=FALSE))
error <- max(abs(states-expected))
stopifnot(error < 1e-10)
source(${rString(path.resolve(__dirname, '../tools/export-causalnet.R'))})
write_game_model(adj, params, S0, title=model_title, labels=node_labels, file='roundtrip.json')
cat('Actual causalnet package: custom three-node, signed-weight export; 2000-step error',error,'\\n')
`);
    const result = spawnSync(process.env.RSCRIPT || 'Rscript', [check], { encoding: 'utf8' });
    if (result.stdout) process.stdout.write(result.stdout);
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    const roundtrip = C.validate(JSON.parse(fs.readFileSync(path.join(folder, 'roundtrip.json'), 'utf8')));
    // R's which() enumerates columns first, so compare connections by identity.
    const sort = c => ({ ...c, edges: [...c.edges].sort((a,b) => `${a.source}:${a.target}`.localeCompare(`${b.source}:${b.target}`)) });
    function compare(actual, expected) {
      if (typeof expected === 'number') { assert.ok(Math.abs(actual-expected) < 1e-12); return; }
      if (expected && typeof expected === 'object') {
        assert.deepEqual(Object.keys(actual), Object.keys(expected));
        for (const key of Object.keys(expected)) compare(actual[key], expected[key]);
      } else assert.equal(actual, expected);
    }
    compare(sort(roundtrip), sort(config));
    console.log('Browser → actual causalnet R → browser model round trip passed.');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
