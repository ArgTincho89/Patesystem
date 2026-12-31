const EstadisticasPage = {
  selectedCategory: null,
  period: '6m',

  async render(params) {
    const content = $('#page-content');
    if (params?.category) this.selectedCategory = params.category;
    if (params?.period) this.period = params.period;
    if (!content.querySelector('.page-trends')) {
      content.innerHTML = '<div class="page page-trends is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton skeleton-hero"></div></div>';
    }
    await this.refresh(content);
  },

  months() {
    return this.period === '3m' ? 3 : this.period === '12m' ? 12 : 6;
  },

  async refresh(content) {
    const key = `${this.period}:${this.selectedCategory || ''}`;
    this.requestKey = key;
    try {
      const to = getCurrentMonth();
      const from = addMonths(to, -(this.months() - 1));
      const [trends, categories, settings] = await Promise.all([
        API.trends.get(from, to, this.selectedCategory),
        API.categories.list(),
        API.accounts.settings().catch(() => ({ appCurrency: localStorage.getItem('pate_app_currency') || 'EUR' }))
      ]);
      if (this.requestKey !== key) return;
      this.renderContent(content, trends, categories, settings.appCurrency || 'EUR');
    } catch (err) {
      content.replaceChildren(HomePage.errorState(err.message));
    }
  },

  monthLabels(trends, style = 'short') {
    return trends.monthlyData.map(item => {
      const [year, month] = item.month.split('-').map(Number);
      const raw = new Date(year, month - 1).toLocaleDateString(localStorage.getItem('pate_locale') || 'es-AR', style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' });
      const clean = raw.replace('.', '');
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    });
  },

  renderContent(content, trends, categories, currency) {
    const page = create('div', { className: 'page page-trends' });
    const head = create('header', { className: 'page-head' });
    const titleBlock = create('div');
    titleBlock.appendChild(create('h1', { className: 'page-title', textContent: 'Análisis' }));
    titleBlock.appendChild(create('p', { className: 'page-sub', textContent: 'Cómo evolucionan tus ingresos, gastos y ahorro mes a mes.' }));
    head.appendChild(titleBlock);
    const periods = create('div', { className: 'segmented', role: 'group', 'aria-label': 'Período' });
    [['3m', '3 meses'], ['6m', '6 meses'], ['12m', '12 meses']].forEach(([value, label]) => {
      const button = create('button', { type: 'button', className: 'segmented-option', textContent: label, 'aria-pressed': String(this.period === value) });
      on(button, 'click', () => {
        if (this.period === value) return;
        this.period = value;
        $$('.segmented-option', periods).forEach(option => option.setAttribute('aria-pressed', String(option === button)));
        this.refresh(content);
      });
      periods.appendChild(button);
    });
    head.appendChild(periods);
    page.appendChild(head);

    const filter = create('div', { className: 'chip-scroll', role: 'group', 'aria-label': 'Filtrar por categoría' });
    const chipButton = (id, label, color) => {
      const button = create('button', { type: 'button', className: 'filter-chip', 'aria-pressed': String((this.selectedCategory || null) === id) });
      if (color) button.appendChild(create('i', { style: { background: color } }));
      button.appendChild(document.createTextNode(label));
      on(button, 'click', () => {
        if ((this.selectedCategory || null) === id) return;
        this.selectedCategory = id;
        $$('.filter-chip', filter).forEach(chip => chip.setAttribute('aria-pressed', String(chip === button)));
        this.refresh(content);
      });
      filter.appendChild(button);
    };
    chipButton(null, 'Todas las categorías');
    categories.filter(cat => !cat.parentId).forEach(cat => chipButton(cat.id, cat.nombre, cat.color));
    page.appendChild(filter);

    if (!trends.monthlyData.length) {
      const empty = create('div', { className: 'empty-state' });
      empty.innerHTML = `${icon('trends', 28)}<p class="empty-state-title">No hay datos en este período</p><p class="empty-state-text">Cuando registres movimientos, acá vas a ver su evolución.</p>`;
      page.appendChild(empty);
      Motion.swap(content, page);
      return;
    }

    const labels = this.monthLabels(trends);
    const longLabels = this.monthLabels(trends, 'long');
    const money = value => Viz.moneyCompact(value, currency);
    const exact = value => HomePage.money(value, currency);
    const data = trends.monthlyData;

    // Highlights: averages over the period in plain words.
    const avg = key => Math.round(data.reduce((sum, item) => sum + (item[key] || 0), 0) / data.length);
    const best = data.reduce((top, item) => (item.ahorro > top.ahorro ? item : top), data[0]);
    const bestLabel = longLabels[data.indexOf(best)];
    const strip = create('section', { className: 'result-strip is-trends', 'aria-label': 'Promedios del período' });
    [
      ['Ingreso promedio', avg('ingresos'), 'income'],
      ['Gasto promedio', avg('gastosNetos'), 'expense'],
      ['Ahorro promedio', avg('ahorro'), SummaryPage.savingKind(avg('ahorro'))]
    ].forEach(([label, value, kind]) => {
      const figure = create('div', { className: `result-figure is-${kind}${label === 'Ahorro promedio' ? ' is-total' : ''}` });
      figure.appendChild(create('span', { className: 'result-label', textContent: label }));
      figure.appendChild(create('span', { className: 'result-value', textContent: `${value < 0 ? '−' : ''}${exact(Math.abs(value))}` }));
      strip.appendChild(figure);
    });
    strip.appendChild(create('p', { className: 'result-caption is-wide', textContent: `Tu mejor mes fue ${bestLabel}, con ${exact(best.ahorro)} de ahorro.` }));
    page.appendChild(strip);

    const flowPanel = this.panel('Ingresos y gastos', 'Barras por mes; la línea marca lo que te quedó.');
    page.appendChild(flowPanel.panel);
    flowPanel.panel.appendChild(Viz.legend([
      { label: 'Ingresos', color: '#4ECDC4' }, { label: 'Gastos netos', color: '#FF6B6B' }, { label: 'Ahorro', color: '#FFE66D' }
    ]));
    Viz.barChart(flowPanel.chart, {
      key: 'trends-flow',
      labels, tipLabels: longLabels,
      series: [
        { label: 'Ingresos', color: '#4ECDC4', data: data.map(item => item.ingresos) },
        { label: 'Gastos netos', color: '#FF6B6B', data: data.map(item => item.gastosNetos) }
      ],
      line: { label: 'Ahorro', color: '#FFE66D', data: data.map(item => item.ahorro) },
      format: (value, full) => (full ? exact(value) : money(value)),
      height: 260,
      ariaLabel: 'Ingresos y gastos netos por mes, con el ahorro como línea'
    });

    const savingsPanel = this.panel('Ahorro mensual', 'Lo que quedó cada mes después de los gastos.');
    page.appendChild(savingsPanel.panel);
    Viz.lineChart(savingsPanel.chart, {
      key: 'trends-savings',
      labels, tipLabel: i => longLabels[i],
      series: [{ label: 'Ahorro', color: '#4ECDC4', data: data.map(item => item.ahorro), area: true }],
      format: (value, full) => (full ? exact(value) : money(value)),
      height: 220,
      ariaLabel: 'Ahorro por mes'
    });

    // A selected parent category is drawn from the monthly breakdown, so its
    // subcategories count too: one line for the total and one per subcategory.
    let ranked = [];
    const selected = this.selectedCategory ? categories.find(cat => cat.id === this.selectedCategory) : null;
    if (selected) {
      const netOf = (item, match) => (item.porCategoria || []).filter(match).reduce((sum, entry) => sum + (entry.neto || 0), 0);
      const totalLine = {
        id: selected.id,
        nombre: `${selected.nombre} en total`,
        months: data.map(item => ({ neto: netOf(item, entry => entry.categoryId === selected.id || entry.parentId === selected.id) }))
      };
      const childLines = categories.filter(cat => cat.parentId === selected.id).map(child => ({
        id: child.id,
        nombre: child.nombre,
        months: data.map(item => ({ neto: netOf(item, entry => entry.categoryId === child.id) }))
      }));
      ranked = [totalLine, ...childLines]
        .map(item => ({ ...item, total: item.months.reduce((sum, m) => sum + (m.neto || 0), 0) }))
        .filter((item, index) => index === 0 || item.total > 0)
        .slice(0, 5);
      if (!ranked[0].total) ranked = [];
    } else {
      const catIds = Object.keys(trends.categoryTrends || {});
      ranked = catIds.map(id => ({ id, ...trends.categoryTrends[id], total: trends.categoryTrends[id].months.reduce((sum, m) => sum + (m.neto || 0), 0) }))
        .filter(item => item.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);
    }
    {
      const palette = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#AA96DA', '#85C1E9'];
      if (ranked.length) {
        const catPanel = this.panel(this.selectedCategory ? 'Evolución de la categoría' : 'Categorías con más gasto', selected ? 'Gasto neto por mes, en total y por subcategoría.' : 'Las cinco con mayor gasto en el período.');
        page.appendChild(catPanel.panel);
        const series = ranked.map((item, index) => ({ label: item.nombre, color: palette[index % palette.length], data: item.months.map(m => m.neto || 0) }));
        catPanel.panel.appendChild(Viz.legend(series));
        Viz.lineChart(catPanel.chart, {
          key: 'trends-categories',
          labels, tipLabel: i => longLabels[i], series,
          format: (value, full) => (full ? exact(value) : money(value)),
          height: 240,
          ariaLabel: 'Gasto por categoría y mes'
        });
      }
    }

    const pair = create('div', { className: 'split-pair' });
    const abPanel = this.panel('Ingresos A y B', 'Proporción de cada clasificación por mes.');
    pair.appendChild(abPanel.panel);
    abPanel.panel.appendChild(Viz.legend([{ label: 'A', color: '#4ECDC4' }, { label: 'B', color: '#A7E9E4' }]));
    Viz.barChart(abPanel.chart, {
      key: 'trends-ab',
      labels, tipLabels: longLabels, stacked: true, fixedMax: 100,
      series: [
        { label: 'A', color: '#4ECDC4', data: data.map(item => item.porcentajeA || 0) },
        { label: 'B', color: '#A7E9E4', data: data.map(item => item.porcentajeB || 0) }
      ],
      format: Viz.formatPercent,
      height: 200,
      ariaLabel: 'Porcentaje de ingresos A y B por mes'
    });
    const ivaPanel = this.panel('IVA acumulado', 'IVA de los ingresos A y mixtos de cada mes.');
    pair.appendChild(ivaPanel.panel);
    const ivaData = data.map(item => item.ivaAcumulado || 0);
    if (!ivaData.some(value => value > 0)) {
      ivaPanel.chart.replaceWith(create('p', { className: 'calm-note is-neutral', textContent: 'No hay IVA registrado en este período.' }));
    } else Viz.barChart(ivaPanel.chart, {
      key: 'trends-iva',
      labels, tipLabels: longLabels,
      series: [{ label: 'IVA acumulado', color: '#FFE66D', data: ivaData }],
      format: (value, full) => (full ? exact(value) : money(value)),
      height: 200,
      ariaLabel: 'IVA acumulado por mes'
    });
    page.appendChild(pair);

    Motion.swap(content, page);
  },

  panel(title, description) {
    const panel = create('section', { className: 'panel' });
    const head = create('div', { className: 'section-head is-stacked' });
    head.appendChild(create('h2', { className: 'section-title', textContent: title }));
    if (description) head.appendChild(create('p', { className: 'panel-text', textContent: description }));
    panel.appendChild(head);
    const chart = create('div', { className: 'chart-box' });
    panel.appendChild(chart);
    return { panel, chart };
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = EstadisticasPage;
}
