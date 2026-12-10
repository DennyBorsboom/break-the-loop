(function () {
  'use strict';
  const presentation = window.LoopSymptoms;
  const D = window.LoopDynamics;
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';
  const budget = 6;
  const treatmentCost = () => 1;
  // Each slider retains its setting when switching intervention types.
  const magnitudes = { node: .25, self: .50, field: .25, edge: .25 };
  const magnitudeLabel = (actionType, amount) => actionType === 'field' ? `β −${amount.toFixed(2)}` : actionType === 'node' ? `${Math.round(amount * 100)} percentage points` : `${Math.round(amount * 100)}% of current strength`;
  const coefficient = value => value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0');
  const forecastCost = 1;
  const undoCost = 1;
  const seed = 271828;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, reducedMotion ? 450 : milliseconds));
  const percent = p => `${Math.round(p * 100)}%`;
  const initialMessages = {
    node: 'Choose a symptom above 10%. Set the one-time intensity reduction with its slider.',
    edge: 'Choose a directed arrow. Set how much of its current strength to remove for the round.',
    field: 'Choose a symptom. Set how far to lower its baseline drive β for the round.',
    self: 'Choose a symptom or its loop. Set how much of its current self-feedback to remove for the round.'
  };

  let model, state, random, history, ledger, purchased, treatmentVersion;
  let type = 'node';
  let target = null;
  let phase = 'playing';
  let turnAnimation = null;
  let celebrationPlayed = false;
  let celebrationTimer = null;
  let exhaustionPromptShown = false;
  let modelTime = 0;
  let timeTrace = [];
  let animationPaused = false;
  let responseProgress = 0;

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function svgElement(tag, attributes) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    return el;
  }
  function activateWithKeyboard(el, callback) {
    el.addEventListener('click', callback);
    el.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); callback(); }
    });
  }
  function setMessage(text, title = '') {
    const message = $('turn-message').lastElementChild;
    message.replaceChildren();
    if (title) message.append(element('strong', 'message-title', title));
    message.append(element('span', 'message-detail', text));
  }
  function targetName(actionType, actionTarget) {
    if (actionType === 'wait') return 'Model time';
    if (actionType === 'edge') {
      const e = model.edges[actionTarget];
      return `${presentation.symptoms[e.a].short} → ${presentation.symptoms[e.b].short}`;
    }
    return presentation.symptoms[actionTarget].short;
  }
  function cacheKey() { return `${treatmentVersion}:${type}:${target}:${magnitudes[type]}`; }
  function validTarget() {
    if (target === null || magnitudes[type] <= 0) return false;
    if (type === 'node') return D.isOn(state, target);
    if (type === 'self') return model.self[target] > 0;
    if (type === 'edge') return !model.edges[target].removed;
    return true;
  }
  function isWon() { return D.isWon(state); }
  function coinsSpent() { return ledger.reduce((sum, entry) => sum + entry.cost, 0); }
  function coinsRemaining() { return budget - coinsSpent(); }
  function coinLabel(amount) { return `${amount} ${amount === 1 ? 'coin' : 'coins'}`; }

  function routedInfluence(edge, a, b) {
    // Presentation routes only: node positions and the mechanistic graph stay
    // fixed. The two upper lanes bypass Loss of interest; the lower outer
    // lane takes Worthlessness -> Appetite below Poor concentration.
    const routes = {
      '0:5': [[530, 15], [600, 130]],
      '5:0': [[790, 120], [450, -5]],
      '5:7': [[750, 205], [760, 395], [635, 405], [500, 420], [320, 405]]
    };
    const controls = routes[`${edge.a}:${edge.b}`];
    if (!controls) return null;
    const first = controls[0], last = controls[controls.length - 1];
    const startLength = Math.hypot(first[0] - a.x, first[1] - a.y);
    const endLength = Math.hypot(b.x - last[0], b.y - last[1]);
    const start = [a.x + (first[0] - a.x) / startLength * 35, a.y + (first[1] - a.y) / startLength * 35];
    const end = [b.x - (b.x - last[0]) / endLength * 38, b.y - (b.y - last[1]) / endLength * 38];
    const points = [...controls, end];
    return `M${start.join(',')} C${points.slice(0, 3).map(p => p.join(',')).join(' ')}${points.length > 3 ? ` C${points.slice(3).map(p => p.join(',')).join(' ')}` : ''}`;
  }

  function drawNetwork(previousState = state, interventionTarget = null) {
    const svg = $('network');
    svg.replaceChildren();
    svg.dataset.state = JSON.stringify(state);
    svg.classList.toggle('edge-mode', type === 'edge');
    {
      const defs = svgElement('defs', {});
      const marker = svgElement('marker', { id: 'influence-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto', markerUnits: 'userSpaceOnUse' });
      marker.append(svgElement('path', { d: 'M0 0L10 5L0 10Z', fill: '#587b8e' }));
      const selfMarker = svgElement('marker', { id: 'self-loop-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto', markerUnits: 'userSpaceOnUse' });
      selfMarker.append(svgElement('path', { d: 'M0 0L10 5L0 10Z', fill: '#6b8564' }));
      defs.append(marker, selfMarker); svg.append(defs);
    }
    const edgesGroup = svgElement('g', { 'aria-label': 'Symptom connections' });
    model.edges.forEach((edge, index) => {
      const a = presentation.symptoms[edge.a], b = presentation.symptoms[edge.b];
      let coords = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      const shape = 'path';
      {
        const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
        const ux = dx / length, uy = dy / length;
        const bend = model.edges.some(e => e.a === edge.b && e.b === edge.a) ? 22 : 0;
        const cx = (a.x + b.x) / 2 - uy * bend, cy = (a.y + b.y) / 2 + ux * bend;
        const startLength = Math.hypot(cx - a.x, cy - a.y), endLength = Math.hypot(b.x - cx, b.y - cy);
        coords = { d: routedInfluence(edge, a, b) || `M${a.x + (cx - a.x) / startLength * 35},${a.y + (cy - a.y) / startLength * 35} Q${cx},${cy} ${b.x - (b.x - cx) / endLength * 38},${b.y - (b.y - cy) / endLength * 38}` };
      }
      const active = D.isOn(state, edge.a) && D.isOn(state, edge.b);
      const line = svgElement(shape, { ...coords,
        class: `edge-visible${active ? ' edge-active' : ''}${edge.removed ? ' edge-removed' : ''}${type === 'edge' && target === index ? ' edge-selected' : ''}`,
        'stroke-width': 1.5 + edge.weight * 5,
        'data-connection': `${edge.a}:${edge.b}`, 'data-weight': edge.weight,
        'aria-label': `${a.short} to ${b.short}, strength ${coefficient(edge.weight)}`,
        ...(!edge.removed ? { 'marker-end': 'url(#influence-arrow)' } : {}) });
      edgesGroup.append(line);
      if (turnAnimation?.stage === 'applied' && turnAnimation.type === 'edge' && turnAnimation.target === index && edge.removed) {
        const removal = svgElement(shape, { ...coords, class: 'edge-removal', 'stroke-width': 5 });
        edgesGroup.append(removal);
        const point = line.getPointAtLength(line.getTotalLength() / 2);
        const cut = svgElement('g', { transform: `translate(${point.x},${point.y})`, class: 'edge-cut', 'aria-hidden': 'true' });
        cut.append(svgElement('circle', { r: 18 }));
        const symbol = svgElement('text', { x: 0, y: 1 });
        symbol.textContent = '×';
        cut.append(symbol);
        edgesGroup.append(cut);
      }
      if (!edge.removed && type === 'edge') {
        const hit = svgElement(shape, { ...coords, class: 'edge-hit', tabindex: '0', role: 'button',
          'aria-label': `Weaken arrow: ${a.short} to ${b.short}, weight ${coefficient(edge.weight)}`, 'aria-pressed': target === index,
          'data-edge': index });
        activateWithKeyboard(hit, () => selectTarget(index));
        hit.addEventListener('pointerenter', () => line.classList.add('edge-hover'));
        hit.addEventListener('pointerleave', () => line.classList.remove('edge-hover'));
        edgesGroup.append(hit);
      }
    });
    svg.append(edgesGroup);
    {
      const loops = svgElement('g', { 'aria-label': 'Self-feedback loops' });
      // Use the free side of each existing node; its position is unchanged.
      const angles = [-145, 0, -155, 165, -90, 0, 0, 180, 180];
      presentation.symptoms.forEach((symptom, index) => {
        const angle = angles[index] * Math.PI / 180;
        const point = (radius, offset) => [symptom.x + Math.cos(angle + offset) * radius, symptom.y + Math.sin(angle + offset) * radius];
        const start = point(40, -.46), first = point(88, -.78), second = point(88, .78), end = point(40, .46);
        const selected = type === 'self' && target === index;
        const loop = svgElement('g', { class: `self-loop${model.self[index] < .30 ? ' self-loop-lowered' : ''}${selected ? ' self-loop-selected' : ''}`,
          'data-self-loop': index, 'data-weight': coefficient(model.self[index]), tabindex: '0', role: 'button',
          'aria-label': `${symptom.short}: self-feedback ${coefficient(model.self[index])}. Select to tune its reduction.`, 'aria-pressed': selected });
        const title = svgElement('title', {});
        title.textContent = `${symptom.short} · Self-feedback αᵢᵢ = ${coefficient(model.self[index])} · Select to tune its reduction`;
        loop.append(title);
        const geometry = { d: `M${start.join(',')} C${first.join(',')} ${second.join(',')} ${end.join(',')}` };
        loop.append(svgElement('path', { ...geometry, class: 'self-loop-path', 'marker-end': 'url(#self-loop-arrow)' }));
        loop.append(svgElement('path', { ...geometry, class: 'self-loop-hit' }));
        activateWithKeyboard(loop, () => {
          if (phase !== 'playing') return;
          type = 'self'; target = index; drawNetwork(); renderSelection();
        });
        loops.append(loop);
      });
      svg.append(loops);
    }
    const nodesGroup = svgElement('g', { 'aria-label': 'Nine depression symptoms' });
    presentation.symptoms.forEach((symptom, index) => {
      const on = D.isOn(state, index);
      const changed = on !== D.isOn(previousState, index);
      const affected = turnAnimation && turnAnimation.type !== 'edge' && turnAnimation.target === index;
      const applied = affected && turnAnimation.stage === 'applied';
      const reactivated = affected && turnAnimation.type === 'node' && !applied && state[index] > turnAnimation.appliedLevel + .005;
      const node = svgElement('g', { transform: `translate(${symptom.x},${symptom.y})`,
        class: `network-node${on ? '' : ' inactive'}${type !== 'edge' && target === index ? ' selected' : ''}${changed ? ' changed' : ''}${interventionTarget === index ? ' intervened' : ''}${applied ? (turnAnimation.type === 'node' ? ' node-intervention' : ' field-intervention') : ''}${reactivated ? ' reactivated' : ''}`,
        tabindex: type === 'edge' ? '-1' : '0', role: 'button', 'aria-label': `${symptom.name}: ${on ? 'active' : 'inactive'}${model.fieldDoses[index] ? `, ${model.fieldDoses[index]} field shifts` : ''}`,
        'aria-pressed': type !== 'edge' && target === index, 'data-node': index });
      const title = svgElement('title', {});
      title.textContent = `${symptom.name} · ${on ? 'Active' : 'Inactive'}`;
      node.append(title);
      node.append(svgElement('circle', { r: 36, class: 'node-halo' }));
      node.append(svgElement('circle', { r: 39, class: 'node-ring' }));
      if (applied || reactivated) node.append(svgElement('circle', { r: 44, class: 'action-wave' }));
      node.append(svgElement('circle', { r: 26, class: 'node-body' }));
      const symbol = svgElement('text', { x: 0, y: -1, class: 'node-symbol', 'aria-hidden': 'true' });
      symbol.textContent = on ? '+' : '−';
      node.append(symbol);
      const label = svgElement('text', { y: 49, class: 'node-label', 'aria-hidden': 'true' });
      label.textContent = symptom.short;
      node.append(label);
      const mini = svgElement('text', { y: 63, class: 'node-mini', 'aria-hidden': 'true' });
      mini.textContent = on ? 'ACTIVE' : 'INACTIVE';
      node.append(mini);
      if (model.fieldDoses[index]) {
        node.append(svgElement('circle', { cx: 24, cy: -20, r: 10, class: 'field-marker' }));
        const marker = svgElement('text', { x: 24, y: -20, class: 'field-marker-text', 'aria-hidden': 'true' });
        marker.textContent = `↓${model.fieldDoses[index]}`;
        node.append(marker);
      }
      if (affected && (applied || turnAnimation.type === 'node')) {
        const callout = svgElement('g', { class: `action-callout${reactivated ? ' reactivation-callout' : ''}`, 'aria-hidden': 'true' });
        callout.append(svgElement('rect', { x: -75, y: -69, width: 150, height: 25, rx: 12.5 }));
        const text = svgElement('text', { x: 0, y: -56 });
        text.textContent = applied ? (turnAnimation.type === 'node' ? `${percent(turnAnimation.beforeLevel)} → ${percent(turnAnimation.appliedLevel)}` : turnAnimation.type === 'self' ? '↻ FEEDBACK LOWERED' : '↓ FIELD LOWERED') : reactivated ? '↑ RISING AGAIN' : 'STILL REDUCED';
        callout.append(text);
        node.append(callout);
      }
      activateWithKeyboard(node, () => { if (type !== 'edge') selectTarget(index); });
      nodesGroup.append(node);
    });
    svg.append(nodesGroup);
    updateDynamicVisuals();
  }

  function levelColour(level) {
    if (level <= D.settings.greenLimit) return '#92b283';
    const stops = [[146, 178, 131], [218, 200, 155], [212, 121, 102]];
    const position = (level - D.settings.greenLimit) / (1 - D.settings.greenLimit) * 2;
    const index = Math.min(1, Math.floor(position)), mix = position - index;
    return `rgb(${stops[index].map((v, i) => Math.round(v + (stops[index + 1][i] - v) * mix)).join(',')})`;
  }

  function updateDynamicVisuals() {
    const drift = D.drift(model, state);
    $('network').dataset.state = JSON.stringify(state);
    $('network').querySelectorAll('[data-node]').forEach(node => {
      const index = Number(node.dataset.node), level = state[index], green = !D.isOn(state, index);
      node.classList.toggle('inactive', green);
      node.dataset.level = level.toFixed(6);
      node.setAttribute('aria-label', `${presentation.symptoms[index].name}: ${(level * 100).toFixed(1)}% intensity${green ? ', green' : ''}${model.fieldDoses[index] ? `, ${model.fieldDoses[index]} field shifts` : ''}`);
      node.querySelector('title').textContent = `${presentation.symptoms[index].name} · ${(level * 100).toFixed(1)}% · ${green ? 'Green' : drift[index] < -.002 ? 'Fading' : drift[index] > .002 ? 'Rising' : 'Steady'}`;
      node.querySelector('.node-body').style.fill = levelColour(level);
      const rounded = Math.round(level * 100);
      node.querySelector('.node-symbol').textContent = !green && rounded === 10 ? '>10%' : `${rounded}%`;
      node.querySelector('.node-mini').textContent = green ? 'GREEN' : drift[index] < -.002 ? '↓ FADING' : drift[index] > .002 ? '↑ RISING' : 'STEADY';
      const callout = node.querySelector('.action-callout text');
      if (callout && turnAnimation?.stage === 'response' && turnAnimation.type === 'node') {
        const rising = level > turnAnimation.appliedLevel + .005;
        node.classList.toggle('reactivated', rising);
        node.querySelector('.action-callout').classList.toggle('reactivation-callout', rising);
        callout.textContent = rising ? '↑ RISING AGAIN' : 'STILL REDUCED';
      }
    });
    renderTime();
  }

  function renderTime() {
    const running = phase === 'busy' && turnAnimation?.stage === 'response';
    $('model-time').textContent = `t = ${modelTime.toFixed(1)}`;
    $('time-status').textContent = phase === 'won' ? 'All green · clock stopped' : phase === 'exhausted' ? 'Round complete' : running ? animationPaused ? 'Paused · resume to continue' : 'Time is passing' : phase === 'busy' ? 'Move applied · time paused' : 'Paused · choose a move';
    $('watch-time').disabled = phase !== 'playing';
    $('pause-time').disabled = !running;
    $('pause-time').textContent = animationPaused ? '▷ Resume' : 'Ⅱ Pause';
    $('pause-time').setAttribute('aria-label', animationPaused ? 'Resume the model response' : 'Pause the model response');
    $('time-fill').style.width = `${responseProgress * 100}%`;
    document.querySelector('.time-track').setAttribute('aria-valuenow', String(Math.round(responseProgress * 100)));
    $('mean-level').textContent = percent(D.mean(state));
    const extent = Math.max(modelTime, 1);
    $('level-trace-line').setAttribute('d', timeTrace.map((sample, index) => `${index ? 'L' : 'M'}${(sample.time / extent * 600).toFixed(1)},${(50 - sample.mean * 48).toFixed(1)}`).join(' '));
    $('level-trace').setAttribute('aria-label', `Average symptom intensity over model time, now ${percent(D.mean(state))} at time ${modelTime.toFixed(1)}`);
  }

  function renderModelChoice() {
    document.body.classList.add('continuous-model');
    $('model-summary').textContent = 'Park, Waldorp & Vasconcelos · Continuous symptom dynamics, self-feedback and directed influences.';
    $('time-panel').hidden = false;
    $('continuous-key').hidden = false;
    $('activity-label').textContent = 'SYMPTOMS ABOVE 10%';
    $('activity-goal').textContent = 'All nine at 10% or below to win.';
    $('budget-costs').textContent = 'Every intervention costs 1 coin, at any strength.';
    $('timing-note').textContent = 'Watch up to 20 model-time units after treatment. All nine at ≤ 10% ends the round.';
  }

  function renderStats() {
    const remaining = coinsRemaining();
    const spent = budget - remaining;
    $('coin-count').replaceChildren(document.createTextNode(`${remaining} `), element('span', 'metric-muted', `/ ${budget}`));
    const coins = $('coins');
    coins.replaceChildren();
    coins.setAttribute('aria-label', `${remaining} coins remaining`);
    for (let i = 0; i < budget; i++) coins.append(element('span', `coin${i >= remaining ? ' spent' : ''}`));
    const count = D.activeCount(state);
    $('active-count').replaceChildren(document.createTextNode(String(count)), element('span', 'metric-muted', ' / 9'));
    $('state-tag').textContent = count === 0 ? 'All green' : count <= 2 ? 'Almost there' : count <= 5 ? 'Changing' : 'High activity';
    $('state-tag').classList.toggle('low', count <= 2);
    const green = D.N - count;
    $('recovery-count').replaceChildren(document.createTextNode(String(green)), element('span', 'metric-muted', ` / ${D.N}`));
    $('recovery-fill').style.width = `${green / D.N * 100}%`;
    document.querySelector('.outlook-track').setAttribute('aria-valuenow', String(green));
    $('move-count').textContent = `${spent} ${spent === 1 ? 'coin' : 'coins'} spent`;
    $('network-badge').textContent = phase === 'busy' ? (turnAnimation?.stage === 'applied' ? 'MOVE APPLIED' : animationPaused ? 'TIME PAUSED' : 'NETWORK EVOLVING') : phase === 'won' ? 'LOOP BROKEN' : phase === 'exhausted' ? 'ROUND COMPLETE' : 'YOUR MOVE';
    document.body.classList.toggle('busy', phase === 'busy');
    $('restart').disabled = phase === 'busy';
    $('undo').disabled = !history.length || phase === 'busy' || remaining < undoCost;
    $('undo').title = !history.length ? 'No actions to undo' : remaining < undoCost ? 'No coins left for undo' : 'Undo costs 1 coin. Earlier spending stays spent.';
    renderTime();
  }

  function renderForecast() {
    const area = $('forecast-result');
    const cached = validTarget() ? purchased.get(cacheKey()) : undefined;
    area.replaceChildren(); area.hidden = !cached;
    if (!cached) return;
    area.append(element('p', 'forecast-title', `FORECAST · ${magnitudeLabel(type, magnitudes[type])}`));
    const comparison = element('div', 'forecast-comparison');
    for (const [label, probability] of [['Without this move', cached.baseline], ['With this move', cached.projected]]) {
      const column = element('div');
      column.append(element('strong', '', percent(probability)), element('span', '', label));
      comparison.append(column);
    }
    area.append(comparison,
      element('p', 'forecast-levels', `Expected average intensity: ${percent(cached.baselineMean)} → ${percent(cached.projectedMean)} with this move.`),
      element('p', '', `Estimated all-green probability at t + ${D.settings.forecastTime}, using ${cached.paths} simulated paths per scenario. This forecast applies to the selected strength. Zero successes does not prove impossibility.`));
  }

  function renderSelection() {
    document.querySelectorAll('[data-type]').forEach(button => {
      const selected = button.dataset.type === type;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = phase !== 'playing';
    });
    document.querySelectorAll('[data-magnitude]').forEach(slider => {
      const actionType = slider.dataset.magnitude;
      slider.disabled = phase !== 'playing';
      $('magnitude-' + actionType + '-value').textContent = magnitudeLabel(actionType, magnitudes[actionType]);
      slider.setAttribute('aria-valuetext', magnitudeLabel(actionType, magnitudes[actionType]));
    });
    const amount = magnitudes[type], remaining = coinsRemaining();
    const hasTarget = target !== null;
    $('target-kicker').textContent = type === 'edge' ? 'SELECTED CONNECTION' : 'SELECTED SYMPTOM';
    $('target-name').textContent = hasTarget ? targetName(type, target) : 'Where will you intervene?';
    let description = initialMessages[type], detail = '';
    if (hasTarget) {
      if (type === 'node') {
        const after = D.intervene(D.cloneModel(model), state, type, target, amount)[target];
        description = D.isOn(state, target) ? `Intensity: ${percent(state[target])} → ${percent(after)}. Reduce by up to ${Math.round(amount * 100)} percentage points, stopping at 10%. This changes its state once; it can rise or fade again.` : 'This symptom is already green (≤ 10%). Choose a symptom above 10%.';
      } else if (type === 'edge') {
        const before = model.edges[target].weight;
        description = `Arrow strength: ${coefficient(before)} → ${coefficient(before * (1 - amount))}. Weaken this directed influence by ${Math.round(amount * 100)}% of its current strength. At 100%, remove it. A reverse arrow is separate.`;
      } else if (type === 'self') {
        const before = model.self[target];
        description = `Self-feedback: ${coefficient(before)} → ${coefficient(before * (1 - amount))}. Reduce by ${Math.round(amount * 100)}% of its current strength. Its intensity does not change immediately.`;
      } else {
        description = `Baseline drive β: ${coefficient(model.thresholds[target])} → ${coefficient(model.thresholds[target] - amount)}. Lower by ${amount.toFixed(2)} without resetting its current intensity.`;
      }
      detail = `${type === 'node' ? 'One-time state change' : 'Lasts for this round'} · 1 coin`;
    }
    if (phase === 'busy' && turnAnimation) {
      $('target-kicker').textContent = turnAnimation.stage === 'applied' ? 'YOUR MOVE HAS BEEN APPLIED' : 'NOW THE NETWORK RESPONDS';
      if (turnAnimation.stage === 'applied') {
        description = turnAnimation.description;
        detail = '1 coin spent · Time paused to show your move';
      } else {
        description = animationPaused ? 'The clock and intensities are paused. Resume to continue the same response.' : 'Watch symptoms fade or rebound under the changed model.';
        detail = `t = ${modelTime.toFixed(1)} · ${turnAnimation.type === 'wait' ? 'No treatment or coin charge' : 'Treatment applied'}`;
      }
    }
    if (phase === 'won') {
      $('target-kicker').textContent = 'ROUND COMPLETE';
      $('target-name').textContent = 'All nine nodes are green';
      description = 'You earned the Loop Breaker award. Replay to explore another strategy.';
      detail = `${coinLabel(coinsSpent())} spent · ${remaining} saved`;
    }
    $('target-description').textContent = description;
    $('target-detail').textContent = detail; $('target-detail').hidden = !detail;
    const enabled = validTarget() && phase === 'playing';
    $('apply').disabled = !enabled || remaining < 1;
    $('apply-label').textContent = phase === 'busy' ? 'Network responding…' : phase === 'won' ? 'Loop broken' : phase === 'exhausted' ? 'No coins left' : amount <= 0 ? 'Choose a strength above zero' : !validTarget() ? 'Select an eligible target' : type === 'node' ? 'Reduce intensity' : type === 'edge' ? (amount === 1 ? 'Remove arrow' : 'Weaken arrow') : type === 'self' ? 'Reduce self-feedback' : 'Lower baseline drive';
    const cached = purchased.has(cacheKey());
    $('buy-forecast').disabled = !enabled || remaining < forecastCost || cached;
    $('buy-forecast').firstElementChild.lastChild.textContent = cached ? ' Forecast purchased' : ' Buy a forecast';
    $('forecast-note').textContent = cached ? 'Purchased for this target and strength. Moving the slider selects a different forecast.' : remaining === 1 ? 'A forecast uses your last coin, leaving none for treatment.' : 'Optional: spend 1 coin to preview this target and strength.';
    renderForecast();
  }

  function renderHistory() {
    const list = $('history'); list.replaceChildren();
    if (!ledger.length) {
      list.append(element('div', 'history-empty', 'Your first intervention starts the story.')); return;
    }
    ledger.forEach((entry, index) => {
      const row = element('div', `history-row${entry.undone ? ' undone-action' : ''}`);
      row.append(element('span', 'history-number', String(index + 1)));
      const description = element('div', 'history-description');
      const label = entry.kind === 'undo' ? 'Undo' : entry.kind === 'forecast' ? 'Forecast' : entry.type === 'node' ? 'Intensity reduced' : entry.type === 'edge' ? 'Arrow weakened' : entry.type === 'self' ? 'Self-feedback reduced' : 'Baseline drive lowered';
      description.append(element('strong', '', `${entry.kind === 'wait' ? 'Watched time pass' : `${label} · ${targetName(entry.type, entry.target)}`}${entry.undone ? ' · undone' : ''}`));
      const strength = entry.magnitude === undefined ? '' : ` · ${magnitudeLabel(entry.type, entry.magnitude)}`;
      let detail = `${coinLabel(entry.cost)}${strength}`, outcome = 'Responding…';
      if (entry.kind === 'undo') { detail += ' · Earlier spending stays spent'; outcome = 'Undo fee'; }
      else if (entry.kind === 'forecast') { detail += ' · Network and clock unchanged'; outcome = `${percent(entry.forecast.projected)} predicted`; }
      else if (entry.finalState !== undefined) {
        detail += ` · t = ${entry.beforeTime.toFixed(1)} → ${entry.finalTime.toFixed(1)} · average intensity ${percent(D.mean(entry.beforeState))} → ${percent(D.mean(entry.finalState))}`;
        outcome = `${D.N - D.activeCount(entry.finalState)} / 9 green`;
      }
      description.append(element('small', '', detail));
      row.append(description, element('span', 'history-activity', outcome)); list.append(row);
    });
  }

  function renderResult() {
    const result = $('result');
    result.replaceChildren();
    result.hidden = phase !== 'won' && phase !== 'exhausted';
    result.classList.toggle('exhausted', phase === 'exhausted');
    if (result.hidden) { renderExhaustionPrompt(); return; }
    if (phase === 'won') {
      const tips = ledger.filter(entry => entry.kind === 'forecast').length;
      const undos = ledger.filter(entry => entry.kind === 'undo').length;
      result.append(element('h3', '', 'You broke the loop.'), element('p', '', `All nine nodes are green. You spent ${coinsSpent()} of ${budget} coins, including ${tips} ${tips === 1 ? 'forecast' : 'forecasts'} and ${undos} ${undos === 1 ? 'undo' : 'undos'}. Your Loop Breaker award is yours!`));
    } else result.append(element('h3', '', 'Out of coins.'), element('p', '', 'Your coins are spent. Play again to try a different path.'));
    const again = element('button', phase === 'exhausted' ? 'primary-button' : 'text-button', 'Play again');
    again.type = 'button';
    again.addEventListener('click', restart);
    result.append(again);
    renderExhaustionPrompt();
  }

  function renderExhaustionPrompt() {
    const dialog = $('round-over-dialog');
    if (phase !== 'exhausted') {
      exhaustionPromptShown = false;
      if (dialog.open) dialog.close();
      return;
    }
    if (exhaustionPromptShown) return;
    exhaustionPromptShown = true;
    $('round-over-description').textContent = `You’ve spent all ${budget} treatment coins. Try a different path to get the whole network green.`;
    if ($('learn-dialog').open) $('learn-dialog').close();
    dialog.showModal();
  }

  function renderCelebration() {
    const won = phase === 'won';
    const card = document.querySelector('.network-card');
    const particles = $('victory-confetti');
    $('victory-award').hidden = !won;
    card.classList.toggle('won', won);
    if (!won) {
      if (celebrationTimer !== null) clearTimeout(celebrationTimer);
      celebrationTimer = null;
      celebrationPlayed = false;
      particles.replaceChildren();
      return;
    }
    $('award-score').textContent = `${coinLabel(coinsSpent())} spent · ${budget - coinsSpent()} saved`;
    if (celebrationPlayed) return;
    celebrationPlayed = true;
    if (!reducedMotion) {
      const colors = ['#92b283', '#7598a9', '#cba951', '#d9c37e', '#315e3e'];
      const width = Math.min(card.clientWidth * .45, 370);
      for (let i = 0; i < 36; i++) {
        const angle = i * 2.399963;
        const piece = element('span', 'prize-confetti');
        const burstX = Math.cos(angle) * width * (.5 + (i % 4) / 6);
        piece.style.setProperty('--burst-x', `${burstX}px`);
        piece.style.setProperty('--burst-y', `${-70 - Math.abs(Math.sin(angle)) * 170}px`);
        piece.style.setProperty('--fall-x', `${burstX * 1.25}px`);
        piece.style.setProperty('--fall-y', `${250 + (i % 5) * 55}px`);
        piece.style.setProperty('--spin', `${180 + i * 37}deg`);
        piece.style.backgroundColor = colors[i % colors.length];
        piece.style.animationDelay = `${(i % 6) * .035}s`;
        if (i % 3 === 0) piece.classList.add('round-confetti');
        particles.append(piece);
      }
      celebrationTimer = setTimeout(() => { particles.replaceChildren(); celebrationTimer = null; }, 3500);
    }
    const bounds = card.getBoundingClientRect();
    if (bounds.top < 16 || bounds.bottom > window.innerHeight - 16) {
      card.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' });
    }
  }

  function render(previousState = state, interventionTarget = null) {
    renderModelChoice();
    drawNetwork(previousState, interventionTarget);
    renderStats(); renderSelection(); renderHistory(); renderResult(); renderCelebration();
  }

  function selectTarget(index) {
    if (phase === 'busy') return;
    target = index;
    drawNetwork(); renderSelection();
  }

  function captureDynamic() {
    return { model: D.cloneModel(model), state: [...state], random: random.snapshot(),
      time: modelTime, trace: timeTrace.map(sample => ({ ...sample })),
      purchased: [...purchased], version: treatmentVersion };
  }

  async function animateDynamic(entry, duration) {
    const startTime = modelTime;
    const response = D.trajectory(model, state, random, duration, true);
    animationPaused = false;
    turnAnimation = { type: entry.type, target: entry.target, stage: 'response', appliedLevel: entry.appliedLevel };
    timeTrace.push({ time: modelTime, mean: D.mean(state) });
    drawNetwork(); renderStats(); renderSelection();
    for (let index = 1; index < response.samples.length; index++) {
      // Reduced motion changes presentation only, never the simulated path.
      if (reducedMotion && index % 20 !== 0 && index !== response.samples.length - 1) continue;
      while (animationPaused || document.hidden || $('learn-dialog').open) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      const sample = response.samples[index];
      state = [...sample.state]; modelTime = startTime + sample.time;
      responseProgress = sample.time / duration;
      timeTrace.push({ time: modelTime, mean: D.mean(state) });
      if (timeTrace.length > 800) timeTrace = timeTrace.filter((_, i) => i % 2 === 0 || i === timeTrace.length - 1);
      updateDynamicVisuals(); renderStats(); renderSelection();
      await new Promise(resolve => setTimeout(resolve, reducedMotion ? 180 : 50));
    }
    state = [...response.state]; modelTime = startTime + response.elapsed;
    entry.finalState = [...state]; entry.finalTime = modelTime;
    history.push(entry); turnAnimation = null;
    phase = isWon() ? 'won' : coinsRemaining() <= 0 ? 'exhausted' : 'playing';
    setMessage(phase === 'won' ? 'All nine intensities are at 10% or below together. You earned the Loop Breaker award!' : `Time advanced to ${modelTime.toFixed(1)}. Average intensity is ${percent(D.mean(state))}; ${9 - D.activeCount(state)} of nine nodes are green. Choose a move or watch more time pass.`, phase === 'won' ? 'You broke the loop.' : 'Network response complete · time paused');
    render();
  }

  async function applyDynamicTreatment() {
    const amount = magnitudes[type];
    const entry = { kind: 'treatment', type, target, magnitude: amount, cost: 1,
      before: captureDynamic(), beforeState: [...state], beforeTime: modelTime };
    const beforeParameter = type === 'edge' ? model.edges[target].weight : type === 'self' ? model.self[target] : model.thresholds[target];
    ledger.push(entry); phase = 'busy'; responseProgress = 0;
    state = D.intervene(model, state, type, target, amount);
    if (type === 'node') entry.appliedLevel = state[target];
    const description = type === 'node' ? `Intensity reduced from ${percent(entry.beforeState[target])} to ${percent(state[target])}. It can rise or fade when time resumes.` : type === 'edge' ? `Arrow strength: ${coefficient(beforeParameter)} → ${coefficient(model.edges[target].weight)}. Only the selected direction changed.` : type === 'self' ? `Self-feedback: ${coefficient(beforeParameter)} → ${coefficient(model.self[target])}. Current intensity stays unchanged.` : `Baseline drive β: ${coefficient(beforeParameter)} → ${coefficient(model.thresholds[target])}. Current intensity stays unchanged.`;
    treatmentVersion++; purchased.clear();
    turnAnimation = { type, target, stage: 'applied', beforeLevel: entry.beforeState[target], appliedLevel: entry.appliedLevel, description };
    setMessage(description, `✓ ${targetName(type, target)} · ${magnitudeLabel(type, amount)} · 1 coin spent`);
    render();
    await sleep(1600);
    await animateDynamic(entry, D.settings.responseTime);
  }

  async function watchTime() {
    if (phase !== 'playing') return;
    const entry = { kind: 'wait', type: 'wait', target: null, cost: 0,
      before: captureDynamic(), beforeState: [...state], beforeTime: modelTime };
    ledger.push(entry); phase = 'busy'; responseProgress = 0;
    treatmentVersion++; purchased.clear();
    setMessage('No intervention is applied and no coin is spent. Watch the network evolve under its current parameters.', 'Letting time pass · +10 model-time units');
    render();
    await animateDynamic(entry, D.settings.watchTime);
  }

  async function applyTreatment() {
    if (phase !== 'playing' || !validTarget() || coinsRemaining() < 1) return;
    await applyDynamicTreatment();
  }

  function buyForecast() {
    if (phase !== 'playing' || !validTarget() || coinsRemaining() < forecastCost || purchased.has(cacheKey())) return;
    const before = captureDynamic();
    const forecast = D.forecast(model, state, type, target, D.settings.forecastPaths, magnitudes[type]);
    purchased.set(cacheKey(), forecast);
    const entry = { kind: 'forecast', type, target, magnitude: magnitudes[type], cost: forecastCost, forecast, before };
    history.push(entry); ledger.push(entry);
    if (coinsSpent() >= budget) phase = 'exhausted';
    setMessage(`Estimated ${percent(forecast.projected)} all-green probability at t + ${D.settings.forecastTime}; expected average intensity ${percent(forecast.projectedMean)}. The clock and round’s random sequence have not advanced.`, 'Forecast purchased · 1 coin');
    render();
  }

  function resetModel() {
    model = D.createModel(); state = D.initialState(); random = D.randomGenerator(seed);
    history = []; ledger = []; purchased = new Map(); treatmentVersion = 0; phase = 'playing'; turnAnimation = null;
    modelTime = 0; timeTrace = [{ time: 0, mean: D.mean(state) }];
    animationPaused = false; responseProgress = 0;
  }

  function restart() {
    if (phase === 'busy') return;
    resetModel(); target = null; type = 'node';
    setMessage('A fresh start, with the same network and random sequence. Choose your first intervention.');
    render();
  }

  function undo() {
    if (phase === 'busy' || !history.length || coinsRemaining() < undoCost) return;
    const removed = history.pop(); removed.undone = true;
    ledger.push({ kind: 'undo', type: removed.type, target: removed.target, cost: undoCost });
    const before = removed.before;
    model = D.cloneModel(before.model); state = [...before.state]; random.restore(before.random);
    modelTime = before.time; timeTrace = before.trace.map(sample => ({ ...sample }));
    purchased = new Map(before.purchased); treatmentVersion = before.version;
    responseProgress = 0; animationPaused = false; turnAnimation = null; target = null;
    phase = coinsRemaining() <= 0 ? 'exhausted' : isWon() ? 'won' : 'playing';
    setMessage('The last action, clock and random sequence are restored. Earlier spending stays spent.', 'Undo applied · 1 coin spent');
    render();
  }

  document.querySelectorAll('[data-type]').forEach(button => button.addEventListener('click', () => {
    if (phase === 'busy') return;
    type = button.dataset.type; target = null;
    drawNetwork(); renderSelection();
  }));
  document.querySelectorAll('[data-magnitude]').forEach(slider => slider.addEventListener('input', () => {
    if (phase !== 'playing') return;
    const actionType = slider.dataset.magnitude;
    magnitudes[actionType] = Number(slider.value);
    if (type !== actionType) { type = actionType; target = null; }
    drawNetwork(); renderSelection();
  }));
  $('watch-time').addEventListener('click', watchTime);
  $('pause-time').addEventListener('click', () => {
    if (phase !== 'busy' || turnAnimation?.stage !== 'response') return;
    animationPaused = !animationPaused;
    renderStats(); renderSelection();
  });
  $('apply').addEventListener('click', applyTreatment);
  $('buy-forecast').addEventListener('click', buyForecast);
  $('restart').addEventListener('click', restart);
  $('undo').addEventListener('click', undo);
  $('play-again').addEventListener('click', () => {
    restart();
    document.querySelector('.network-card').scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' });
    $('network').querySelector('[data-node="0"]').focus({ preventScroll: true });
  });
  $('review-round').addEventListener('click', () => $('round-over-dialog').close());
  const dialog = $('learn-dialog');
  document.querySelectorAll('.learn-trigger').forEach(button => button.addEventListener('click', () => dialog.showModal()));
  $('close-learn').addEventListener('click', () => dialog.close());
  $('back-to-game').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  resetModel();
  setMessage('Choose a treatment, or Watch +10 to see how intensities evolve. The clock pauses between moves.');
  render();
})();
