const HomePage = {
  currentMonth: null,
  data: null,

  filters: {
    tipo: '',
    accountId: '',
    categoryId: '',
    clasificacion: '',
    texto: '',
    montoMin: '',
    montoMax: '',
    fechaDesde: '',
    fechaHasta: ''
  },

  async render(params) {
    const content = $('#page-content');
    const month = params?.month || this.currentMonth || getCurrentMonth();
    const monthChanged = month !== this.currentMonth;
    this.currentMonth = month;
    if (monthChanged && this.data) {
      // A day filter belongs to the month it was picked in.
      this.filters.fechaDesde = '';
      this.filters.fechaHasta = '';
    }
    if (params?.tab) this.analyticsTab = params.tab;
    if (params?.day && params.day.startsWith(month)) {
      this.filters.fechaDesde = params.day;
      this.filters.fechaHasta = params.day;
      this.scrollToLedger = true;
    }
    if (!content.querySelector('.page-home')) content.innerHTML = this.skeleton();
    const desktop = App.isDesktop();

    try {
      const [summary, transactions, categories, accounts, burnRate, trends] = await Promise.all([
        API.summary.get(month),
        API.transactions.list(month),
        API.categories.list(),
        API.accounts.list(),
        desktop ? API.summary.burnRate(month, 1).catch(() => null) : null,
        desktop ? API.trends.get(addMonths(month, -5), month).catch(() => null) : null
      ]);
      if (this.currentMonth !== month) return;
      localStorage.setItem('pate_app_currency', summary.activeCurrency || 'EUR');
      this.data = { summary, transactions, categories, accounts, burnRate, trends, desktop };
      this.renderContent(content);
      if (this.scrollToLedger) {
        this.scrollToLedger = false;
        requestAnimationFrame(() => $('#ledger-title')?.scrollIntoView({ block: 'start' }));
      }
    } catch (err) {
      content.replaceChildren(this.errorState(err.message));
    }
  },

  skeleton() {
    return `<div class="page page-home is-loading" aria-busy="true">
      <div class="page-head"><div class="skeleton skeleton-title"></div></div>
      <div class="skeleton skeleton-hero"></div>
      <div class="skeleton-row"><div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div></div>
    </div>`;
  },

  errorState(message) {
    const box = create('div', { className: 'page' });
    const empty = create('div', { className: 'empty-state', role: 'alert' });
    empty.innerHTML = `${icon('alert', 28)}<p class="empty-state-title">No se pudo cargar el inicio</p>`;
    empty.appendChild(create('p', { className: 'empty-state-text', textContent: message }));
    const retry = create('button', { className: 'btn btn-ghost', type: 'button', textContent: 'Reintentar' });
    on(retry, 'click', () => this.render({ month: this.currentMonth }));
    empty.appendChild(retry);
    box.appendChild(empty);
    return box;
  },

  renderContent(content) {
    const { summary, transactions, categories, accounts } = this.data;
    this.catMap = Object.fromEntries(categories.map(category => [category.id, category]));
    const page = create('div', { className: 'page page-home' });

    page.appendChild(this.renderHead());
    page.appendChild(this.renderHero(summary, transactions));
    page.appendChild(this.renderWallet(accounts));

    const grid = create('div', { className: 'home-grid' });
    const ledger = create('section', { className: 'ledger', 'aria-labelledby': 'ledger-title' });
    this.ledgerRoot = ledger;
    this.renderLedger(ledger, transactions, categories, accounts);
    // Escritorio: ledger on the left, the month's analytics on the right.
    // Móvil: Inicio is the ledger only; heatmap and goals live in Resumen.
    if (this.data.desktop) {
      grid.classList.add('is-split');
      grid.append(ledger, this.renderAnalytics());
    } else {
      grid.append(ledger);
    }
    page.appendChild(grid);

    Motion.swap(content, page);
  },

  renderHead() {
    const head = create('header', { className: 'page-head is-centered' });
    // Search on the left, privacy on the right: the month stays centered.
    const lead = create('div', { className: 'page-head-lead' });
    head.appendChild(lead);
    const monthNav = createMonthSelector(this.currentMonth, newMonth => {
      Router.navigate(`/home?month=${newMonth}`);
    }, { allowFuture: true, titleTag: 'h1' });
    head.appendChild(monthNav);
    const actions = create('div', { className: 'page-actions' });
    const search = create('button', { type: 'button', className: 'icon-btn only-compact', 'aria-label': 'Buscar o ir a', title: 'Buscar o ir a', innerHTML: icon('search', 20) });
    on(search, 'click', () => Palette.open());
    const hidden = Viz.isPrivate();
    const privacy = create('button', {
      type: 'button', className: 'icon-btn', 'aria-pressed': String(hidden),
      'aria-label': hidden ? 'Mostrar importes' : 'Ocultar importes', title: hidden ? 'Mostrar importes' : 'Ocultar importes',
      innerHTML: icon(hidden ? 'eyeOff' : 'eye', 20)
    });
    on(privacy, 'click', () => App.togglePrivacy());
    lead.appendChild(search);
    actions.append(privacy);
    head.appendChild(actions);
    return head;
  },

  // ---------------------------------------------------------------------------
  // Hero: the month as a flow of money, with the net result rolling in.
  monthName(month) {
    const [year, m] = month.split('-').map(Number);
    return new Date(year, m - 1).toLocaleDateString(localStorage.getItem('pate_locale') || 'es-AR', { month: 'long' });
  },

  money(value, currency) {
    if (Viz.isPrivate()) return '••••••';
    return Number.isInteger(Math.round(value * 100) / 100) ? Viz.moneyShort(value, currency) : formatearMoneda(value, currency);
  },

  countsForMonth(tx, currency) {
    return !tx.isTransfer
      && (!tx.isRecurringInstance || tx.occurrenceStatus === 'posted')
      && (tx.currencyCode || currency) === currency;
  },

  buildFlow(summary, transactions) {
    const currency = summary.activeCurrency || 'EUR';
    const incomeShades = ['#4ECDC4', '#86E0D9', '#38A79F', '#B5EDE9'];
    const coralShades = ['#FF6B6B', '#FF8A78', '#F4768C', '#FFA284', '#E86A7E', '#FFB59E'];
    const byTitle = new Map();
    transactions.filter(tx => tx.tipo === 'income' && this.countsForMonth(tx, currency)).forEach(tx => {
      const key = (tx.titulo || 'Ingreso').trim();
      byTitle.set(key, (byTitle.get(key) || 0) + tx.monto);
    });
    let incomes = [...byTitle.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    if (incomes.length > 3) {
      const rest = incomes.slice(2).reduce((sum, item) => sum + item.value, 0);
      incomes = [...incomes.slice(0, 2), { label: 'Otros ingresos', value: rest }];
    }
    const listed = incomes.reduce((sum, item) => sum + item.value, 0);
    if (summary.ingresos > 0 && !listed) incomes = [{ label: 'Ingresos', value: summary.ingresos }];
    else if (summary.ingresos > 0 && Math.abs(listed - summary.ingresos) > 0.5) {
      const factor = summary.ingresos / listed;
      incomes = incomes.map(item => ({ ...item, value: item.value * factor }));
    }
    const sources = incomes.filter(item => item.value > 0).map((item, index) => ({ ...item, id: `in${index}`, color: incomeShades[index % incomeShades.length] }));
    if (summary.reembolsos > 0) sources.push({ id: 'refunds', label: 'Reintegros', value: summary.reembolsos, color: '#FFE66D' });
    if (summary.ahorro < 0) sources.push({ id: 'balance', label: 'De tus saldos', value: -summary.ahorro, color: '#8A90C9' });

    const parents = summary.porCategoria.filter(cat => !cat.parentId && cat.gastos > 0).sort((a, b) => b.gastos - a.gastos);
    const top = parents.slice(0, 5);
    const rest = parents.slice(5).reduce((sum, cat) => sum + cat.gastos, 0);
    const targets = top.map((cat, index) => ({ id: cat.categoryId, label: cat.nombre, value: cat.gastos, color: coralShades[index % coralShades.length] }));
    if (rest > 0) targets.push({ id: 'others', label: 'Otros gastos', value: rest, color: '#C46A7E' });
    if (!targets.length && summary.gastos > 0) targets.push({ id: 'spent', label: 'Gastos', value: summary.gastos, color: '#FF6B6B' });
    if (summary.ahorro > 0) targets.push({ id: 'savings', label: 'Ahorro', value: summary.ahorro, color: '#4ECDC4' });
    return { sources, targets, currency };
  },

  renderHero(summary, transactions) {
    const currency = summary.activeCurrency || 'EUR';
    const month = this.monthName(this.currentMonth);
    const hero = create('section', { className: 'flow-hero', 'aria-label': `Flujo de ${month}` });
    const figure = create('div', { className: 'flow-figure' });
    const deficit = summary.ahorro < 0;
    figure.appendChild(create('p', { className: 'flow-kicker', textContent: deficit ? `Déficit de ${month}` : `Ahorro neto de ${month}` }));
    const amount = create('div', { className: `flow-amount${deficit ? ' is-negative' : summary.ahorro > 0 ? ' is-positive' : ''}` });
    figure.appendChild(amount);
    Viz.odometer(amount, summary.ahorro, currency, { animate: true, key: 'home-net' });

    const income = summary.ingresos;
    const spent = summary.gastosNetos;
    let sentence = '';
    if (income > 0 || spent > 0) {
      sentence = `Entraron ${this.money(income, currency)} y salieron ${this.money(spent, currency)}.`;
      if (income > 0 && !deficit) sentence += ` Te quedó el ${Math.round((summary.ahorro / income) * 100)} % de lo que entró.`;
      if (deficit) sentence += ` Gastaste ${this.money(-summary.ahorro, currency)} más de lo que entró.`;
    }
    if (sentence) figure.appendChild(create('p', { className: 'flow-sentence', textContent: sentence }));

    const metrics = create('dl', { className: 'flow-metrics' });
    [
      ['Ingresos', income, 'income'],
      ['Gastos', summary.gastos, 'expense'],
      ['Reintegros', summary.reembolsos, 'refund']
    ].forEach(([label, value, kind]) => {
      if (kind === 'refund' && !value) return;
      const row = create('div', { className: `flow-metric is-${kind}` });
      row.appendChild(create('dt', { textContent: label }));
      row.appendChild(create('dd', { textContent: this.money(value, currency) }));
      metrics.appendChild(row);
    });
    figure.appendChild(metrics);

    const others = (summary.currencyTotals || []).filter(total => total.currency !== currency && (Math.abs(total.income) > 0.004 || Math.abs(total.expenses) > 0.004));
    others.forEach(total => {
      figure.appendChild(create('p', {
        className: 'flow-foreign',
        textContent: `En ${total.currency}: entraron ${this.money(total.income, total.currency)} y salieron ${this.money(total.expenses - total.refunds, total.currency)}.`
      }));
    });
    hero.appendChild(figure);

    const diagram = create('div', { className: 'flow-diagram' });
    const flow = this.buildFlow(summary, transactions);
    if (flow.sources.length && flow.targets.length) {
      hero.appendChild(diagram);
      Viz.sankey(diagram, flow);
    } else {
      hero.classList.add('is-empty');
      const empty = create('div', { className: 'flow-empty' });
      empty.innerHTML = `<svg viewBox="0 0 240 80" aria-hidden="true" class="flow-empty-art"><path d="M4 40 C80 40 80 14 236 14" /><path d="M4 40 C80 40 80 66 236 66" /><path d="M4 40 H236" /></svg>`;
      empty.appendChild(create('p', { className: 'flow-empty-title', textContent: `Todavía no hay movimientos en ${month}` }));
      empty.appendChild(create('p', { className: 'flow-empty-text', textContent: 'Registrá un ingreso o un gasto y vas a ver cómo se reparte tu dinero.' }));
      const add = create('button', { type: 'button', className: 'btn btn-primary', innerHTML: `${icon('plus', 18)}<span>Nueva transacción</span>` });
      on(add, 'click', () => App.newTransaction({ defaultDate: this.defaultDate() }));
      empty.appendChild(add);
      hero.appendChild(empty);
    }
    return hero;
  },

  defaultDate() {
    return this.currentMonth === getCurrentMonth() ? getToday() : `${this.currentMonth}-01`;
  },

  // ---------------------------------------------------------------------------
  // Wallet: one physical-feeling card per account.
  cardTreatment(account, index = -1) {
    let hash = 0;
    `${account.id}${account.currency}`.split('').forEach(char => { hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0; });
    const tones = [
      ['#1F3B63', '#0E1630', '#4ECDC4'],
      ['#3A2552', '#141030', '#FF8A78'],
      ['#4A2436', '#170F25', '#FFE66D'],
      ['#174A4C', '#0B1A26', '#86E0D9'],
      ['#2A2F5E', '#10122A', '#AA96DA'],
      ['#13414F', '#0A1524', '#FFE66D']
    ];
    const byCurrency = { USD: ['#1E4A3A', '#0B1A1C', '#9FE3B8'], EUR: ['#263C70', '#0E1430', '#FFE66D'] };
    const pick = index >= 0 ? index : Math.abs(hash);
    const tone = byCurrency[account.currency] && !account.primary ? byCurrency[account.currency] : tones[pick % tones.length];
    return { from: tone[0], to: tone[1], ink: tone[2], angle: 120 + (Math.abs(hash) % 60), seed: Math.abs(hash) % 7 };
  },

  renderWallet(accounts) {
    const active = accounts.filter(account => account.activo !== false);
    const section = create('section', { className: 'wallet', 'aria-labelledby': 'wallet-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'wallet-title', className: 'section-title', textContent: 'Cuentas' }));
    const manage = create('button', { type: 'button', className: 'btn btn-quiet btn-sm', textContent: 'Gestionar cuentas' });
    on(manage, 'click', () => Router.navigate('/settings?section=accounts'));
    head.appendChild(manage);
    section.appendChild(head);

    const rail = create('div', { className: 'wallet-rail', role: 'list' });
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches && !Viz.reducedMotion();
    active.forEach(account => {
      const look = this.cardTreatment(account, accounts.indexOf(account));
      const selected = this.filters.accountId === account.id;
      const card = create('button', {
        type: 'button',
        className: `wcard${selected ? ' is-selected' : ''}`,
        role: 'listitem',
        'aria-pressed': String(selected),
        'aria-label': `${account.nombre}, ${account.currency}${account.primary ? ', principal' : ''}. ${selected ? 'Quitar filtro' : 'Ver solo sus movimientos'}`
      });
      card.style.setProperty('--wc-from', look.from);
      card.style.setProperty('--wc-to', look.to);
      card.style.setProperty('--wc-ink', look.ink);
      card.style.setProperty('--wc-angle', `${look.angle}deg`);
      const wave = 18 + look.seed * 6;
      card.innerHTML = `
        <svg class="wcard-lines" viewBox="0 0 300 190" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-10 ${120 - look.seed * 4} C 80 ${120 - wave}, 150 ${150 + wave / 2}, 310 ${96 + look.seed * 3}"/>
          <path d="M-10 ${138 - look.seed * 4} C 90 ${138 - wave}, 160 ${168 + wave / 2}, 310 ${114 + look.seed * 3}"/>
          <path d="M-10 ${156 - look.seed * 4} C 100 ${156 - wave}, 170 ${186 + wave / 2}, 310 ${132 + look.seed * 3}"/>
        </svg>
        <span class="wcard-glare" aria-hidden="true"></span>
        <span class="wcard-top"><span class="wcard-name"></span>${account.primary ? '<span class="wcard-badge">Principal</span>' : ''}</span>
        <span class="wcard-bottom">
          <span class="wcard-label">${account.balanceStatus === 'verified' ? 'Saldo' : 'Saldo sin conciliar'}</span>
          <span class="wcard-balance"></span>
        </span>
        <span class="wcard-currency">${account.currency}</span>`;
      $('.wcard-name', card).textContent = account.nombre;
      $('.wcard-balance', card).textContent = account.balanceStatus === 'verified' ? this.money(account.balance, account.currency) : 'Por conciliar';
      on(card, 'click', () => {
        this.filters.accountId = this.filters.accountId === account.id ? '' : account.id;
        $$('.wcard', rail).forEach(other => {
          const isOn = other === card && this.filters.accountId === account.id;
          other.classList.toggle('is-selected', isOn);
          other.setAttribute('aria-pressed', String(isOn));
        });
        this.refreshLedger();
      });
      if (finePointer) {
        on(card, 'pointermove', event => {
          const box = card.getBoundingClientRect();
          const px = (event.clientX - box.left) / box.width;
          const py = (event.clientY - box.top) / box.height;
          card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
          card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
          card.style.setProperty('--rx', `${((0.5 - py) * 8).toFixed(2)}deg`);
          card.style.setProperty('--ry', `${((px - 0.5) * 10).toFixed(2)}deg`);
          card.classList.add('is-tilting');
        });
        on(card, 'pointerleave', () => {
          card.classList.remove('is-tilting');
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        });
      }
      rail.appendChild(card);
    });
    if (!active.length) {
      const add = create('button', { type: 'button', className: 'wcard wcard-add', innerHTML: `${icon('plus', 22)}<span>Agregar una cuenta</span>` });
      on(add, 'click', () => Router.navigate('/settings?section=accounts'));
      rail.appendChild(add);
    }
    section.appendChild(rail);
    return section;
  },

  // ---------------------------------------------------------------------------
  // Calendar heatmap: how much went out each day.
  dailySpend(transactions, currency) {
    const days = {};
    const scheduled = new Set();
    transactions.forEach(tx => {
      if (tx.isTransfer || (tx.currencyCode || currency) !== currency) return;
      if (tx.isRecurringInstance && tx.occurrenceStatus !== 'posted') {
        if (tx.occurrenceStatus !== 'skipped' && tx.tipo === 'expense') scheduled.add(tx.fecha);
        return;
      }
      if (tx.tipo === 'expense') days[tx.fecha] = (days[tx.fecha] || 0) + tx.monto;
      if (tx.tipo === 'refund') days[tx.fecha] = (days[tx.fecha] || 0) - tx.monto;
    });
    return { days, scheduled };
  },

  heatColor(t) {
    const a = [78, 205, 196];
    const b = [255, 107, 107];
    const mix = a.map((channel, i) => Math.round(channel + (b[i] - channel) * t));
    return `rgba(${mix[0]}, ${mix[1]}, ${mix[2]}, ${(0.22 + t * 0.68).toFixed(2)})`;
  },

  renderCalendar(transactions, currency, { month = this.currentMonth, onDay = null } = {}) {
    const section = create('section', { className: 'panel heat', 'aria-labelledby': 'heat-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'heat-title', className: 'section-title', textContent: 'Gasto por día' }));
    const scale = create('div', { className: 'heat-scale', 'aria-hidden': 'true' });
    scale.innerHTML = '<span>Menos</span><i></i><span>Más</span>';
    head.appendChild(scale);
    section.appendChild(head);

    const { days, scheduled } = this.dailySpend(transactions, currency);
    const values = Object.values(days).filter(value => value > 0);
    const max = Math.max(...values, 1);
    const [year, monthNumber] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const firstWeekday = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
    const today = getToday();

    const grid = create('div', { className: 'heat-grid', role: 'grid', 'aria-label': 'Gasto diario del mes' });
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(label => grid.appendChild(create('span', { className: 'heat-weekday', 'aria-hidden': 'true', textContent: label })));
    for (let k = 0; k < firstWeekday; k++) grid.appendChild(create('span', { className: 'heat-pad', 'aria-hidden': 'true' }));
    const selectedDay = !onDay && this.filters.fechaDesde && this.filters.fechaDesde === this.filters.fechaHasta ? this.filters.fechaDesde : '';
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${month}-${String(day).padStart(2, '0')}`;
      const spent = days[date] || 0;
      const intensity = spent > 0 ? Math.sqrt(spent / max) : 0;
      const label = `${formatFechaLarga(date)}: ${spent > 0 ? (Viz.isPrivate() ? 'importe oculto' : this.money(spent, currency)) : 'sin gastos'}${scheduled.has(date) ? ', con pagos programados' : ''}`;
      const cell = create('button', {
        type: 'button',
        className: `heat-day${spent > 0 ? ' has-spend' : ''}${date === today ? ' is-today' : ''}${date > today ? ' is-future' : ''}${scheduled.has(date) ? ' is-scheduled' : ''}${selectedDay === date ? ' is-selected' : ''}`,
        'aria-label': label,
        'aria-pressed': String(selectedDay === date),
        title: label
      });
      if (spent > 0) cell.style.setProperty('--heat', this.heatColor(intensity));
      if (intensity > 0.6) cell.classList.add('is-hot');
      cell.appendChild(create('span', { textContent: String(day) }));
      on(cell, 'click', () => {
        if (onDay) { onDay(date); return; }
        const same = this.filters.fechaDesde === date && this.filters.fechaHasta === date;
        this.filters.fechaDesde = same ? '' : date;
        this.filters.fechaHasta = same ? '' : date;
        $$('.heat-day', grid).forEach(other => {
          const isOn = other === cell && !same;
          other.classList.toggle('is-selected', isOn);
          other.setAttribute('aria-pressed', String(isOn));
        });
        this.refreshLedger();
        if (!same && window.matchMedia('(max-width: 1023px)').matches) {
          $('#ledger-title')?.scrollIntoView({ behavior: Viz.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        }
      });
      grid.appendChild(cell);
    }
    section.appendChild(grid);

    const peak = Object.entries(days).sort((a, b) => b[1] - a[1])[0];
    const foot = create('p', { className: 'heat-foot' });
    if (peak && peak[1] > 0) {
      const [, , d] = peak[0].split('-');
      const weekday = parseFecha(peak[0]).toLocaleDateString(localStorage.getItem('pate_locale') || 'es-AR', { weekday: 'long' });
      foot.textContent = `El día de mayor gasto fue el ${weekday} ${Number(d)}, con ${this.money(peak[1], currency)}.`;
    } else {
      foot.textContent = 'Todavía no hay gastos registrados en este mes.';
    }
    if (scheduled.size) foot.appendChild(create('span', { className: 'heat-foot-note', textContent: ' Los días con contorno tienen pagos programados.' }));
    section.appendChild(foot);
    return section;
  },

  analyticsTab: 'resumen',

  // Escritorio: everything Resumen shows, grouped in tabs. Only the active tab is
  // built; opening a tab builds it again so its charts and figures play their entrance.
  renderAnalytics() {
    const { summary, transactions, categories, burnRate, trends } = this.data;
    const currency = summary.activeCurrency || 'EUR';
    const aside = create('aside', { className: 'home-analytics', 'aria-labelledby': 'analytics-title' });
    aside.appendChild(create('h2', { id: 'analytics-title', className: 'analytics-title', textContent: 'Analítica' }));
    const tabs = [
      { id: 'resumen', label: 'Resumen' },
      { id: 'categorias', label: 'Categorías' },
      { id: 'evolucion', label: 'Evolución' },
      { id: 'metas', label: 'Metas' }
    ];
    const builders = {
      resumen: () => [
        SummaryPage.renderResult(summary, currency),
        burnRate?.currentMonth?.length ? SummaryPage.renderBurnRate(burnRate, currency, this.currentMonth) : null,
        this.renderCalendar(transactions, currency),
        summary.currencyTotals?.length ? SummaryPage.renderCurrencyTotals(summary) : null
      ],
      categorias: () => [
        summary.porCategoria.some(cat => cat.neto > 0)
          ? SummaryPage.renderBreakdown(summary, categories, currency)
          : create('p', { className: 'calm-note is-neutral', textContent: 'No hay gastos por categoría en este mes.' }),
        SummaryPage.renderFixedVariable(summary, currency),
        SummaryPage.renderIncomeSplit(summary, currency)
      ],
      evolucion: () => [this.renderEvolution(trends, currency)],
      metas: () => [this.renderGoalsGlance(summary) || create('p', { className: 'calm-note is-neutral', textContent: 'No hay metas para este mes.' })]
    };
    // Continuity keys of the charts each tab draws; forgetting them makes the next draw an entrance.
    const chartKeys = { resumen: ['line:summary-burn'], categorias: [], evolucion: ['bar:home-evolution'], metas: [] };
    const tabList = create('div', { className: 'analytics-tabs', role: 'tablist', 'aria-label': 'Secciones de analítica' });
    const panels = {};
    const buttons = {};
    const select = (id, { focus = false, entrance = true } = {}) => {
      this.analyticsTab = id;
      tabs.forEach(tab => {
        const active = tab.id === id;
        buttons[tab.id].setAttribute('aria-selected', String(active));
        buttons[tab.id].tabIndex = active ? 0 : -1;
        panels[tab.id].hidden = !active;
        if (!active) panels[tab.id].replaceChildren();
      });
      tabList.style.setProperty('--tab-index', String(tabs.findIndex(tab => tab.id === id)));
      if (entrance) {
        chartKeys[id].forEach(key => Viz.charts.delete(key));
        Motion.memory.delete('donut:summary-breakdown');
      }
      panels[id].replaceChildren(...builders[id]().filter(Boolean));
      if (entrance) Motion.replay(panels[id]);
      if (focus) buttons[id].focus();
    };
    tabs.forEach((tab, index) => {
      const button = create('button', {
        type: 'button', role: 'tab', className: 'analytics-tab', id: `home-tab-${tab.id}`,
        'aria-controls': `home-panel-${tab.id}`, textContent: tab.label
      });
      on(button, 'click', () => { if (this.analyticsTab !== tab.id || !panels[tab.id].childElementCount) select(tab.id); });
      on(button, 'keydown', event => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        select(tabs[(index + step + tabs.length) % tabs.length].id, { focus: true });
      });
      buttons[tab.id] = button;
      tabList.appendChild(button);
      panels[tab.id] = create('div', { className: 'analytics-panel', role: 'tabpanel', id: `home-panel-${tab.id}`, 'aria-labelledby': button.id, tabindex: '0' });
    });
    tabList.appendChild(create('span', { className: 'analytics-tab-ink', 'aria-hidden': 'true' }));
    aside.appendChild(tabList);
    tabs.forEach(tab => aside.appendChild(panels[tab.id]));
    // First paint of the page: the page entrance already animates the active tab.
    select(tabs.some(tab => tab.id === this.analyticsTab) ? this.analyticsTab : 'resumen', { entrance: false });
    return aside;
  },

  renderEvolution(trends, currency) {
    const evolution = create('section', { className: 'panel' });
    const head = create('div', { className: 'section-head is-stacked' });
    head.appendChild(create('h2', { className: 'section-title', textContent: 'Últimos seis meses' }));
    head.appendChild(create('p', { className: 'panel-text', textContent: 'Ingresos y gastos por mes; la línea marca lo que quedó.' }));
    evolution.appendChild(head);
    const data = trends?.monthlyData || [];
    if (!data.length) {
      evolution.appendChild(create('p', { className: 'calm-note is-neutral', textContent: 'Todavía no hay meses para comparar.' }));
      return evolution;
    }
    const chart = create('div', { className: 'chart-box' });
    evolution.appendChild(chart);
    evolution.appendChild(Viz.legend([{ label: 'Ingresos', color: '#4ECDC4' }, { label: 'Gastos netos', color: '#FF6B6B' }, { label: 'Ahorro', color: '#FFE66D' }]));
    Viz.barChart(chart, {
      key: 'home-evolution',
      keys: data.map(item => item.month),
      labels: EstadisticasPage.monthLabels(trends),
      tipLabels: EstadisticasPage.monthLabels(trends, 'long'),
      series: [
        { label: 'Ingresos', color: '#4ECDC4', data: data.map(item => item.ingresos) },
        { label: 'Gastos netos', color: '#FF6B6B', data: data.map(item => item.gastosNetos) }
      ],
      line: { label: 'Ahorro', color: '#FFE66D', data: data.map(item => item.ahorro) },
      format: (value, full) => (full ? this.money(value, currency) : Viz.moneyCompact(value, currency)),
      height: 220,
      ariaLabel: 'Ingresos y gastos netos de los últimos seis meses'
    });
    const more = create('button', { type: 'button', className: 'btn btn-quiet btn-sm', textContent: 'Ver análisis completo' });
    on(more, 'click', () => Router.navigate('/estadisticas'));
    evolution.appendChild(more);
    return evolution;
  },

  renderGoalsGlance(summary) {
    if (!summary.metas?.length) return null;
    const currency = summary.activeCurrency;
    const section = create('section', { className: 'panel glance', 'aria-labelledby': 'glance-title' });
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'glance-title', className: 'section-title', textContent: 'Metas del mes' }));
    const more = create('button', { type: 'button', className: 'btn btn-quiet btn-sm', textContent: 'Ver metas' });
    on(more, 'click', () => Router.navigate('/goals'));
    head.appendChild(more);
    section.appendChild(head);
    const list = create('ul', { className: 'glance-list' });
    summary.metas.forEach(goal => {
      const isSaving = goal.tipo === 'ahorro_mensual';
      const ratio = goal.meta > 0 ? goal.progresoActual / goal.meta : 0;
      const name = isSaving ? 'Ahorro mensual' : goal.tipo === 'gasto_general' ? 'Gasto total' : (goal.categoryName || 'Categoría').replace(/^\s*[└─]\s*/, '');
      const state = isSaving ? (ratio >= 1 ? 'is-done' : '') : (ratio >= 1 ? 'is-over' : ratio >= 0.8 ? 'is-near' : '');
      const item = create('li', { className: `glance-item ${state}` });
      item.appendChild(create('span', { className: 'glance-name', textContent: name }));
      item.appendChild(create('span', { className: 'glance-pct', textContent: `${Math.max(0, Math.round(ratio * 100))} %` }));
      const bar = create('span', { className: `glance-bar${isSaving ? ' is-saving' : ''}`, 'aria-hidden': 'true' });
      bar.appendChild(create('i', { style: { width: `${Math.max(0, Math.min(100, ratio * 100))}%` } }));
      item.appendChild(bar);
      const remaining = goal.meta - goal.progresoActual;
      item.appendChild(create('span', {
        className: 'glance-note',
        textContent: isSaving
          ? (remaining > 0 ? `Te faltan ${this.money(remaining, currency)}` : 'Meta cumplida')
          : (remaining >= 0 ? `Te quedan ${this.money(remaining, currency)}` : `Te pasaste por ${this.money(-remaining, currency)}`)
      }));
      list.appendChild(item);
    });
    section.appendChild(list);
    return section;
  },

  // ---------------------------------------------------------------------------
  // Ledger.
  renderLedger(root, transactions, categories, accounts) {
    root.replaceChildren();
    const head = create('div', { className: 'section-head' });
    head.appendChild(create('h2', { id: 'ledger-title', className: 'section-title', textContent: 'Movimientos' }));
    this.ledgerCount = create('span', { className: 'section-count' });
    head.appendChild(this.ledgerCount);
    root.appendChild(head);

    const toolbar = create('div', { className: 'ledger-toolbar' });
    const search = create('label', { className: 'search-field' });
    search.innerHTML = icon('search', 18);
    const input = create('input', { type: 'search', placeholder: 'Buscar por título', 'aria-label': 'Buscar movimientos por título', value: this.filters.texto });
    on(input, 'input', () => {
      this.filters.texto = input.value.trim();
      this.refreshLedger(false);
    });
    search.appendChild(input);
    toolbar.appendChild(search);

    const types = create('div', { className: 'segmented', role: 'group', 'aria-label': 'Tipo de movimiento' });
    [['', 'Todo'], ['expense', 'Gastos'], ['income', 'Ingresos'], ['transfer', 'Transferencias']].forEach(([value, label]) => {
      const button = create('button', { type: 'button', className: 'segmented-option', textContent: label, 'aria-pressed': String(this.filters.tipo === value) });
      on(button, 'click', () => {
        this.filters.tipo = value;
        $$('.segmented-option', types).forEach(option => option.setAttribute('aria-pressed', String(option === button)));
        this.refreshLedger();
      });
      types.appendChild(button);
    });
    toolbar.appendChild(types);

    const more = create('button', { type: 'button', className: 'btn btn-ghost btn-sm ledger-more', innerHTML: `${icon('filter', 18)}<span>Filtros</span>` });
    on(more, 'click', () => this.showFilterModal(categories, transactions));
    this.filterButton = more;
    toolbar.appendChild(more);
    root.appendChild(toolbar);

    this.chipRow = create('div', { className: 'chip-row', 'aria-live': 'polite' });
    root.appendChild(this.chipRow);
    this.ledgerList = create('div', { className: 'ledger-list' });
    root.appendChild(this.ledgerList);
    this.refreshLedger(false);
  },

  advancedFilterCount() {
    return ['accountId', 'categoryId', 'clasificacion', 'montoMin', 'montoMax', 'fechaDesde', 'fechaHasta'].filter(key => this.filters[key] !== '').length;
  },

  refreshLedger(animate = true) {
    if (!this.ledgerList || !this.data) return;
    const { transactions, accounts } = this.data;
    const filtered = this.applyFilters(transactions);
    const count = this.advancedFilterCount();
    this.filterButton.classList.toggle('is-active', count > 0);
    this.filterButton.querySelector('span').textContent = count ? `Filtros (${count})` : 'Filtros';
    this.ledgerCount.textContent = `${filtered.length} de ${transactions.length}`;
    this.renderChips(accounts);

    const list = this.ledgerList;
    list.replaceChildren();
    list.classList.toggle('is-refreshing', animate && !Viz.reducedMotion());
    if (!filtered.length) {
      const empty = create('div', { className: 'empty-state empty-inline' });
      empty.innerHTML = icon(this.hasActiveFilters() ? 'filter' : 'list', 24);
      empty.appendChild(create('p', { className: 'empty-state-title', textContent: this.hasActiveFilters() ? 'Ningún movimiento coincide con los filtros' : 'No hay movimientos este mes' }));
      if (this.hasActiveFilters()) {
        const clear = create('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: 'Quitar filtros' });
        on(clear, 'click', () => this.clearFilters());
        empty.appendChild(clear);
      } else {
        const add = create('button', { type: 'button', className: 'btn btn-primary btn-sm', innerHTML: `${icon('plus', 16)}<span>Nueva transacción</span>` });
        on(add, 'click', () => App.newTransaction({ defaultDate: this.defaultDate() }));
        empty.appendChild(add);
      }
      list.appendChild(empty);
      return;
    }

    const currency = this.data.summary.activeCurrency;
    groupTransactionsByDate(filtered).forEach(group => {
      const day = create('section', { className: 'ledger-day', 'aria-label': formatFechaLarga(group.fecha) });
      const dayHead = create('div', { className: 'day-head' });
      const date = parseFecha(group.fecha);
      const weekday = date.toLocaleDateString(localStorage.getItem('pate_locale') || 'es-AR', { weekday: 'long' });
      const dayName = create('h3', { className: 'day-name' });
      dayName.appendChild(create('span', { className: 'day-number', textContent: String(date.getDate()) }));
      dayName.appendChild(create('span', { textContent: weekday.charAt(0).toUpperCase() + weekday.slice(1) }));
      if (group.fecha === getToday()) dayName.appendChild(create('span', { className: 'day-today', textContent: 'Hoy' }));
      dayHead.appendChild(dayName);
      const net = group.items.reduce((sum, tx) => {
        if (tx.isTransfer || (tx.currencyCode || currency) !== currency) return sum;
        if (tx.isRecurringInstance && tx.occurrenceStatus === 'skipped') return sum;
        if (tx.tipo === 'expense') return sum - tx.monto;
        return sum + tx.monto;
      }, 0);
      if (Math.abs(net) > 0.004) {
        dayHead.appendChild(create('span', {
          className: `day-total ${net < 0 ? 'is-out' : 'is-in'}`,
          textContent: Viz.isPrivate() ? '••••••' : `${net < 0 ? '−' : '+'}${this.money(Math.abs(net), currency)}`
        }));
      }
      day.appendChild(dayHead);
      group.items.forEach(tx => day.appendChild(this.renderRow(tx)));
      list.appendChild(day);
    });
  },

  renderChips(accounts) {
    const row = this.chipRow;
    row.replaceChildren();
    const chip = (label, clear) => {
      const button = create('button', { type: 'button', className: 'chip', 'aria-label': `Quitar filtro: ${label}`, innerHTML: `<span></span>${icon('close', 14)}` });
      $('span', button).textContent = label;
      on(button, 'click', clear);
      row.appendChild(button);
    };
    const f = this.filters;
    if (f.fechaDesde && f.fechaDesde === f.fechaHasta) chip(formatFechaLarga(f.fechaDesde), () => this.clearFilter(['fechaDesde', 'fechaHasta']));
    else {
      if (f.fechaDesde) chip(`Desde ${formatFechaCorta(f.fechaDesde)}`, () => this.clearFilter(['fechaDesde']));
      if (f.fechaHasta) chip(`Hasta ${formatFechaCorta(f.fechaHasta)}`, () => this.clearFilter(['fechaHasta']));
    }
    if (f.accountId) chip(accounts.find(account => account.id === f.accountId)?.nombre || 'Cuenta', () => this.clearFilter(['accountId']));
    if (f.categoryId) chip(this.catMap[f.categoryId]?.nombre || 'Categoría', () => this.clearFilter(['categoryId']));
    if (f.clasificacion) chip(f.clasificacion === 'fijo' ? 'Fijos' : f.clasificacion === 'variable' ? 'Variables' : `Clase ${f.clasificacion}`, () => this.clearFilter(['clasificacion']));
    if (f.montoMin) chip(`Desde ${f.montoMin}`, () => this.clearFilter(['montoMin']));
    if (f.montoMax) chip(`Hasta ${f.montoMax}`, () => this.clearFilter(['montoMax']));
    if (row.childElementCount > 1) {
      const clearAll = create('button', { type: 'button', className: 'btn btn-quiet btn-sm', textContent: 'Quitar todos' });
      on(clearAll, 'click', () => this.clearFilters());
      row.appendChild(clearAll);
    }
    row.hidden = !row.childElementCount;
  },

  clearFilter(keys) {
    keys.forEach(key => { this.filters[key] = ''; });
    this.syncFilterUI();
  },

  clearFilters() {
    Object.keys(this.filters).forEach(key => { this.filters[key] = ''; });
    this.syncFilterUI();
  },

  // Calendar and wallet reflect the filters, so re-render them with the ledger.
  syncFilterUI() {
    const selectedDay = this.filters.fechaDesde && this.filters.fechaDesde === this.filters.fechaHasta ? this.filters.fechaDesde : '';
    $$('.heat-day').forEach(cell => {
      const isOn = Boolean(selectedDay) && cell.getAttribute('aria-label').startsWith(formatFechaLarga(selectedDay));
      cell.classList.toggle('is-selected', isOn);
      cell.setAttribute('aria-pressed', String(isOn));
    });
    $$('.wcard:not(.wcard-add)').forEach((card, index) => {
      const account = this.data.accounts.filter(item => item.activo !== false)[index];
      const isOn = account && this.filters.accountId === account.id;
      card.classList.toggle('is-selected', Boolean(isOn));
      card.setAttribute('aria-pressed', String(Boolean(isOn)));
    });
    const input = $('.ledger-toolbar input');
    if (input) input.value = this.filters.texto;
    $$('.ledger-toolbar .segmented-option').forEach((option, index) => {
      option.setAttribute('aria-pressed', String(['', 'expense', 'income', 'transfer'][index] === this.filters.tipo));
    });
    this.refreshLedger();
  },

  fmtSigned(tx) {
    if (tx.isTransfer) return this.transferAmountText(tx);
    const sign = tx.tipo === 'expense' ? '−' : '+';
    return Viz.isPrivate() ? '••••••' : `${sign}${this.money(tx.monto, tx.currencyCode || 'EUR')}`;
  },

  rowIcon(tx) {
    if (tx.isTransfer) return { name: 'transfer', color: '#8A90C9' };
    if (tx.tipo === 'income') return { name: 'income', color: '#4ECDC4' };
    if (tx.tipo === 'refund') return { name: 'refund', color: '#FFE66D' };
    const category = this.catMap?.[tx.categoryId];
    const parent = category?.parentId ? this.catMap[category.parentId] : null;
    return { name: categoryIconName(category, parent), color: category?.color || parent?.color || '#FF6B6B' };
  },

  renderRow(tx) {
    const category = this.catMap[tx.categoryId];
    const pending = tx.isTransfer ? tx.status !== 'posted' : (tx.isRecurringInstance && tx.occurrenceStatus !== 'posted');
    const skipped = tx.isRecurringInstance && tx.occurrenceStatus === 'skipped';
    const labels = { expense: 'Gasto', income: 'Ingreso', refund: 'Reembolso', transfer: 'Transferencia' };
    const amountText = this.fmtSigned(tx);
    const row = create('div', {
      className: `tx${pending ? ' is-pending' : ''}${skipped ? ' is-skipped' : ''}`,
      role: 'button', tabindex: '0',
      'aria-label': `${labels[tx.tipo] || 'Movimiento'}: ${tx.titulo}, ${Viz.isPrivate() ? 'importe oculto' : amountText}${pending ? ', programado' : ''}. Abrir detalle`
    });
    if (typeof tx.comments === 'string' && tx.comments.length > 0) row.title = `Comentarios: ${tx.comments}`;
    const glyph = this.rowIcon(tx);
    const badge = create('span', { className: 'tx-icon', 'aria-hidden': 'true', innerHTML: icon(glyph.name, 18) });
    badge.style.setProperty('--tone', glyph.color);
    const main = create('span', { className: 'tx-main' });
    main.appendChild(create('span', { className: 'tx-title', textContent: tx.titulo }));
    const meta = create('span', { className: 'tx-meta' });
    meta.appendChild(create('span', { textContent: this.transactionMeta(tx, category) }));
    if (pending && !skipped) meta.appendChild(create('span', { className: 'tx-tag', textContent: 'Programado' }));
    if (skipped) meta.appendChild(create('span', { className: 'tx-tag', textContent: 'Omitido' }));
    if (tx.recurrente && !pending) meta.appendChild(create('span', { className: 'tx-tag is-quiet', innerHTML: `${icon('repeat', 12)}Recurrente` }));
    main.appendChild(meta);
    const account = create('span', { className: 'tx-account', textContent: tx.isTransfer ? '' : (tx.accountName || '') });
    const amount = create('span', { className: `tx-amount is-${tx.isTransfer ? 'transfer' : tx.tipo}`, textContent: amountText });
    row.append(badge, main, account, amount);
    const open = () => this.showTransactionOptions(tx, this.catMap);
    on(row, 'click', open);
    on(row, 'keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    return row;
  },

  // Secondary line of a ledger row, written as plain language.
  transactionMeta(tx, category) {
    if (tx.isTransfer) return tx.accountName;
    if (tx.tipo === 'income') return `Ingreso${tx.clasificacion ? ` ${tx.clasificacion}` : ''}`;
    if (tx.tipo === 'refund') return category ? `Reintegro de ${category.nombre}` : 'Reintegro';
    return category ? category.nombre : 'Sin categoría';
  },

  transferAmountText(tx) {
    if (Viz.isPrivate()) return '••••••';
    if (tx.fromCurrency === tx.toCurrency && tx.monto === tx.receivedAmount) {
      return this.money(tx.monto, tx.fromCurrency);
    }
    return `${this.money(tx.monto, tx.fromCurrency)} a ${this.money(tx.receivedAmount, tx.toCurrency)}`;
  },

  // Kept for pages that still mark values as sensitive.
  markSensitive(element, value = element.textContent) {
    element.classList.add('sensitive-value');
    element.dataset.publicValue = value;
    element.textContent = Viz.isPrivate() ? '••••••' : value;
  },

  applyPrivacy(hidden) {
    localStorage.setItem('pate_hide_income', String(hidden));
    App.refreshRoute();
  },

  // ---------------------------------------------------------------------------
  // Detail sheets.
  detailHeader(tx, amountText) {
    const glyph = this.rowIcon(tx);
    const header = create('div', { className: 'detail-hero' });
    const badge = create('span', { className: 'tx-icon tx-icon-lg', 'aria-hidden': 'true', innerHTML: icon(glyph.name, 22) });
    badge.style.setProperty('--tone', glyph.color);
    header.appendChild(badge);
    const text = create('div');
    text.appendChild(create('p', { className: 'detail-title', textContent: tx.titulo }));
    text.appendChild(create('p', { className: `detail-amount is-${tx.isTransfer ? 'transfer' : tx.tipo}`, textContent: amountText }));
    header.appendChild(text);
    return header;
  },

  detailList(rows) {
    const list = create('dl', { className: 'detail-list' });
    rows.filter(Boolean).forEach(([label, value]) => {
      const row = create('div');
      row.appendChild(create('dt', { textContent: label }));
      row.appendChild(create('dd', { textContent: value }));
      list.appendChild(row);
    });
    return list;
  },

  showTransactionOptions(tx, catMap) {
    if (tx.isTransfer) return this.showTransferDetails(tx);
    const refresh = () => this.render({ month: this.currentMonth });
    const footer = create('div', { className: 'modal-actions' });
    const remove = create('button', {
      className: 'btn btn-danger-ghost', type: 'button',
      innerHTML: `${icon('trash', 18)}<span>${tx.isRecurringInstance ? 'Omitir ocurrencia' : 'Eliminar'}</span>`,
      disabled: tx.isRecurringInstance && tx.occurrenceStatus === 'posted'
    });
    on(remove, 'click', async () => {
      try {
        if (tx.isRecurringInstance) await API.transactions.skipOccurrence(tx.originalId, tx.fecha);
        else await API.transactions.delete(tx.id);
        Modal.hide();
        showToast(tx.isRecurringInstance ? 'Ocurrencia omitida' : 'Transacción eliminada');
        refresh();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    footer.appendChild(remove);
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    if (tx.isRecurringInstance && tx.occurrenceStatus !== 'posted' && tx.occurrenceStatus !== 'skipped' && tx.fecha <= getToday()) {
      footer.appendChild(create('button', {
        className: 'btn btn-ghost', type: 'button', textContent: 'Contabilizar ocurrencia',
        onClick: async () => {
          try {
            await API.transactions.postOccurrence(tx.originalId, tx.fecha);
            Modal.hide();
            showToast('Ocurrencia contabilizada');
            await refresh();
          } catch (error) { showToast(error.message, 'error'); }
        }
      }));
    }
    footer.appendChild(create('button', {
      className: 'btn btn-primary', type: 'button',
      innerHTML: `${icon('edit', 18)}<span>Editar</span>`,
      onClick: () => {
        Modal.hide();
        TransactionForm.show(refresh, tx);
      }
    }));

    const category = catMap[tx.categoryId];
    const parent = category?.parentId ? catMap[category.parentId] : null;
    const body = create('div', { className: 'detail' });
    body.appendChild(this.detailHeader(tx, this.fmtSigned(tx)));
    const status = tx.isRecurringInstance
      ? ({ posted: 'Contabilizada', skipped: 'Omitida' }[tx.occurrenceStatus] || 'Programada')
      : null;
    body.appendChild(this.detailList([
      tx.tipo !== 'income' && ['Categoría', category ? (parent ? `${parent.nombre}, ${category.nombre}` : category.nombre) : 'Sin categoría'],
      ['Fecha', formatFechaLarga(tx.fecha)],
      tx.accountName && ['Cuenta', `${tx.accountName} (${tx.currencyCode || 'EUR'})`],
      tx.tipo === 'expense' && ['Clasificación', tx.clasificacion === 'fijo' ? 'Fijo' : 'Variable'],
      tx.tipo === 'income' && tx.clasificacion && ['Clasificación', tx.clasificacion],
      tx.recurrente && ['Frecuencia', { monthly: 'Mensual', bimonthly: 'Bimensual', quarterly: 'Trimestral', semiannual: 'Semestral', annual: 'Anual' }[tx.frecuencia] || 'Recurrente'],
      status && ['Estado', status],
      typeof tx.comments === 'string' && tx.comments.length > 0 && ['Comentarios', tx.comments]
    ]));
    Modal.show('Detalle del movimiento', body, { footer });
  },

  showTransferDetails(tx) {
    const body = create('div', { className: 'detail' });
    body.appendChild(this.detailHeader({ ...tx, tipo: 'transfer' }, this.transferAmountText(tx)));
    const masked = value => (Viz.isPrivate() ? '••••••' : value);
    body.appendChild(this.detailList([
      ['Recorrido', tx.accountName],
      ['Fecha', formatFechaLarga(tx.fecha)],
      ['Estado', tx.status === 'posted' ? 'Contabilizada' : 'Programada'],
      ['Débito total', masked(formatearMoneda(tx.totalDebit, tx.fromCurrency))],
      tx.fromCurrency !== tx.toCurrency && ['Tasa efectiva', masked(`${formatearMoneda(tx.receivedAmount, tx.toCurrency)} por ${formatearMoneda(tx.monto, tx.fromCurrency)}`)],
      tx.feeAmount && ['Comisión', masked(formatearMoneda(tx.feeAmount, tx.fromCurrency))]
    ]));
    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { className: 'btn btn-ghost', type: 'button', textContent: 'Cerrar', onClick: () => Modal.hide() }));
    const settingsButton = create('button', { className: 'btn btn-primary', type: 'button', textContent: 'Administrar transferencias' });
    on(settingsButton, 'click', () => {
      Modal.hide();
      Router.navigate('/settings?section=accounts');
    });
    footer.appendChild(settingsButton);
    Modal.show('Transferencia o conversión', body, { footer });
  },

  // ---------------------------------------------------------------------------
  // Filters.
  hasActiveFilters() {
    return Object.values(this.filters).some(v => v !== '');
  },

  applyFilters(transactions) {
    return transactions.filter(tx => {
      if (this.filters.tipo && tx.tipo !== this.filters.tipo) return false;
      if (this.filters.accountId && tx.accountId !== this.filters.accountId && !tx.accountIds?.includes(this.filters.accountId)) return false;
      if (this.filters.categoryId && tx.categoryId !== this.filters.categoryId && this.catMap?.[tx.categoryId]?.parentId !== this.filters.categoryId) return false;
      if (this.filters.clasificacion && tx.clasificacion !== this.filters.clasificacion) return false;
      const filteredAmount = tx.isTransfer && this.filters.accountId === tx.toAccountId ? tx.receivedAmount : tx.monto;
      if (this.filters.texto) {
        const q = normalizeText(this.filters.texto);
        if (!normalizeText(tx.titulo).includes(q)) return false;
      }
      if (this.filters.montoMin && filteredAmount < parseFloat(this.filters.montoMin)) return false;
      if (this.filters.montoMax && filteredAmount > parseFloat(this.filters.montoMax)) return false;
      if (this.filters.fechaDesde && tx.fecha < this.filters.fechaDesde) return false;
      if (this.filters.fechaHasta && tx.fecha > this.filters.fechaHasta) return false;
      return true;
    });
  },

  showFilterModal(categories, transactions) {
    const form = create('div', { className: 'form-grid' });
    const field = (label, control, wide = false) => {
      const group = create('div', { className: `form-group${wide ? ' is-wide' : ''}` });
      const id = `filter-${Math.random().toString(36).slice(2, 8)}`;
      control.id = id;
      group.appendChild(create('label', { textContent: label, for: id }));
      group.appendChild(control);
      form.appendChild(group);
      return control;
    };
    const select = options => {
      const element = create('select', { className: 'form-control' });
      options.forEach(([value, label]) => element.appendChild(create('option', { value, textContent: label })));
      return element;
    };

    const knownAccountMap = new Map();
    (this.data?.accounts || []).forEach(account => knownAccountMap.set(account.id, { id: account.id, name: account.nombre, currency: account.currency }));
    transactions.forEach(tx => {
      if (tx.accountId && !knownAccountMap.has(tx.accountId)) knownAccountMap.set(tx.accountId, { id: tx.accountId, name: tx.isTransfer ? tx.fromAccountName : tx.accountName, currency: tx.currencyCode });
    });
    const knownAccounts = Array.from(knownAccountMap.values());
    const accountSelect = field('Cuenta', select([['', 'Todas las cuentas'], ...knownAccounts.map(account => [account.id, `${account.name} (${account.currency})`])]), true);
    accountSelect.value = this.filters.accountId;

    const parents = categories.filter(c => !c.parentId);
    const categoryOptions = [['', 'Todas']];
    parents.forEach(cat => {
      categoryOptions.push([cat.id, cat.nombre]);
      categories.filter(child => child.parentId === cat.id).forEach(child => categoryOptions.push([child.id, `   ${child.nombre}`]));
    });
    const catSelect = field('Categoría', select(categoryOptions));
    catSelect.value = this.filters.categoryId;

    const clasifSelect = field('Clasificación', select([['', 'Todas'], ['fijo', 'Fijo'], ['variable', 'Variable'], ['A', 'Ingreso A'], ['B', 'Ingreso B'], ['Mixto', 'Ingreso mixto']]));
    clasifSelect.value = this.filters.clasificacion;

    const minInput = field('Monto mínimo', create('input', { className: 'form-control', type: 'number', step: '0.01', min: '0', placeholder: '0', inputmode: 'decimal' }));
    minInput.value = this.filters.montoMin;
    const maxInput = field('Monto máximo', create('input', { className: 'form-control', type: 'number', step: '0.01', min: '0', placeholder: 'Sin límite', inputmode: 'decimal' }));
    maxInput.value = this.filters.montoMax;
    const fdInput = field('Desde', create('input', { className: 'form-control', type: 'date' }));
    fdInput.value = this.filters.fechaDesde;
    const fhInput = field('Hasta', create('input', { className: 'form-control', type: 'date' }));
    fhInput.value = this.filters.fechaHasta;

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('button', {
      className: 'btn btn-ghost', type: 'button', textContent: 'Limpiar',
      onClick: () => {
        Modal.hide();
        this.clearFilters();
      }
    }));
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-primary', type: 'button', textContent: 'Aplicar filtros',
      onClick: () => {
        if ((minInput.value || maxInput.value) && !accountSelect.value && new Set(knownAccounts.map(account => account.currency)).size > 1) {
          showToast('Elegí una cuenta para filtrar importes de una sola moneda', 'error');
          return;
        }
        Object.assign(this.filters, {
          accountId: accountSelect.value,
          categoryId: catSelect.value,
          clasificacion: clasifSelect.value,
          montoMin: minInput.value,
          montoMax: maxInput.value,
          fechaDesde: fdInput.value,
          fechaHasta: fhInput.value
        });
        Modal.hide();
        this.syncFilterUI();
      }
    }));

    Modal.show('Filtrar movimientos', form, { footer });
  }
};
