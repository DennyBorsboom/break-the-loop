(function () {
  'use strict';
  const C = window.LoopModelConfig;
  const $ = id => document.getElementById(id);
  const ns = 'http://www.w3.org/2000/svg';
  let draft, selected = 0, connectFrom = null, drawing = false, handlers;
  const copy = value => JSON.parse(JSON.stringify(value));
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function svg(tag, attrs, text) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function message(text, error = false) {
    $('builder-status').textContent = text;
    $('builder-status').classList.toggle('error', error);
  }
  function validate() {
    try {
      const clean = C.validate(draft);
      $('builder-play').disabled = false;
      $('builder-save').disabled = false;
      $('builder-r').disabled = false;
      message(clean.nodes.every(n => n.initial <= .1) ? 'All starting intensities are already green. Raise a starting intensity to explore treatment.' : `${clean.nodes.length} symptoms · ${clean.edges.filter(e => e.weight !== 0).length} directed connections · Ready to play.`);
      return clean;
    } catch (error) {
      $('builder-play').disabled = true;
      $('builder-save').disabled = true;
      $('builder-r').disabled = true;
      message(error.message, true);
      return null;
    }
  }
  function preview() {
    const graph = $('builder-network'); graph.replaceChildren();
    const positions = C.layout(draft);
    const defs = svg('defs', {});
    for (const [id, colour] of [['builder-arrow', '#587b8e'], ['builder-negative', '#b86c63']]) {
      const marker = svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto', markerUnits: 'userSpaceOnUse' });
      marker.append(svg('path', { d: 'M0 0L10 5L0 10Z', fill: colour })); defs.append(marker);
    }
    graph.append(defs);
    draft.edges.forEach(edge => {
      const a = positions.find(n => n.id === edge.source), b = positions.find(n => n.id === edge.target);
      if (!a || !b || !Number.isFinite(edge.weight) || edge.weight === 0) return;
      const dx = b.x-a.x, dy = b.y-a.y, length = Math.hypot(dx, dy);
      const bend = draft.edges.some(e => e.source === edge.target && e.target === edge.source) ? 28 : 0;
      const cx = (a.x+b.x)/2-dy/length*bend, cy = (a.y+b.y)/2+dx/length*bend;
      const la = Math.hypot(cx-a.x,cy-a.y), lb = Math.hypot(b.x-cx,b.y-cy);
      const path = svg('path', { d: `M${a.x+(cx-a.x)/la*33},${a.y+(cy-a.y)/la*33} Q${cx},${cy} ${b.x-(b.x-cx)/lb*36},${b.y-(b.y-cy)/lb*36}`,
        fill: 'none', stroke: edge.weight < 0 ? '#b86c63' : '#587b8e', 'stroke-width': Math.min(7,1.5+Math.abs(edge.weight)*5), 'marker-end': `url(#${edge.weight < 0 ? 'builder-negative' : 'builder-arrow'})`,
        ...(edge.weight < 0 ? { 'stroke-dasharray': '7 5' } : {}) });
      path.append(svg('title', {}, `${a.name} → ${b.name}: ${edge.weight}`)); graph.append(path);
    });
    positions.forEach((node, i) => {
      const value = draft.nodes[i].beta;
      if (!Number.isFinite(value)) return;
      graph.append(window.LoopFieldVisual.create({ x: node.x, y: node.y, value,
        label: node.name, side: Math.cos(node.loopAngle) > .25 ? -1 : 1, radius: 35,
        selected: selected === i, data: { 'data-builder-field': i },
        onSelect: () => { selected = i; renderNode(); preview(); } }));
    });
    positions.forEach((node, i) => {
      const group = svg('g', { transform: `translate(${node.x},${node.y})`, tabindex: '0', role: 'button', 'data-builder-node': i, 'aria-label': node.name, 'aria-pressed': i === selected,
        class: `builder-node${i === selected ? ' selected' : ''}${connectFrom === i ? ' connection-source' : ''}` });
      group.append(svg('circle', { r: 32 }), svg('text', { y: 1, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'builder-node-index' }, String(i+1)));
      const name = svg('text', { y: 51, 'text-anchor': 'middle', class: 'builder-node-label' });
      const chunks = node.name.match(/.{1,16}/gu) || [''];
      chunks.slice(0, 3).forEach((line, j) => name.append(svg('tspan', { x: 0, dy: j ? 14 : 0 }, line)));
      group.append(name, svg('title', {}, node.name));
      const choose = () => {
        if (drawing) {
          if (connectFrom === null) { connectFrom = i; $('builder-connection-hint').textContent = `From ${draft.nodes[i].label}: now choose the target symptom.`; }
          else if (connectFrom !== i) {
            const source = draft.nodes[connectFrom].id, target = draft.nodes[i].id;
            if (!draft.edges.some(e => e.source === source && e.target === target)) draft.edges.push({ source, target, weight: .2 });
            connectFrom = null; $('builder-connection-hint').textContent = 'Arrow added. Choose another source, or switch to Select symptom.';
            renderEdges(); validate();
          }
          preview();
        } else { selected = i; renderNode(); preview(); }
      };
      group.addEventListener('click', choose);
      group.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
      graph.append(group);
    });
    $('builder-count').textContent = `${draft.nodes.length} / ${C.MAX_NODES} symptoms`;
    $('builder-add-node').disabled = draft.nodes.length >= C.MAX_NODES;
    validate();
  }
  function renderNode() {
    const node = draft.nodes[selected];
    $('builder-node-title').textContent = `Symptom ${selected + 1}`;
    $('builder-node-name').value = node.label;
    $('builder-node-id').textContent = node.id;
    for (const key of Object.keys(C.ranges)) $('builder-' + key).value = node[key];
    $('builder-remove-node').disabled = draft.nodes.length === 1;
  }
  function renderSelects() {
    for (const id of ['builder-edge-source', 'builder-edge-target']) {
      const select = $(id), previous = select.value; select.replaceChildren();
      for (const node of draft.nodes) {
        const option = el('option', node.label); option.value = node.id; select.append(option);
      }
      if (draft.nodes.some(node => node.id === previous)) select.value = previous;
    }
    if ($('builder-edge-source').value === $('builder-edge-target').value && draft.nodes.length > 1) $('builder-edge-target').selectedIndex = 1;
  }
  function renderEdges() {
    const body = $('builder-edges'); body.replaceChildren();
    if (!draft.edges.length) {
      const row = el('tr'), cell = el('td', 'No connections yet. Draw an arrow or add one below.');
      cell.colSpan = 4; row.append(cell); body.append(row);
    }
    draft.edges.forEach((edge, i) => {
      const row = el('tr'); row.dataset.builderEdge = i;
      row.append(el('td', draft.nodes.find(n => n.id === edge.source)?.label || edge.source), el('td', draft.nodes.find(n => n.id === edge.target)?.label || edge.target));
      const cell = el('td'), weight = el('input');
      weight.type = 'number'; weight.min = '-2'; weight.max = '2'; weight.step = '.01'; weight.value = edge.weight;
      weight.setAttribute('aria-label', `Strength: ${edge.source} to ${edge.target}`);
      weight.addEventListener('input', () => { edge.weight = weight.value === '' ? NaN : Number(weight.value); preview(); });
      cell.append(weight); row.append(cell);
      const action = el('td'), remove = el('button', 'Remove', 'text-button'); remove.type = 'button';
      remove.setAttribute('aria-label', `Remove connection ${edge.source} to ${edge.target}`);
      remove.addEventListener('click', () => { draft.edges.splice(i, 1); renderEdges(); preview(); });
      action.append(remove); row.append(action); body.append(row);
    });
  }
  function render() {
    $('builder-title').value = draft.title; selected = Math.min(selected, draft.nodes.length-1);
    renderNode(); renderSelects(); renderEdges(); preview();
  }
  function starter() {
    return { schema: C.SCHEMA, equation: C.EQUATION, title: 'A three-symptom feedback loop',
      nodes: ['Sleep problems', 'Fatigue', 'Worry'].map((label, i) => ({ id: `symptom_${i+1}`, label, beta: -1, alpha_self: .3, delta: 9.5, sigma: .1, initial: .92 })),
      edges: [{ source: 'symptom_1', target: 'symptom_2', weight: .2 }, { source: 'symptom_2', target: 'symptom_3', weight: .2 }, { source: 'symptom_3', target: 'symptom_1', weight: .2 }] };
  }
  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const link = el('a'); link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function open(config) {
    if (config) { draft = copy(C.validate(config)); selected = 0; connectFrom = null; drawing = false; }
    if (!draft) draft = copy(handlers.getConfig());
    $('builder-draw').setAttribute('aria-pressed', drawing);
    $('builder-draw').textContent = drawing ? 'Drawing arrows · switch to selection' : 'Draw arrows';
    $('builder-connection-hint').textContent = drawing ? 'Choose a source symptom, then its target.' : 'Select a symptom to edit its settings.';
    render(); $('builder-dialog').showModal();
  }
  function init(options) {
    handlers = options;
    $('open-builder').addEventListener('click', () => {
      open();
    });
    $('close-builder').addEventListener('click', () => $('builder-dialog').close());
    $('builder-title').addEventListener('input', e => { draft.title = e.target.value; validate(); });
    $('builder-node-name').addEventListener('input', e => { draft.nodes[selected].label = e.target.value; preview(); });
    $('builder-node-name').addEventListener('change', () => { renderSelects(); renderEdges(); });
    for (const key of Object.keys(C.ranges)) $('builder-' + key).addEventListener('input', e => {
      draft.nodes[selected][key] = e.target.value === '' ? NaN : Number(e.target.value); preview();
    });
    $('builder-add-node').addEventListener('click', () => {
      if (draft.nodes.length >= C.MAX_NODES) return;
      let n = 1; while (draft.nodes.some(node => node.id === `symptom_${n}`)) n++;
      draft.nodes.push({ id: `symptom_${n}`, label: `Symptom ${n}`, beta: -1, alpha_self: .3, delta: 9.5, sigma: .1, initial: .92 });
      selected = draft.nodes.length-1; render();
    });
    $('builder-remove-node').addEventListener('click', () => {
      if (draft.nodes.length === 1) return;
      const id = draft.nodes[selected].id;
      draft.nodes.splice(selected, 1); draft.edges = draft.edges.filter(e => e.source !== id && e.target !== id);
      selected = Math.min(selected, draft.nodes.length-1); connectFrom = null; render();
    });
    $('builder-draw').addEventListener('click', () => {
      drawing = !drawing; connectFrom = null;
      $('builder-draw').setAttribute('aria-pressed', drawing);
      $('builder-draw').textContent = drawing ? 'Drawing arrows · switch to selection' : 'Draw arrows';
      $('builder-connection-hint').textContent = drawing ? 'Choose a source symptom, then its target. New arrows start at 0.20.' : 'Select a symptom to edit its settings.';
      preview();
    });
    $('builder-add-edge').addEventListener('click', () => {
      const source = $('builder-edge-source').value, target = $('builder-edge-target').value;
      const raw = $('builder-edge-weight').value, weight = raw === '' ? NaN : Number(raw);
      if (source === target) { message('Choose two different symptoms. Edit self-feedback in the symptom settings.', true); return; }
      if (!Number.isFinite(weight) || weight < -2 || weight > 2) { message('Connection strength must be between −2 and 2.', true); return; }
      const existing = draft.edges.find(e => e.source === source && e.target === target);
      if (existing) existing.weight = weight; else draft.edges.push({ source, target, weight });
      renderEdges(); preview();
    });
    $('builder-starter').addEventListener('click', () => { draft = starter(); selected = 0; connectFrom = null; render(); });
    $('builder-current').addEventListener('click', () => { draft = copy(handlers.getConfig()); selected = 0; connectFrom = null; render(); });
    $('builder-default').addEventListener('click', () => { draft = copy(handlers.getDefault()); selected = 0; connectFrom = null; render(); });
    $('builder-save').addEventListener('click', () => { const clean = validate(); if (clean) download('network-model.json', JSON.stringify(clean, null, 2) + '\n', 'application/json'); });
    $('builder-r').addEventListener('click', () => { const clean = validate(); if (clean) download('network-model.R', C.toR(clean), 'text/plain'); });
    $('builder-load').addEventListener('click', () => $('builder-file').click());
    $('builder-file').addEventListener('change', async e => {
      const file = e.target.files[0];
      try {
        if (!file) return;
        if (file.size > 200000) throw new Error('Choose a model file smaller than 200 KB.');
        const loaded = C.validate(JSON.parse(await file.text()));
        draft = loaded; selected = 0; connectFrom = null; render();
      } catch (error) { message(`Could not load this model: ${error.message}`, true); }
      finally { e.target.value = ''; }
    });
    $('builder-play').addEventListener('click', () => {
      const clean = validate(); if (!clean) return;
      handlers.onPlay(clean); draft = copy(clean); $('builder-dialog').close();
      document.querySelector('.network-card').scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  window.LoopBuilder = { init, open };
})();
