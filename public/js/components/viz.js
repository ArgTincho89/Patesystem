// SVG visualizations: flow (Sankey) diagram, rolling figures and the chart kit.
const Viz = {
  NS: 'http://www.w3.org/2000/svg',
  uid: 0,

  reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  isPrivate() {
    return localStorage.getItem('pate_hide_income') === 'true';
  },

  el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(this.NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      node.setAttribute(key, value);
    });
    if (parent) parent.appendChild(node);
    return node;
  },

  locale() {
    return localStorage.getItem('pate_locale') || 'es-AR';
  },

  // Whole units, for figures where cents only add noise.
  moneyShort(value, currency) {
    try {
      return new Intl.NumberFormat(this.locale(), { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
    } catch {
      return formatearMoneda(value, currency);
    }
  },

  moneyCompact(value, currency) {
    try {
      return new Intl.NumberFormat(this.locale(), { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(value);
    } catch {
      return formatearMoneda(value, currency);
    }
  },

  percent(part, total) {
    if (!total) return '0 %';
    const value = (part / total) * 100;
    return `${value < 1 && value > 0 ? value.toFixed(1) : Math.round(value)} %`;
  },

  // Re-renders a chart whenever its container width changes. The first render
  // receives `first = true` so it can play the entrance animation once.
  responsive(container, render) {
    let lastWidth = 0;
    let first = true;
    const run = () => {
      if (!container.isConnected) return;
      const width = Math.floor(container.clientWidth);
      if (!width || Math.abs(width - lastWidth) < 2) return;
      lastWidth = width;
      render(width, first);
      first = false;
    };
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        if (!container.isConnected) {
          observer.disconnect();
          return;
        }
        run();
      });
      observer.observe(container);
    }
    requestAnimationFrame(run);
  },

  // Shared floating tooltip for charts.
  tip: null,
  showTip(html, clientX, clientY) {
    if (!this.tip) {
      this.tip = create('div', { className: 'viz-tip', role: 'status' });
      document.body.appendChild(this.tip);
    }
    this.tip.innerHTML = html;
    this.tip.classList.add('is-visible');
    const rect = this.tip.getBoundingClientRect();
    let x = clientX + 14;
    let y = clientY - rect.height - 12;
    if (x + rect.width > window.innerWidth - 8) x = clientX - rect.width - 14;
    if (x < 8) x = 8;
    if (y < 8) y = clientY + 16;
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  },
  hideTip() {
    this.tip?.classList.remove('is-visible');
  },

  escape(text) {
    return String(text).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
  },

  // ---------------------------------------------------------------------------
  // Flow diagram: sources on the left stream into destinations on the right.
  // data = { sources: [{ id, label, value, color }], targets: [...], currency }
  sankey(container, data) {
    container.classList.add('sankey');
    const id = `sk${++this.uid}`;
    const state = { raf: 0, visible: true };
    const totalSources = data.sources.reduce((sum, node) => sum + node.value, 0);
    const totalTargets = data.targets.reduce((sum, node) => sum + node.value, 0);
    if (!totalSources || !totalTargets) return;

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(entries => {
        state.visible = entries.some(entry => entry.isIntersecting);
        if (!container.isConnected) io.disconnect();
      });
      io.observe(container);
    }

    this.responsive(container, (width, first) => {
      cancelAnimationFrame(state.raf);
      container.querySelector('svg')?.remove();
      const compact = width < 600;
      const height = compact ? 300 : 352;
      const nodeWidth = compact ? 8 : 10;
      const leftLabel = compact ? 82 : 128;
      const rightLabel = compact ? 112 : 176;
      const xLeft = leftLabel;
      const xRight = width - rightLabel - nodeWidth;
      const gap = compact ? 9 : 12;
      const maxNodes = Math.max(data.sources.length, data.targets.length);
      const scale = (height - 16 - gap * (maxNodes - 1)) / totalTargets;
      const flowScale = totalTargets / totalSources;

      const layout = (nodes, factor) => {
        const used = nodes.reduce((sum, node) => sum + node.value * factor * scale, 0) + gap * (nodes.length - 1);
        let y = (height - used) / 2;
        return nodes.map(node => {
          const h = Math.max(2, node.value * factor * scale);
          const item = { ...node, y, h, out: y, in: y };
          y += h + gap;
          return item;
        });
      };
      const left = layout(data.sources, flowScale);
      const right = layout(data.targets, 1);

      const flows = [];
      left.forEach((source, si) => {
        right.forEach((target, ti) => {
          const value = (source.value / totalSources) * target.value;
          const h = value * scale;
          flows.push({ si, ti, value, h, ys: source.out, yt: target.in });
          source.out += h;
          target.in += h;
        });
      });

      const svg = this.el('svg', {
        viewBox: `0 0 ${width} ${height}`, width, height,
        class: `sankey-svg${first && !this.reducedMotion() ? ' is-entering' : ''}`,
        role: 'img',
        'aria-label': `Flujo del mes: ${data.sources.map(node => node.label).join(', ')} hacia ${data.targets.map(node => node.label).join(', ')}`
      });
      const defs = this.el('defs', {}, svg);
      const linkLayer = this.el('g', { class: 'sankey-links' }, svg);
      const particleLayer = this.el('g', { class: 'sankey-particles', 'aria-hidden': 'true' }, svg);
      const nodeLayer = this.el('g', { class: 'sankey-nodes' }, svg);

      const xs = xLeft + nodeWidth;
      const xt = xRight;
      const xm = (xs + xt) / 2;

      flows.forEach((flow, index) => {
        if (flow.h < 0.4) return;
        const source = left[flow.si];
        const target = right[flow.ti];
        const gradientId = `${id}-g${index}`;
        const gradient = this.el('linearGradient', { id: gradientId, gradientUnits: 'userSpaceOnUse', x1: xs, y1: 0, x2: xt, y2: 0 }, defs);
        this.el('stop', { offset: '0', 'stop-color': source.color }, gradient);
        this.el('stop', { offset: '0.35', 'stop-color': source.color }, gradient);
        this.el('stop', { offset: '1', 'stop-color': target.color }, gradient);
        const { ys, yt, h } = flow;
        const d = `M${xs},${ys} C${xm},${ys} ${xm},${yt} ${xt},${yt} L${xt},${yt + h} C${xm},${yt + h} ${xm},${ys + h} ${xs},${ys + h} Z`;
        const path = this.el('path', { d, fill: `url(#${gradientId})`, class: 'sankey-link' }, linkLayer);
        path.dataset.s = flow.si;
        path.dataset.t = flow.ti;
        path.dataset.flow = index;
      });

      const nodeGroup = (node, side, index) => {
        const group = this.el('g', {
          class: `sankey-node sankey-node-${side}`,
          tabindex: '0',
          'aria-label': `${node.label}: ${this.isPrivate() ? 'importe oculto' : this.moneyShort(node.value, data.currency)}, ${this.percent(node.value, side === 'l' ? totalSources : totalTargets)}`
        }, nodeLayer);
        group.dataset.side = side;
        group.dataset.index = index;
        const x = side === 'l' ? xLeft : xRight;
        this.el('rect', { x, y: node.y, width: nodeWidth, height: node.h, rx: Math.min(3, nodeWidth / 2), fill: node.color, class: 'sankey-bar' }, group);
        this.el('rect', { x: side === 'l' ? 0 : xRight, y: node.y - 3, width: side === 'l' ? xLeft + nodeWidth : width - xRight, height: node.h + 6, fill: 'transparent' }, group);
        return group;
      };
      const leftGroups = left.map((node, index) => nodeGroup(node, 'l', index));
      const rightGroups = right.map((node, index) => nodeGroup(node, 'r', index));

      // Labels: keep them legible by relaxing overlaps along the column.
      // Each label is two lines (name, amount); blocks never overlap and stay inside the chart.
      // When a column has too many nodes for two-line blocks, labels fall back to one line.
      const placeLabels = (nodes, groups, side) => {
        const block = compact ? 31 : 35;
        const topLimit = compact ? 12 : 14;
        const bottomLimit = height - (compact ? 16 : 18);
        const count = nodes.length;
        const room = bottomLimit - topLimit;
        const fit = count > 1 ? Math.min(block, room / (count - 1)) : block;
        const inline = fit < block - 4;
        const step = inline ? Math.max(15, fit) : fit;
        const centers = nodes.map(node => node.y + node.h / 2);
        for (let k = 0; k < count; k++) centers[k] = Math.max(centers[k], k ? centers[k - 1] + step : topLimit);
        if (count && centers[count - 1] > bottomLimit) {
          centers[count - 1] = bottomLimit;
          for (let k = count - 2; k >= 0; k--) centers[k] = Math.min(centers[k], centers[k + 1] - step);
        }
        nodes.forEach((node, index) => {
          const x = side === 'l' ? xLeft - 10 : xRight + nodeWidth + 10;
          const text = this.el('text', { x, y: inline ? centers[index] + 4 : centers[index] - 2, class: 'sankey-label', 'text-anchor': side === 'l' ? 'end' : 'start' }, groups[index]);
          const maxChars = side === 'l' ? (compact ? 10 : 16) : (compact ? 13 : 20);
          const name = node.label.length > maxChars ? `${node.label.slice(0, maxChars - 1)}…` : node.label;
          this.el('tspan', { class: 'sankey-name' }, text).textContent = inline ? `${name} ` : name;
          const amount = this.el('tspan', inline ? { class: 'sankey-amount' } : { class: 'sankey-amount', x, dy: compact ? 14 : 16 }, text);
          amount.textContent = this.isPrivate()
            ? '••••••'
            : (compact ? this.moneyCompact(node.value, data.currency) : this.moneyShort(node.value, data.currency));
        });
      };
      placeLabels(left, leftGroups, 'l');
      placeLabels(right, rightGroups, 'r');

      container.prepend(svg);

      // Highlight: dim everything not connected to the hovered link or node.
      const links = [...linkLayer.querySelectorAll('.sankey-link')];
      const clear = () => {
        svg.classList.remove('is-focusing');
        links.forEach(link => link.classList.remove('is-on'));
        [...leftGroups, ...rightGroups].forEach(group => group.classList.remove('is-on'));
        this.hideTip();
      };
      const focusNode = (side, index, event) => {
        svg.classList.add('is-focusing');
        const key = side === 'l' ? 's' : 't';
        links.forEach(link => link.classList.toggle('is-on', link.dataset[key] === String(index)));
        (side === 'l' ? leftGroups : rightGroups)[index].classList.add('is-on');
        const otherSide = side === 'l' ? rightGroups : leftGroups;
        links.filter(link => link.classList.contains('is-on')).forEach(link => {
          otherSide[side === 'l' ? link.dataset.t : link.dataset.s]?.classList.add('is-on');
        });
        const node = (side === 'l' ? left : right)[index];
        const total = side === 'l' ? totalSources : totalTargets;
        const share = this.percent(node.value, total);
        const lead = side === 'l' ? `${share} de lo que entró` : `${share} de lo que entró este mes`;
        this.tipAt(event, `<strong>${this.escape(node.label)}</strong><span class="viz-tip-value">${this.isPrivate() ? '••••••' : this.moneyShort(node.value, data.currency)}</span><span class="viz-tip-note">${lead}</span>`);
      };
      links.forEach(link => {
        on(link, 'pointerenter', event => {
          svg.classList.add('is-focusing');
          links.forEach(other => other.classList.toggle('is-on', other === link));
          leftGroups[link.dataset.s].classList.add('is-on');
          rightGroups[link.dataset.t].classList.add('is-on');
          const flow = flows[link.dataset.flow];
          const source = left[flow.si];
          const target = right[flow.ti];
          this.tipAt(event, `<strong>${this.escape(source.label)} a ${this.escape(target.label)}</strong><span class="viz-tip-value">${this.isPrivate() ? '••••••' : this.moneyShort(flow.value, data.currency)}</span><span class="viz-tip-note">${this.percent(flow.value, totalTargets)} del total del mes</span>`);
        });
        on(link, 'pointermove', event => this.tipAt(event));
        on(link, 'pointerleave', clear);
      });
      [...leftGroups, ...rightGroups].forEach(group => {
        const side = group.dataset.side;
        const index = Number(group.dataset.index);
        on(group, 'pointerenter', event => focusNode(side, index, event));
        on(group, 'pointermove', event => this.tipAt(event));
        on(group, 'pointerleave', clear);
        on(group, 'focus', () => {
          const box = group.getBoundingClientRect();
          focusNode(side, index, { clientX: box.left + box.width / 2, clientY: box.top });
        });
        on(group, 'blur', clear);
      });

      if (this.reducedMotion()) return;

      // Particles drifting along each ribbon's centre line.
      const particles = [];
      flows.forEach(flow => {
        if (flow.h < 1.5) return;
        const count = Math.max(1, Math.min(compact ? 4 : 6, Math.round(flow.h / (compact ? 12 : 9))));
        for (let k = 0; k < count; k++) {
          const circle = this.el('circle', { r: (1 + Math.random() * 0.9).toFixed(2), class: 'sankey-particle' }, particleLayer);
          particles.push({
            circle, flow,
            t: Math.random(),
            speed: 1 / (5 + Math.random() * 3.5),
            offset: (Math.random() - 0.5) * Math.max(0, flow.h - 3) * 0.85
          });
        }
      });
      const point = (flow, t, offset) => {
        const y0 = flow.ys + flow.h / 2 + offset;
        const y1 = flow.yt + flow.h / 2 + offset;
        const u = 1 - t;
        const x = u * u * u * xs + 3 * u * u * t * xm + 3 * u * t * t * xm + t * t * t * xt;
        const y = u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1;
        return [x, y];
      };
      let last = performance.now();
      const frame = now => {
        if (!svg.isConnected) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (state.visible && !document.hidden) {
          particles.forEach(particle => {
            particle.t += particle.speed * dt;
            if (particle.t > 1) particle.t -= 1;
            const [x, y] = point(particle.flow, particle.t, particle.offset);
            particle.circle.setAttribute('cx', x.toFixed(1));
            particle.circle.setAttribute('cy', y.toFixed(1));
            particle.circle.setAttribute('opacity', (Math.sin(Math.PI * particle.t) * 0.9).toFixed(2));
          });
        }
        state.raf = requestAnimationFrame(frame);
      };
      state.raf = requestAnimationFrame(frame);
    });
  },

  tipAt(event, html) {
    if (html) this._tipHtml = html;
    if (event && this._tipHtml) this.showTip(this._tipHtml, event.clientX, event.clientY);
  },

  // ---------------------------------------------------------------------------
  // Rolling figure: each digit is a strip that rolls into place on load.
  odometer(element, value, currency, { animate = true, sign = false, key = null } = {}) {
    element.classList.add('odometer');
    const fraction = Math.abs(value) >= 1000 ? 0 : 2;
    let parts;
    try {
      parts = new Intl.NumberFormat(this.locale(), {
        style: 'currency', currency, minimumFractionDigits: fraction, maximumFractionDigits: fraction
      }).formatToParts(Math.abs(value));
    } catch {
      parts = [{ type: 'integer', value: String(Math.round(Math.abs(value))) }];
    }
    const full = `${value < 0 ? '−' : sign && value > 0 ? '+' : ''}${parts.map(part => part.value).join('')}`;
    element.setAttribute('aria-label', this.isPrivate() ? 'Importe oculto' : full);
    element.dataset.publicValue = full;
    element.replaceChildren();
    const inner = create('span', { className: 'odo-inner', 'aria-hidden': 'true' });
    element.appendChild(inner);
    if (this.isPrivate()) {
      inner.textContent = '••••••';
      return;
    }
    if (value < 0) inner.appendChild(create('span', { className: 'odo-sign', textContent: '−' }));
    else if (sign && value > 0) inner.appendChild(create('span', { className: 'odo-sign', textContent: '+' }));
    const strips = [];
    parts.forEach(part => {
      if (part.type === 'currency') {
        inner.appendChild(create('span', { className: 'odo-currency', textContent: part.value }));
      } else if (part.type === 'literal') {
        inner.appendChild(create('span', { className: 'odo-space', textContent: ' ' }));
      } else if (part.type === 'integer' || part.type === 'fraction') {
        [...part.value].forEach(char => {
          const digit = create('span', { className: `odo-digit${part.type === 'fraction' ? ' odo-fraction' : ''}` });
          const strip = create('span', { className: 'odo-strip' });
          for (let k = 0; k < 20; k++) strip.appendChild(create('span', { textContent: String(k % 10) }));
          digit.appendChild(strip);
          inner.appendChild(digit);
          strips.push({ strip, target: 10 + Number(char) });
        });
      } else {
        inner.appendChild(create('span', { className: `odo-sep${part.type === 'decimal' ? ' odo-decimal' : ''}`, textContent: part.value }));
      }
    });
    const settle = immediate => strips.forEach(({ strip, target }, index) => {
      strip.style.transitionDelay = immediate ? '0ms' : `${(strips.length - index) * 45}ms`;
      strip.style.transform = `translateY(${-target * 5}%)`;
    });
    if (!animate || this.reducedMotion()) {
      strips.forEach(({ strip }) => { strip.style.transition = 'none'; });
      settle(true);
      return;
    }
    // Roll from the figure that was on screen before (same section), or from zero.
    const previous = key ? Motion.recall(`odo:${key}`) : null;
    if (key) Motion.remember(`odo:${key}`, value);
    if (typeof previous === 'number') {
      const digits = Math.abs(previous).toFixed(fraction).replace('.', '').padStart(strips.length, '0').slice(-strips.length);
      strips.forEach(({ strip }, index) => {
        strip.style.transition = 'none';
        strip.style.transform = `translateY(${-(10 + Number(digits[index])) * 5}%)`;
      });
      void element.offsetWidth;
      strips.forEach(({ strip }) => { strip.style.transition = ''; });
    }
    requestAnimationFrame(() => requestAnimationFrame(() => settle(false)));
  },

  // ---------------------------------------------------------------------------
  // Ring chart with a centre readout that follows the hovered segment.
  // Enters as a clockwise sweep that builds each segment in turn; with a `key`
  // a later render re-proportions the segments from their previous shares.
  donut(container, segments, { currency, centerLabel = 'Total', size = 220, key = null } = {}) {
    container.classList.add('viz-donut');
    const total = segments.reduce((sum, segment) => sum + segment.value, 0);
    if (!total) return;
    const memoryKey = key ? `donut:${key}` : null;
    const previous = memoryKey ? Motion.recall(memoryKey) : null;
    const shares = segments.map(segment => ({ label: segment.label, color: segment.color, pct: (segment.value / total) * 100 }));
    if (memoryKey) Motion.remember(memoryKey, { shares, total });

    const svg = this.el('svg', { viewBox: '0 0 100 100', width: size, height: size, role: 'img', class: 'viz-donut-svg', 'aria-label': `${centerLabel}: ${segments.map(s => `${s.label} ${this.percent(s.value, total)}`).join(', ')}` });
    const ring = this.el('g', { transform: 'rotate(-90 50 50)' }, svg);
    this.el('circle', { cx: 50, cy: 50, r: 40, class: 'viz-donut-track' }, ring);
    const center = create('div', { className: 'viz-donut-center' });
    const centerName = create('span', { className: 'viz-donut-label', textContent: centerLabel });
    const centerValue = create('strong', { className: 'viz-donut-value' });
    const setCenter = (label, value, pct) => {
      centerName.textContent = label;
      centerValue.textContent = this.isPrivate() ? '••••••' : this.moneyCompact(value, currency);
      center.dataset.pct = pct || '';
    };
    setCenter(centerLabel, total);
    center.append(centerName, centerValue);

    // Segments on screen: the new ones plus any that disappeared (shrinking to zero).
    const entries = shares.map(share => ({ ...share, from: previous ? (previous.shares.find(old => old.label === share.label)?.pct || 0) : 0 }));
    if (previous) {
      previous.shares.filter(old => !shares.some(share => share.label === old.label))
        .forEach(old => entries.push({ label: old.label, color: old.color, pct: 0, from: old.pct, gone: true }));
    }
    const gap = segments.length > 1 ? 0.8 : 0;
    entries.forEach((entry, index) => {
      const segment = segments[index];
      const arc = this.el('circle', {
        cx: 50, cy: 50, r: 40, pathLength: 100, class: 'viz-donut-arc',
        stroke: entry.color, 'stroke-dasharray': '0 100',
        tabindex: entry.gone ? null : '0',
        'aria-label': entry.gone ? null : `${entry.label}: ${this.percent(segment.value, total)}`
      }, ring);
      entry.arc = arc;
      if (entry.gone) return;
      const enter = () => {
        svg.classList.add('is-focusing');
        arc.classList.add('is-on');
        setCenter(segment.label, segment.value, this.percent(segment.value, total));
      };
      const leave = () => {
        svg.classList.remove('is-focusing');
        arc.classList.remove('is-on');
        setCenter(centerLabel, total);
      };
      on(arc, 'pointerenter', enter);
      on(arc, 'pointerleave', leave);
      on(arc, 'focus', enter);
      on(arc, 'blur', leave);
    });

    const paint = (shareOf, sweep = 100) => {
      let offset = 0;
      entries.forEach(entry => {
        const pct = shareOf(entry);
        const shown = Math.max(0, Math.min(pct, sweep - offset) - gap);
        entry.arc.setAttribute('stroke-dasharray', `${shown.toFixed(3)} ${(100 - shown).toFixed(3)}`);
        entry.arc.setAttribute('stroke-dashoffset', (-offset).toFixed(3));
        offset += pct;
      });
    };

    const wrap = create('div', { className: 'viz-donut-wrap', style: { width: `${size}px`, height: `${size}px` } });
    wrap.append(svg, center);
    container.appendChild(wrap);

    if (previous) {
      Motion.tween(Motion.CHANGE_MS, t => paint(entry => Motion.lerp(entry.from, entry.pct, t)), { ease: Motion.easeInOut.bind(Motion), owner: wrap });
    } else {
      Motion.tween(Motion.ENTER_MS + 300, t => paint(entry => entry.pct, t * 100), { ease: Motion.easeInOut.bind(Motion), owner: wrap });
    }
  },

  // ---------------------------------------------------------------------------
  // Shared axis math.
  niceScale(min, max, ticks = 4) {
    if (min === max) { max = min + 1; }
    const span = max - min;
    const step0 = span / ticks;
    const magnitude = 10 ** Math.floor(Math.log10(step0));
    const residual = step0 / magnitude;
    const step = (residual > 5 ? 10 : residual > 2 ? 5 : residual > 1 ? 2 : 1) * magnitude;
    const niceMin = Math.floor(min / step) * step;
    const niceMax = Math.ceil(max / step) * step;
    const values = [];
    for (let v = niceMin; v <= niceMax + step / 2; v += step) values.push(Math.round(v * 1e6) / 1e6);
    return { min: niceMin, max: niceMax, values };
  },

  monotonePath(points) {
    if (points.length < 2) return points.length ? `M${points[0][0]},${points[0][1]}` : '';
    const n = points.length;
    const dx = [], dy = [], slope = [];
    for (let i = 0; i < n - 1; i++) {
      dx.push(points[i + 1][0] - points[i][0]);
      dy.push(points[i + 1][1] - points[i][1]);
      // While a chart morphs between periods, points can share an x; treat that as flat.
      slope.push(Math.abs(dx[i]) < 1e-6 ? 0 : dy[i] / dx[i]);
    }
    const tangent = [slope[0]];
    for (let i = 1; i < n - 1; i++) {
      tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]));
    }
    tangent.push(slope[n - 2]);
    for (let i = 0; i < n; i++) if (!Number.isFinite(tangent[i])) tangent[i] = 0;
    let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += ` C${(points[i][0] + h).toFixed(1)},${(points[i][1] + h * tangent[i]).toFixed(1)} ${(points[i + 1][0] - h).toFixed(1)},${(points[i + 1][1] - h * tangent[i + 1]).toFixed(1)} ${points[i + 1][0].toFixed(1)},${points[i + 1][1].toFixed(1)}`;
    }
    return d;
  },

  frame(width, height, { left = 56, right = 14, top = 14, bottom = 30 } = {}) {
    return { width, height, left, right, top, bottom, w: width - left - right, h: height - top - bottom };
  },

  axisY(svg, frame, scale, format) {
    const grid = this.el('g', { class: 'viz-grid' }, svg);
    scale.values.forEach(value => {
      const y = frame.top + frame.h - ((value - scale.min) / (scale.max - scale.min)) * frame.h;
      this.el('line', { x1: frame.left, x2: frame.width - frame.right, y1: y, y2: y, class: value === 0 ? 'viz-zero' : '' }, grid);
      const label = this.el('text', { x: frame.left - 10, y: y + 4, 'text-anchor': 'end', class: 'viz-axis' }, grid);
      label.textContent = this.isPrivate() && format !== this.formatPercent ? '•••' : format(value);
    });
  },

  formatPercent(value) {
    return `${Math.round(value)} %`;
  },

  // Live charts. Each chart is an instance that owns one SVG for its whole life:
  // updates change attributes on the existing nodes and tween from whatever is on
  // screen (also mid-tween) to the new data. Instances are keyed, so a section that
  // re-renders the same chart (period, category, month) adopts the live SVG instead
  // of drawing a new one. Keys are forgotten when the user changes section.
  charts: new Map(),

  lerpColor(a, b, t) {
    if (!a || !b || a === b || t >= 1) return b || a;
    const parse = hex => {
      const value = hex.replace('#', '');
      const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value;
      return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
    };
    try {
      const ca = parse(a);
      const cb = parse(b);
      return `rgb(${ca.map((c, i) => Math.round(c + (cb[i] - c) * t)).join(',')})`;
    } catch {
      return b;
    }
  },

  // Normalised description of what a chart shows: positions are fractions of the plot width.
  chartTarget(config, kind) {
    const n = config.labels.length;
    const keys = config.keys || config.labels;
    const xs = config.labels.map((_, i) => (kind === 'bar' ? (i + 0.5) / n : (n === 1 ? 0.5 : i / (n - 1))));
    let values;
    if (kind === 'bar' && config.stacked) {
      values = config.labels.map((_, i) => config.series.reduce((sum, series) => sum + Math.max(0, series.data[i] || 0), 0));
    } else {
      values = config.series.flatMap(series => series.data);
    }
    if (config.line) values = values.concat(config.line.data);
    const finite = values.filter(Number.isFinite);
    const scale = config.fixedMax ? { min: 0, max: config.fixedMax } : this.niceScale(Math.min(0, ...finite), Math.max(0, ...finite), 4);
    return {
      keys: keys.map(String), labels: config.labels.slice(), xs, band: 1 / Math.max(1, n),
      series: config.series.map(series => ({ label: series.label, color: series.color, data: series.data.map(v => (Number.isFinite(v) ? v : 0)), opacity: 1 })),
      line: config.line ? { label: config.line.label, color: config.line.color, data: config.line.data.map(v => v || 0), opacity: 1 } : null,
      min: scale.min, max: scale.max
    };
  },

  // Plans a morph between two states. Points are matched by key (month), new points
  // grow out of their nearest neighbour and dropped points collapse into it.
  chartPlan(from, to, kind) {
    const matchOld = to.keys.map(key => from.keys.indexOf(key));
    const anyMatch = matchOld.some(k => k >= 0);
    const nearestMatched = j => {
      for (let d = 0; d < to.keys.length; d++) {
        if (matchOld[j - d] >= 0) return j - d;
        if (matchOld[j + d] >= 0) return j + d;
      }
      return -1;
    };
    const entries = to.keys.map((key, j) => {
      let k = matchOld[j];
      let grow = false;
      if (k < 0) {
        grow = true;
        const near = anyMatch ? nearestMatched(j) : -1;
        k = near >= 0 ? matchOld[near] : Math.min(j, from.keys.length - 1);
      }
      return { key, label: to.labels[j], fromIndex: k, toIndex: j, fromX: from.xs[k] ?? to.xs[j], toX: to.xs[j], grow, ghost: false };
    });
    from.keys.forEach((key, k) => {
      if (to.keys.includes(key)) return;
      let near = 0;
      let best = Infinity;
      entries.forEach((entry, j) => {
        if (entry.grow) return;
        const distance = Math.abs(entry.fromIndex - k);
        if (distance < best) { best = distance; near = j; }
      });
      entries.push({ key, label: from.labels[k], fromIndex: k, toIndex: near, fromX: from.xs[k], toX: to.xs[near] ?? 0.5, grow: false, ghost: true });
    });
    entries.sort((a, b) => (a.fromX + a.toX) - (b.fromX + b.toX) || a.toIndex - b.toIndex);

    const pairSeries = (oldList, newList) => {
      const used = new Set();
      const pairs = newList.map((series, index) => {
        let old = oldList.findIndex((item, i) => !used.has(i) && item.label === series.label);
        if (old < 0) old = oldList.findIndex((item, i) => !used.has(i) && i === index);
        if (old >= 0) used.add(old);
        return { from: old >= 0 ? oldList[old] : null, to: series };
      });
      oldList.forEach((series, i) => { if (!used.has(i)) pairs.push({ from: series, to: null }); });
      return pairs;
    };
    const valueFrom = (series, entry) => {
      if (!series) return 0;
      if (entry.grow && kind === 'bar') return 0;
      return series.data[entry.fromIndex] ?? 0;
    };
    const valueTo = (series, entry) => {
      if (!series) return 0;
      if (entry.ghost && kind === 'bar') return 0;
      return series.data[entry.toIndex] ?? 0;
    };
    const plan = pairs => pairs.map(pair => ({
      label: (pair.to || pair.from).label,
      fromColor: (pair.from || pair.to).color,
      toColor: (pair.to || pair.from).color,
      fromOpacity: pair.from ? pair.from.opacity ?? 1 : 0,
      toOpacity: pair.to ? 1 : 0,
      gone: !pair.to,
      values: entries.map(entry => [valueFrom(pair.from || pair.to, entry) * (pair.from ? 1 : 0), valueTo(pair.to || pair.from, entry) * (pair.to ? 1 : 0)])
    }));
    return {
      entries,
      series: plan(pairSeries(from.series, to.series)),
      line: to.line || from.line ? plan(pairSeries(from.line ? [from.line] : [], to.line ? [to.line] : []))[0] : null,
      band: [from.band, to.band],
      min: [from.min, to.min],
      max: [from.max, to.max]
    };
  },

  chartAt(plan, t) {
    const lerp = (pair) => pair[0] + (pair[1] - pair[0]) * t;
    const keep = plan.entries.map(entry => !entry.ghost || t < 1);
    const pick = list => list.filter((_, i) => keep[i]);
    const seriesAt = item => item && (t < 1 || !item.gone) ? {
      label: item.label,
      color: this.lerpColor(item.fromColor, item.toColor, t),
      opacity: item.fromOpacity + (item.toOpacity - item.fromOpacity) * t,
      data: pick(item.values.map(lerp))
    } : null;
    const entries = pick(plan.entries);
    return {
      keys: entries.map(entry => entry.key),
      labels: entries.map(entry => entry.label),
      ghosts: entries.map(entry => entry.ghost),
      xs: entries.map(entry => entry.fromX + (entry.toX - entry.fromX) * t),
      band: lerp(plan.band),
      series: plan.series.map(seriesAt).filter(Boolean),
      line: seriesAt(plan.line),
      min: lerp(plan.min),
      max: lerp(plan.max)
    };
  },

  // Keeps `count` children of `parent` with the given tag, reusing what is there.
  pool(parent, tag, count, attrs = {}) {
    const nodes = [...parent.children].filter(node => node.tagName.toLowerCase() === tag.toLowerCase());
    while (nodes.length < count) nodes.push(this.el(tag, attrs, parent));
    nodes.splice(count).forEach(node => node.remove());
    return nodes;
  },

  set(node, attrs) {
    Object.entries(attrs).forEach(([name, value]) => {
      const text = typeof value === 'number' ? (Math.round(value * 10) / 10).toString() : value;
      if (node.getAttribute(name) !== text) node.setAttribute(name, text);
    });
  },

  // Finds the live chart for a key (or makes one) and mounts its SVG in `container`.
  chartInstance(container, config, kind) {
    container.classList.add('viz-chart');
    const key = config.key ? `${kind}:${config.key}` : null;
    let inst = key ? this.charts.get(key) : null;
    if (inst && inst.scope !== Motion.scope) inst = null;
    if (!inst) {
      inst = { key, kind, scope: Motion.scope, svg: null, state: null, width: 0 };
      if (key) this.charts.set(key, inst);
    }
    if (inst.container !== container) {
      inst.container = container;
      if (inst.svg) {
        container.prepend(inst.svg);
        container.style.minHeight = `${inst.height}px`;
      }
      inst.observer?.disconnect();
      inst.observer = null;
    }
    inst.config = config;
    return inst;
  },

  updateChart(inst, kind) {
    const config = inst.config;
    const target = this.chartTarget(config, kind);
    const start = () => {
      const width = Math.floor(inst.container.clientWidth);
      if (!width) return false;
      inst.width = width;
      if (!inst.state || this.reducedMotion()) {
        const entering = !inst.state && !this.reducedMotion();
        inst.state = target;
        this.paintChart(inst, kind, target, { entering, final: true });
        return true;
      }
      const plan = this.chartPlan(inst.state, target, kind);
      Motion.tween(Motion.CHANGE_MS, t => {
        inst.state = this.chartAt(plan, t);
        this.paintChart(inst, kind, inst.state, { entering: false, final: t >= 1 });
      }, { ease: Motion.easeInOut.bind(Motion), owner: inst });
      return true;
    };
    // Width changes (sidebar, rotation, experience switch, a hidden tab becoming visible)
    // either start the chart or repaint its current state without tweening.
    inst.pending = true;
    const tryStart = () => { if (inst.pending && inst.container.isConnected && start()) inst.pending = false; };
    if (!inst.observer && typeof ResizeObserver !== 'undefined') {
      inst.observer = new ResizeObserver(() => {
        if (!inst.container.isConnected) return;
        if (inst.pending) { tryStart(); return; }
        const width = Math.floor(inst.container.clientWidth);
        if (!width || Math.abs(width - inst.width) < 2 || !inst.state) return;
        inst.width = width;
        this.paintChart(inst, kind, inst.state, { entering: false, final: !inst._motionJob });
      });
      inst.observer.observe(inst.container);
    }
    tryStart();
    if (inst.pending) requestAnimationFrame(tryStart);
  },

  chartSkeleton(inst, height) {
    if (inst.svg) return inst.svg;
    const svg = this.el('svg', { class: 'viz-svg', role: 'img' });
    const layers = {};
    ['defs', 'grid', 'xaxis', 'areas', 'bars', 'lines', 'dots', 'marker', 'cross', 'hit'].forEach(name => {
      layers[name] = this.el(name === 'defs' ? 'defs' : 'g', name === 'defs' ? {} : { class: `viz-layer-${name}` }, svg);
    });
    layers.grid.setAttribute('class', 'viz-grid');
    layers.xaxis.setAttribute('class', 'viz-grid');
    layers.bars.setAttribute('class', 'viz-bars');
    layers.cross.setAttribute('class', 'viz-cross');
    inst.svg = svg;
    inst.layers = layers;
    inst.height = height;
    inst.container.prepend(svg);
    this.bindChartPointer(inst);
    return svg;
  },

  paintChart(inst, kind, state, { entering, final }) {
    const cfg = inst.config;
    const width = inst.width;
    const height = cfg.height || 220;
    const svg = this.chartSkeleton(inst, height);
    const L = inst.layers;
    inst.height = height;
    inst.container.style.minHeight = '';
    if (entering) {
      svg.classList.add('is-entering');
      clearTimeout(inst.enterTimer);
      inst.enterTimer = setTimeout(() => svg.classList.remove('is-entering'), 2200);
    }
    const compact = width < 480;
    const left = kind === 'bar' && cfg.format === this.formatPercent ? 46 : (compact ? 48 : 64);
    const fr = this.frame(width, height, { left });
    this.set(svg, { viewBox: `0 0 ${width} ${height}`, width, height, 'aria-label': cfg.ariaLabel || '' });
    const span = (state.max - state.min) || 1;
    const y = v => fr.top + fr.h - ((v - state.min) / span) * fr.h;
    const x = f => fr.left + f * fr.w;

    // Y grid: tick values come from the destination scale and slide with the live one.
    const ticks = cfg.fixedMax
      ? [0, 0.25, 0.5, 0.75, 1].map(f => f * cfg.fixedMax)
      : this.niceScale(state.min, state.max, compact ? 3 : 4).values
          .filter(value => value >= state.min - span * 0.001 && value <= state.max + span * 0.001);
    const lines = this.pool(L.grid, 'line', ticks.length);
    const texts = this.pool(L.grid, 'text', ticks.length, { 'text-anchor': 'end', class: 'viz-axis' });
    ticks.forEach((value, i) => {
      const ty = y(value);
      this.set(lines[i], { x1: fr.left, x2: width - fr.right, y1: ty, y2: ty, class: Math.abs(value) < 1e-9 ? 'viz-zero' : '' });
      this.set(texts[i], { x: fr.left - 10, y: ty + 4 });
      const label = this.isPrivate() && cfg.format !== this.formatPercent ? '•••' : cfg.format(value);
      if (texts[i].textContent !== label) texts[i].textContent = label;
    });

    // X labels: only real points, thinned to fit.
    const visible = state.labels.map((label, i) => ({ label, i })).filter(item => !state.ghosts?.[item.i]);
    const every = Math.ceil(visible.length / (kind === 'bar' ? (compact ? 6 : 12) : (compact ? 4 : 8)));
    const shown = visible.filter((item, index) => index % every === 0 || (kind !== 'bar' && index === visible.length - 1));
    const xTexts = this.pool(L.xaxis, 'text', shown.length, { 'text-anchor': 'middle', class: 'viz-axis' });
    shown.forEach((item, index) => {
      this.set(xTexts[index], { x: x(state.xs[item.i]), y: height - 8 });
      if (xTexts[index].textContent !== item.label) xTexts[index].textContent = item.label;
    });

    if (kind === 'line') this.paintLines(inst, state, fr, x, y);
    else this.paintBars(inst, state, fr, x, y);

    inst.geometry = { fr, x, y, state, kind };
    this.syncHit(inst);
    if (final) inst.finalState = state;
  },

  paintLines(inst, state, fr, x, y) {
    const cfg = inst.config;
    const L = inst.layers;
    const areaSeries = state.series.map((series, index) => ({ series, index, spec: cfg.series[index] })).filter(item => item.spec?.area);
    const gradients = this.pool(L.defs, 'linearGradient', areaSeries.length);
    const areas = this.pool(L.areas, 'path', areaSeries.length, { class: 'viz-area' });
    areaSeries.forEach(({ series }, i) => {
      const gradient = gradients[i];
      if (!gradient.id) {
        gradient.id = `vz${++this.uid}`;
        this.set(gradient, { x1: 0, y1: 0, x2: 0, y2: 1 });
        this.el('stop', { offset: '0', 'stop-opacity': '0.32' }, gradient);
        this.el('stop', { offset: '1', 'stop-opacity': '0' }, gradient);
      }
      [...gradient.children].forEach(stop => stop.setAttribute('stop-color', series.color));
      const points = series.data.map((value, k) => [x(state.xs[k]), y(value)]);
      const base = y(Math.max(state.min, 0));
      this.set(areas[i], { d: points.length ? `${this.monotonePath(points)} L${points[points.length - 1][0]},${base} L${points[0][0]},${base} Z` : '', fill: `url(#${gradient.id})` });
    });
    const paths = this.pool(L.lines, 'path', state.series.length);
    state.series.forEach((series, index) => {
      const spec = cfg.series[index] || {};
      const points = series.data.map((value, k) => [x(state.xs[k]), y(value)]);
      const path = paths[index];
      if (!path.dataset.ready) {
        path.dataset.ready = '1';
        path.style.animationDelay = `${index * 160}ms`;
      }
      this.set(path, { d: this.monotonePath(points), stroke: series.color, class: `viz-line${spec.dashed ? ' is-dashed' : ''}`, opacity: series.opacity.toFixed(3) });
      if (spec.dashed) path.removeAttribute('pathLength');
      else path.setAttribute('pathLength', '1');
    });
    const dotted = state.series.map((series, index) => ({ series, spec: cfg.series[index] || {} })).filter(item => item.spec.dots !== false && state.xs.length <= 13);
    const dotCount = dotted.reduce((sum, item) => sum + item.series.data.length, 0);
    const dots = this.pool(L.dots, 'circle', dotCount, { r: 2.6, class: 'viz-dot' });
    let d = 0;
    dotted.forEach(({ series }) => series.data.forEach((value, k) => {
      this.set(dots[d++], { cx: x(state.xs[k]), cy: y(value), fill: series.color, opacity: series.opacity.toFixed(3) });
    }));
    // "Hoy" marker.
    const marker = cfg.marker ? 1 : 0;
    const markerLines = this.pool(L.marker, 'line', marker, { class: 'viz-marker' });
    const markerTexts = this.pool(L.marker, 'text', marker, { 'text-anchor': 'middle', class: 'viz-marker-label' });
    if (marker) {
      const index = state.keys.indexOf(String((cfg.keys || cfg.labels)[cfg.marker.index]));
      const mx = x(index >= 0 ? state.xs[index] : cfg.marker.index / Math.max(1, cfg.labels.length - 1));
      this.set(markerLines[0], { x1: mx, x2: mx, y1: fr.top, y2: fr.top + fr.h });
      this.set(markerTexts[0], { x: mx, y: fr.top - 2 });
      markerTexts[0].textContent = cfg.marker.label;
    }
  },

  paintBars(inst, state, fr, x, y) {
    const cfg = inst.config;
    const L = inst.layers;
    const S = state.series.length;
    const bandPx = state.band * fr.w;
    const groupWidth = Math.min(bandPx * 0.68, cfg.stacked ? 34 : 18 * Math.max(1, S) + 8);
    const barGap = cfg.stacked ? 0 : 3;
    const barWidth = cfg.stacked ? groupWidth : Math.max(0, (groupWidth - barGap * (S - 1)) / Math.max(1, S));
    const roundedBar = (bx, top, w, bottom, radius) => {
      const h = bottom - top;
      if (Math.abs(h) < 0.3 || w <= 0) return `M${bx},${bottom} Z`;
      const r = Math.min(radius, Math.abs(h), w / 2);
      if (h > 0) return `M${bx},${bottom} V${top + r} Q${bx},${top} ${bx + r},${top} H${bx + w - r} Q${bx + w},${top} ${bx + w},${top + r} V${bottom} Z`;
      return `M${bx},${bottom} V${top - r} Q${bx},${top} ${bx + r},${top} H${bx + w - r} Q${bx + w},${top} ${bx + w},${top - r} V${bottom} Z`;
    };
    const n = state.xs.length;
    const bars = this.pool(L.bars, 'path', n * S, { class: 'viz-bar' });
    for (let i = 0; i < n; i++) {
      const cx = x(state.xs[i]);
      let stackBase = 0;
      for (let s = 0; s < S; s++) {
        const series = state.series[s];
        const value = series.data[i] || 0;
        let bx, top, bottom;
        if (cfg.stacked) {
          bx = cx - groupWidth / 2;
          bottom = y(stackBase);
          top = y(stackBase + Math.max(0, value));
          stackBase += Math.max(0, value);
        } else {
          bx = cx - groupWidth / 2 + s * (barWidth + barGap);
          bottom = y(0);
          top = y(value);
        }
        const isTop = !cfg.stacked || s === S - 1 || !state.series.slice(s + 1).some(other => (other.data[i] || 0) > 0.5);
        const bar = bars[i * S + s];
        if (!bar.dataset.ready) {
          bar.dataset.ready = '1';
          bar.style.animationDelay = `${i * 70 + s * 40}ms`;
        }
        this.set(bar, { d: roundedBar(bx, top, barWidth, bottom, isTop ? 4 : 0), fill: series.color, opacity: series.opacity.toFixed(3) });
      }
    }
    const hasLine = state.line ? 1 : 0;
    const linePaths = this.pool(L.lines, 'path', hasLine, { class: 'viz-line', pathLength: 1 });
    const dots = this.pool(L.dots, 'circle', hasLine ? state.line.data.length : 0, { r: 3, class: 'viz-dot' });
    if (hasLine) {
      const points = state.line.data.map((value, i) => [x(state.xs[i]), y(value)]);
      linePaths[0].style.animationDelay = `${n * 70}ms`;
      this.set(linePaths[0], { d: this.monotonePath(points), stroke: state.line.color, opacity: state.line.opacity.toFixed(3) });
      points.forEach(([px, py], i) => this.set(dots[i], { cx: px, cy: py, fill: state.line.color, opacity: state.line.opacity.toFixed(3) }));
    }
  },

  // Crosshair or column highlight with a tooltip; reads the latest geometry on every move.
  bindChartPointer(inst) {
    const L = inst.layers;
    const crossLine = this.el('line', { class: 'viz-cross-line' }, L.cross);
    const band = this.el('rect', { rx: 6, class: 'viz-band' }, L.cross);
    const dots = this.el('g', {}, L.cross);
    const hit = this.el('rect', { fill: 'transparent', class: 'viz-hit' }, L.hit);
    inst.hit = hit;
    const move = event => {
      const geo = inst.geometry;
      if (!geo) return;
      const { fr, x, y, kind } = geo;
      const state = inst.finalState || geo.state;
      const real = state.xs.map((xf, i) => ({ xf, i })).filter(item => !state.ghosts?.[item.i]);
      if (!real.length) return;
      const box = inst.svg.getBoundingClientRect();
      const px = ((event.clientX - box.left) / box.width) * inst.width;
      const nearest = real.reduce((best, item) => (Math.abs(x(item.xf) - px) < Math.abs(x(best.xf) - px) ? item : best), real[0]);
      const i = nearest.i;
      const cx = x(nearest.xf);
      const cfg = inst.config;
      const index = (cfg.keys || cfg.labels).map(String).indexOf(state.keys[i]);
      const title = index >= 0 ? (cfg.tipLabels ? cfg.tipLabels[index] : (cfg.tipLabel ? cfg.tipLabel(index) : cfg.labels[index])) : state.labels[i];
      const rowsOf = list => list.map(series => {
        const value = series.data[i] || 0;
        const shown = this.isPrivate() && cfg.format !== this.formatPercent ? '••••••' : cfg.format(value, true);
        return `<span class="viz-tip-row"><i style="background:${series.color}"></i>${this.escape(series.label)}<b>${shown}</b></span>`;
      }).join('');
      if (kind === 'line') {
        crossLine.style.display = '';
        band.style.display = 'none';
        this.set(crossLine, { x1: cx, x2: cx, y1: fr.top, y2: fr.top + fr.h });
        const circles = this.pool(dots, 'circle', state.series.length, { r: 4.5, class: 'viz-cross-dot' });
        state.series.forEach((series, s) => this.set(circles[s], { cx, cy: y(series.data[i] || 0), fill: series.color }));
      } else {
        crossLine.style.display = 'none';
        band.style.display = '';
        this.pool(dots, 'circle', 0);
        const w = state.band * fr.w;
        this.set(band, { x: cx - w / 2, y: fr.top, width: w, height: fr.h });
      }
      L.cross.classList.add('is-visible');
      this.showTip(`<strong>${this.escape(title)}</strong>${rowsOf([...state.series, ...(state.line ? [state.line] : [])])}`, event.clientX, event.clientY);
    };
    on(hit, 'pointermove', move);
    on(hit, 'pointerdown', move);
    on(hit, 'pointerleave', () => {
      L.cross.classList.remove('is-visible');
      this.hideTip();
    });
  },

  syncHit(inst) {
    const geo = inst.geometry;
    if (inst.hit && geo) this.set(inst.hit, { x: geo.fr.left - 8, y: 0, width: geo.fr.w + 16, height: geo.fr.top + geo.fr.h });
  },

  // Line or area chart. config = { key, keys, labels, series: [{ label, color, data, area, dashed, dots }], format, height, marker, tipLabel }
  lineChart(container, config) {
    const inst = this.chartInstance(container, config, 'line');
    this.updateChart(inst, 'line');
    return inst;
  },

  // Grouped or stacked bars with an optional line. config = { key, keys, labels, series, stacked, fixedMax, line, format, height, tipLabels }
  barChart(container, config) {
    const inst = this.chartInstance(container, config, 'bar');
    this.updateChart(inst, 'bar');
    return inst;
  },

  legend(items) {
    const list = create('ul', { className: 'viz-legend' });
    items.forEach(item => {
      const entry = create('li');
      entry.appendChild(create('i', { style: { background: item.color } }));
      entry.appendChild(document.createTextNode(item.label));
      list.appendChild(entry);
    });
    return list;
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Viz;
}
