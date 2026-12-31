const SummaryPage = {
  currentMonth: null,

  async render(params) {
    const content = $('#page-content');
    this.currentMonth = params?.month || this.currentMonth || getCurrentMonth();
    const month = this.currentMonth;
    if (!content.querySelector('.page-summary')) {
      content.innerHTML = '<div class="page page-summary is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton skeleton-hero"></div></div>';
    }

    try {
      // In the mobile experience Resumen also holds the daily heatmap that Inicio drops.
      const mobile = !App.isDesktop();
      const [summary, burnRate, categories, transactions] = await Promise.all([
        API.summary.get(month),
        API.summary.burnRate(month, 1).catch(() => null),
        API.categories.list(),
        mobile ? API.transactions.list(month).catch(() => null) : null
      ]);
      if (month !== this.currentMonth) return;
      this.renderContent(content, summary, burnRate, categories, transactions);
    } catch (err) {
      content.replaceChildren(HomePage.errorState(err.message));
    }
  },

  money(value, currency) {
    return HomePage.money(value, currency);
  },

  renderContent(content, summary, burnRate, categories, transactions = null) {
    const currency = summary.activeCurrency || localStorage.getItem('pate_app_currency') || 'EUR';
    const page = create('div', { className: 'page page-summary' });
    const head = create('header', { className: 'page-head' });
    head.appendChild(createMonthSelector(this.currentMonth, month => Router.navigate(`/summary?month=${month}`), { allowFuture: true, titleTag: 'h1' }));
    head.appendChild(create('p', { className: 'page-sub', textContent: 'Resultado del mes, distribución por categoría y ritmo de gasto.' }));
    page.appendChild(head);

    page.appendChild(this.renderResult(summary, currency));

    const hasSpend = summary.porCategoria.some(cat => cat.neto > 0);
    if (hasSpend) page.appendChild(this.renderBreakdown(summary, categories, currency));

    if (burnRate?.currentMonth?.length) page.appendChild(this.renderBurnRate(burnRate, currency));

    // Tapping a day opens Inicio with the ledger filtered to that day.
    if (transactions) {
      const month = this.currentMonth;
      page.appendChild(HomePage.renderCalendar(transactions, currency, {
        month,
        onDay: date => Router.navigate(`/home?month=${month}&day=${date}`)
      }));
    }

    const pair = create('div', { className: 'split-pair' });
    [this.renderFixedVariable(summary, currency), this.renderIncomeSplit(summary, currency)].filter(Boolean).forEach(panel => pair.appendChild(panel));
    if (pair.childElementCount) page.appendChild(pair);

    const goals = HomePage.renderGoalsGlance(summary);
    if (goals) page.appendChild(goals);

    if (summary.currencyTotals?.length) page.appendChild(this.renderCurrencyTotals(summary));

    Motion.swap(content, page);
  },

  renderFixedVariable(summary, currency) {
    if (!(summary.fijos > 0 || summary.variables > 0)) return null;
    return this.splitPanel('Fijo vs Variable', 'Gastos que se repiten frente a los del día a día.', [
      { label: 'Fijo', value: summary.fijos, color: '#FF6B6B' },
      { label: 'Variable', value: summary.variables, color: '#8A90C9' }
    ], currency);
  },

  renderIncomeSplit(summary, currency) {
    if (summary.normalizedIncome) {
      const note = create('section', { className: 'panel' });
      note.appendChild(create('h2', { className: 'section-title', textContent: 'Ingresos A vs B' }));
      note.appendChild(create('p', { className: 'panel-text', textContent: 'La clasificación A y B corresponde a los ingresos originales; las normalizaciones se muestran por moneda.' }));
      return note;
    }
    if (!(summary.ingresos > 0)) return null;
    const panel = this.splitPanel('Ingresos A vs B', 'Cómo se reparte lo que entró según su clasificación.', [
      { label: 'A', value: summary.ingresosA, color: '#4ECDC4' },
      { label: 'B', value: summary.ingresosB, color: '#A7E9E4' }
    ], currency);
    panel.appendChild(create('p', { className: 'panel-foot', textContent: `IVA acumulado del mes: ${this.money(summary.ivaAcumulado ?? 0, currency)}` }));
    return panel;
  },

  // Savings read green above zero, neutral at zero and red below.
  savingKind(value) {
    return value < 0 ? 'negative' : value > 0 ? 'saving' : 'zero';
  },

  renderResult(summary, currency) {
    const panel = create('section', { className: 'result-strip', 'aria-label': 'Resultado del mes' });
    const figures = [
      ['Ingresos', summary.ingresos, 'income'],
      ['Gastos netos', summary.gastosNetos, 'expense'],
      ['Ahorro', summary.ahorro, this.savingKind(summary.ahorro)]
    ];
    figures.forEach(([label, value, kind]) => {
      // Ahorro is the outcome: on narrow layouts it takes the full row under the other two.
      const figure = create('div', { className: `result-figure is-${kind}${label === 'Ahorro' ? ' is-total' : ''}` });
      figure.appendChild(create('span', { className: 'result-label', textContent: label }));
      figure.appendChild(create('span', {
        className: 'result-value',
        textContent: Viz.isPrivate() ? '••••••' : `${kind === 'negative' ? '−' : ''}${this.money(Math.abs(value), currency)}`
      }));
      panel.appendChild(figure);
    });
    const rate = summary.ingresos > 0 ? summary.ahorro / summary.ingresos : null;
    const meter = create('div', { className: 'result-meter' });
    const bar = create('div', { className: 'result-bar', 'aria-hidden': 'true' });
    if (summary.ingresos > 0) {
      const spentShare = Math.min(100, (summary.gastosNetos / summary.ingresos) * 100);
      bar.appendChild(create('i', { className: 'is-spent', style: { width: `${spentShare}%` } }));
      bar.appendChild(create('i', { className: 'is-kept', style: { width: `${Math.max(0, 100 - spentShare)}%` } }));
    }
    meter.appendChild(bar);
    meter.appendChild(create('p', {
      className: 'result-caption',
      textContent: rate === null
        ? 'Sin ingresos registrados en este mes.'
        : rate >= 0
          ? `Gastaste el ${Math.round((summary.gastosNetos / summary.ingresos) * 100)} % de lo que entró y ahorraste el ${Math.round(rate * 100)} %.`
          : `Los gastos superaron a los ingresos en un ${Math.round((-summary.ahorro / summary.ingresos) * 100)} %.`
    }));
    panel.appendChild(meter);
    return panel;
  },

  renderBreakdown(summary, categories, currency) {
    const catMap = Object.fromEntries(categories.map(category => [category.id, category]));
    const panel = create('section', { className: 'panel breakdown', 'aria-labelledby': 'breakdown-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'breakdown-title', className: 'section-title', textContent: 'Distribución por categoría' }));
    panel.appendChild(head);
    const layout = create('div', { className: 'breakdown-layout' });
    const parents = summary.porCategoria.filter(cat => !cat.parentId && cat.neto > 0).sort((a, b) => b.neto - a.neto);
    const chart = create('div', { className: 'breakdown-chart' });
    layout.appendChild(chart);
    Viz.donut(chart, parents.map(cat => ({ label: cat.nombre, value: cat.neto, color: cat.color || '#6A6E8C' })), {
      currency, centerLabel: 'Gastos netos', size: 216, key: 'summary-breakdown'
    });

    const list = create('div', { className: 'breakdown-list' });
    const total = summary.gastosNetos || parents.reduce((sum, cat) => sum + cat.neto, 0);
    const max = Math.max(...parents.map(cat => cat.neto), 1);
    const row = (cat, isChild = false) => {
      const element = create('div', { className: `bk-row${isChild ? ' is-child' : ''}` });
      const category = catMap[cat.categoryId];
      const parent = category?.parentId ? catMap[category.parentId] : null;
      // Subcategory rows sit indented under their parent, without repeating its icon.
      if (!isChild) {
        const badge = create('span', { className: 'tx-icon tx-icon-sm', 'aria-hidden': 'true', innerHTML: icon(categoryIconName(category || { nombre: cat.nombre }, parent), 16) });
        badge.style.setProperty('--tone', cat.color || '#6A6E8C');
        element.appendChild(badge);
      }
      element.appendChild(create('span', { className: 'bk-name', textContent: cat.nombre }));
      element.appendChild(create('span', { className: 'bk-amount', textContent: this.money(cat.neto, currency) }));
      element.appendChild(create('span', { className: 'bk-pct', textContent: Viz.percent(Math.max(0, cat.neto), total) }));
      const bar = create('span', { className: 'bk-bar', 'aria-hidden': 'true' });
      const fill = create('i', { style: { width: `${Math.max(0, (cat.neto / max) * 100)}%` } });
      fill.style.background = cat.color || '#6A6E8C';
      bar.appendChild(fill);
      element.appendChild(bar);
      return element;
    };
    parents.forEach(cat => {
      const children = (cat.children || []).filter(child => child.neto !== 0);
      if (children.length > 1 || (children.length === 1 && children[0].categoryId !== cat.categoryId && children[0].nombre !== cat.nombre)) {
        const details = create('details', { className: 'bk-group' });
        const summaryRow = create('summary');
        summaryRow.appendChild(row(cat));
        summaryRow.querySelector('.bk-row').appendChild(create('span', { className: 'bk-toggle', 'aria-hidden': 'true', innerHTML: icon('chevronDown', 16) }));
        details.appendChild(summaryRow);
        children.sort((a, b) => b.neto - a.neto).forEach(child => details.appendChild(row(child, true)));
        list.appendChild(details);
      } else {
        list.appendChild(row(cat));
      }
    });
    layout.appendChild(list);
    panel.appendChild(layout);
    return panel;
  },

  renderBurnRate(burnRate, currency, month = this.currentMonth) {
    const panel = create('section', { className: 'panel', 'aria-labelledby': 'burn-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'burn-title', className: 'section-title', textContent: 'Ritmo de gasto' }));
    if (burnRate.indicator?.text) {
      head.appendChild(create('span', { className: `pill-note is-${burnRate.indicator.direction || 'neutral'}`, textContent: burnRate.indicator.text }));
    }
    panel.appendChild(head);
    const grouped = {};
    (burnRate.historical || []).forEach(point => {
      (grouped[point.day] = grouped[point.day] || []).push(point.cumulative);
    });
    const average = Object.entries(grouped).map(([day, values]) => ({ day: Number(day), value: values.reduce((a, b) => a + b, 0) / values.length })).sort((a, b) => a.day - b.day);
    const maxDay = Math.max(burnRate.currentMonth[burnRate.currentMonth.length - 1]?.day || 0, average[average.length - 1]?.day || 0, 1);
    const labels = Array.from({ length: maxDay }, (_, i) => String(i + 1));
    const current = burnRate.currentMonth.map(point => point.cumulative);
    const series = [];
    if (average.length) series.push({ label: 'Mes anterior', color: '#8A90C9', data: labels.map((_, i) => average.find(point => point.day === i + 1)?.value ?? null).filter(value => value !== null), dashed: true, dots: false });
    series.push({ label: 'Este mes', color: '#4ECDC4', data: current, area: true });
    const chart = create('div', { className: 'chart-box' });
    panel.appendChild(chart);
    panel.appendChild(Viz.legend(series.map(item => ({ label: item.label, color: item.color }))));
    const isCurrent = month === getCurrentMonth();
    Viz.lineChart(chart, {
      key: 'summary-burn',
      labels,
      series,
      height: 230,
      format: value => Viz.moneyCompact(value, currency),
      tipLabel: i => `Día ${i + 1}`,
      marker: isCurrent && burnRate.currentDay ? { index: Math.min(maxDay, burnRate.currentDay) - 1, label: 'Hoy' } : null,
      ariaLabel: 'Gasto acumulado por día de este mes comparado con el mes anterior'
    });
    return panel;
  },

  splitPanel(title, description, parts, currency) {
    const panel = create('section', { className: 'panel split' });
    panel.appendChild(create('h2', { className: 'section-title', textContent: title }));
    panel.appendChild(create('p', { className: 'panel-text', textContent: description }));
    const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
    const bar = create('div', { className: 'split-bar', 'aria-hidden': 'true' });
    parts.forEach(part => {
      if (part.value <= 0) return;
      const segment = create('i', { style: { width: `${(part.value / total) * 100}%` } });
      segment.style.background = part.color;
      bar.appendChild(segment);
    });
    panel.appendChild(bar);
    const list = create('dl', { className: 'split-legend' });
    parts.forEach(part => {
      const row = create('div');
      const term = create('dt');
      term.appendChild(create('i', { style: { background: part.color } }));
      term.appendChild(document.createTextNode(part.label));
      row.appendChild(term);
      const value = create('dd');
      value.appendChild(create('span', { className: 'split-amount', textContent: this.money(part.value, currency) }));
      value.appendChild(create('span', { className: 'split-pct', textContent: Viz.percent(Math.max(0, part.value), total) }));
      row.appendChild(value);
      list.appendChild(row);
    });
    panel.appendChild(list);
    return panel;
  },

  renderCurrencyTotals(summary) {
    const panel = create('section', { className: 'panel currency-totals', 'aria-labelledby': 'currency-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'currency-title', className: 'section-title', textContent: 'Totales por moneda' }));
    panel.appendChild(head);
    summary.currencyTotals.forEach(total => {
      const row = create('div', { className: 'currency-row' });
      row.appendChild(create('strong', { className: 'currency-code', textContent: total.currency }));
      const list = create('dl', { className: 'currency-grid' });
      [
        ['Original', total.originalIncome],
        ['Normalización', total.normalizedIncome],
        ['Representado', total.income],
        ['Gastos', total.expenses],
        ['Ahorro', total.savings]
      ].forEach(([label, amount]) => {
        const item = create('div');
        item.appendChild(create('dt', { textContent: label }));
        item.appendChild(create('dd', { className: label === 'Ahorro' ? `is-${this.savingKind(amount)}` : '', textContent: Viz.isPrivate() ? '••••••' : formatearMoneda(amount, total.currency) }));
        list.appendChild(item);
      });
      row.appendChild(list);
      panel.appendChild(row);
    });
    return panel;
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SummaryPage;
}
