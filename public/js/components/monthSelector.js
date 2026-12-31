function monthLongName(year, month) {
  const raw = new Date(year, month - 1).toLocaleDateString(localStorage.getItem('pate_locale') || 'es-AR', { month: 'long' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function createMonthSelector(currentMonth, onChange, options = {}) {
  const container = create('div', { className: 'month-nav', role: 'group', 'aria-label': 'Mes' });
  const [year, month] = currentMonth.split('-').map(Number);
  const monthName = monthLongName(year, month);

  const btnPrev = create('button', { type: 'button', className: 'month-step', innerHTML: icon('chevronLeft', 18), 'aria-label': 'Mes anterior', title: 'Mes anterior' });
  const label = create(options.titleTag || 'h2', { className: 'month-label' });
  // Month and year open their own pickers; the arrows still step one month.
  const nameButton = create('button', {
    type: 'button', className: 'month-name month-pick', textContent: monthName,
    'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': `${monthName}. Elegir mes`
  });
  const yearButton = create('button', {
    type: 'button', className: 'month-year month-pick', textContent: String(year),
    'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': `${year}. Elegir año`
  });
  label.append(nameButton, yearButton);
  const btnNext = create('button', { type: 'button', className: 'month-step', innerHTML: icon('chevronRight', 18), 'aria-label': 'Mes siguiente', title: 'Mes siguiente' });

  const latest = options.allowFuture ? null : getCurrentMonth();
  if (latest && currentMonth >= latest) btnNext.disabled = true;

  on(btnPrev, 'click', () => onChange(addMonths(currentMonth, -1)));
  on(btnNext, 'click', () => onChange(addMonths(currentMonth, 1)));
  on(nameButton, 'click', () => MonthPicker.open(nameButton, { mode: 'month', year, month, latest, onPick: onChange, anchor: label }));
  on(yearButton, 'click', () => MonthPicker.open(yearButton, { mode: 'year', year, month, latest, onPick: onChange, anchor: label }));

  container.append(btnPrev, label, btnNext);
  if (currentMonth !== getCurrentMonth()) {
    const today = create('button', { type: 'button', className: 'month-today', textContent: 'Hoy' });
    on(today, 'click', () => onChange(getCurrentMonth()));
    container.appendChild(today);
  }
  return container;
}

// Month grid and year list popovers for the month selector.
const MonthPicker = {
  root: null,
  trigger: null,
  firstYear: null,

  // Earliest year with movements, fetched once per session.
  async earliestYear() {
    if (this.firstYear) return this.firstYear;
    const current = Number(getCurrentMonth().slice(0, 4));
    try {
      const all = await API.transactions.list();
      const years = (all || []).map(tx => Number(String(tx.fecha || '').slice(0, 4))).filter(Boolean);
      this.firstYear = Math.min(current, ...years);
    } catch {
      return current - 3;
    }
    return this.firstYear;
  },

  async open(trigger, { mode, year, month, latest, onPick, anchor }) {
    if (this.trigger === trigger) return this.close();
    this.close(false);
    this.trigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    const current = getCurrentMonth();
    const [nowYear, nowMonth] = current.split('-').map(Number);
    const sheet = document.body.classList.contains('mobile-mode') && window.innerWidth < 640;
    const root = create('div', {
      className: `month-popover is-${mode}${sheet ? ' is-sheet' : ''}`,
      role: 'dialog', 'aria-modal': 'false', 'aria-label': mode === 'month' ? 'Elegir mes' : 'Elegir año'
    });
    const grid = create('div', { className: 'month-popover-grid', role: 'listbox', 'aria-label': mode === 'month' ? `Meses de ${year}` : 'Años' });
    const pick = value => { this.close(); onPick(value); };

    if (mode === 'month') {
      root.appendChild(create('p', { className: 'month-popover-title', textContent: String(year) }));
      for (let m = 1; m <= 12; m++) {
        const value = `${year}-${String(m).padStart(2, '0')}`;
        const name = monthLongName(year, m);
        const option = create('button', {
          type: 'button', role: 'option', className: 'month-option', textContent: name.slice(0, 3),
          'aria-label': `${name} de ${year}`, 'aria-selected': String(m === month)
        });
        if (year === nowYear && m === nowMonth) option.classList.add('is-today');
        if (latest && value > latest) option.disabled = true;
        on(option, 'click', () => pick(value));
        grid.appendChild(option);
      }
    } else {
      root.appendChild(create('p', { className: 'month-popover-title', textContent: 'Año' }));
      const first = Math.min(await this.earliestYear(), year);
      if (this.trigger !== trigger) return; // closed while loading
      const last = Math.max(nowYear + 1, year);
      for (let y = last; y >= first; y--) {
        const option = create('button', {
          type: 'button', role: 'option', className: 'month-option', textContent: String(y), 'aria-selected': String(y === year)
        });
        if (y === nowYear) option.classList.add('is-today');
        let target = `${y}-${String(month).padStart(2, '0')}`;
        if (latest && target > latest) target = latest;
        if (latest && `${y}-01` > latest) option.disabled = true;
        on(option, 'click', () => pick(target));
        grid.appendChild(option);
      }
    }
    root.appendChild(grid);

    // Keyboard: arrows move through the grid, Escape closes, Tab stays inside.
    const columns = 3;
    on(root, 'keydown', event => {
      const options = $$('.month-option:not(:disabled)', grid);
      const index = options.indexOf(document.activeElement);
      const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
      } else if (moves[event.key] !== undefined) {
        event.preventDefault();
        const next = options[Math.max(0, Math.min(options.length - 1, (index < 0 ? 0 : index) + moves[event.key]))];
        next?.focus();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const step = event.shiftKey ? -1 : 1;
        options[(index + step + options.length) % options.length]?.focus();
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        options[event.key === 'Home' ? 0 : options.length - 1]?.focus();
      }
    });

    if (sheet) {
      const backdrop = create('div', { className: 'month-popover-backdrop' });
      on(backdrop, 'click', () => this.close());
      document.body.append(backdrop, root);
      this.backdrop = backdrop;
    } else {
      document.body.appendChild(root);
      const box = (anchor || trigger).getBoundingClientRect();
      const width = root.offsetWidth;
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, box.left + box.width / 2 - width / 2));
      root.style.left = `${left + window.scrollX}px`;
      root.style.top = `${box.bottom + window.scrollY + 10}px`;
    }
    this.root = root;
    const selected = $('.month-option[aria-selected="true"]', grid) || $('.month-option:not(:disabled)', grid);
    selected?.scrollIntoView({ block: 'center' });
    selected?.focus({ preventScroll: true });

    this.outside = event => {
      if (!root.contains(event.target) && event.target !== trigger) this.close(false);
    };
    setTimeout(() => document.addEventListener('pointerdown', this.outside), 0);
    this.onScroll = () => { if (!sheet) this.close(false); };
    window.addEventListener('resize', this.onScroll);
  },

  close(returnFocus = true) {
    if (!this.trigger) return;
    const trigger = this.trigger;
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', this.outside);
    window.removeEventListener('resize', this.onScroll);
    const root = this.root;
    const backdrop = this.backdrop;
    this.root = null;
    this.backdrop = null;
    this.trigger = null;
    if (root) {
      root.classList.add('is-leaving');
      setTimeout(() => root.remove(), Viz.reducedMotion() ? 0 : 160);
    }
    backdrop?.remove();
    if (returnFocus && trigger.isConnected) trigger.focus();
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { monthLongName, createMonthSelector, MonthPicker };
}
