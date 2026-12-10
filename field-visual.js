(function () {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  function svg(tag, attributes, text) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  // A separate source box points into the symptom. The signed meter has a
  // fixed centre at zero and a compressed magnitude scale, so large fields fit.
  function create({ x, y, value, label, side = 1, radius = 29, simple = false,
    selected = false, changed = false, onSelect, data = {} }) {
    const direction = value > 0 ? 'upward' : value < 0 ? 'downward' : 'neutral';
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    const number = `${sign}${Math.abs(value).toFixed(2)}`;
    const group = svg('g', { transform: `translate(${x},${y})`,
      class: `external-field field-${direction}${selected ? ' field-selected' : ''}${changed ? ' field-changed' : ''}`,
      role: onSelect ? 'button' : 'img', ...(onSelect ? { tabindex: 0, 'aria-pressed': selected } : {}),
      'aria-label': `Outside influence on ${label}: ${number}, ${direction}${changed ? ', lowered by treatment' : ''}${onSelect ? '. Select this outside influence.' : ''}`,
      'data-value': value, 'data-direction': direction, ...data });
    group.append(svg('title', {}, `Outside influence on ${label} · β = ${number} · ${value > 0 ? 'Pushes intensity up' : value < 0 ? 'Pushes intensity down' : 'No baseline push'}${changed ? ' · Lowered by treatment' : ''}`));
    const end = radius;
    group.append(svg('path', { d: `M${side*41},-8 L${side*end},-2`, class: 'external-field-link' }));
    group.append(svg('path', { d: `M${side*end},-2 L${side*(end+7)},-7 L${side*(end+7)},1 Z`, class: 'external-field-arrow' }));
    const box = svg('g', { transform: `translate(${side*64},-8)` });
    box.append(svg('rect', { x: -23, y: -14, width: 46, height: 28, rx: 6, class: 'external-field-box' }));
    box.append(svg('text', { x: 0, y: -2, class: 'external-field-value', 'aria-hidden': 'true' }, simple ? value > 0 ? '↑' : value < 0 ? '↓' : '0' : number));
    box.append(svg('path', { d: 'M-17 7H17 M0 3V11', class: 'external-field-zero' }));
    // Soft compression is strictly increasing: no treatment is hidden by a
    // clipped meter. Sign is conveyed by position, colour and arrow/text.
    const extent = Math.abs(value) / (1 + Math.abs(value)) * 17;
    box.append(svg('rect', { x: value < 0 ? -extent : 0, y: 5, width: extent, height: 4, rx: 1, class: 'external-field-meter' }));
    group.append(box);
    if (onSelect) {
      group.addEventListener('click', onSelect);
      group.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(); }
      });
    }
    return group;
  }
  window.LoopFieldVisual = { create };
})();
