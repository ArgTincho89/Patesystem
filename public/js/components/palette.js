// Command palette: Ctrl/Cmd+K jumps to any page or starts a common action.
const Palette = {
  overlay: null,
  activeIndex: 0,
  results: [],
  previousFocus: null,

  init() {
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!App.user) return;
        event.preventDefault();
        if (this.overlay) this.close();
        else this.open();
      }
    });
  },

  commands() {
    const go = route => () => Router.navigate(route);
    return [
      { group: 'Ir a', label: 'Inicio', icon: 'home', run: go('/home'), keywords: 'home flujo movimientos' },
      App.isDesktop()
        ? { group: 'Ir a', label: 'Analítica del mes', icon: 'summary', run: go('/home?tab=resumen'), keywords: 'resumen analitica gastos categorias' }
        : { group: 'Ir a', label: 'Resumen del mes', icon: 'summary', run: go('/summary'), keywords: 'resumen gastos categorias' },
      { group: 'Ir a', label: 'Análisis', icon: 'trends', run: go('/estadisticas'), keywords: 'estadisticas tendencias evolucion' },
      { group: 'Ir a', label: 'Metas', icon: 'goals', run: go('/goals'), keywords: 'objetivos ahorro limites' },
      { group: 'Ir a', label: 'Categorías', icon: 'categories', run: go('/categories') },
      { group: 'Ir a', label: 'Cuentas y transferencias', icon: 'wallet', run: go('/settings?section=accounts'), keywords: 'configuracion saldos' },
      { group: 'Ir a', label: 'Avisos de saldo', icon: 'bell', run: go('/settings?section=alerts'), keywords: 'configuracion alertas pronostico' },
      { group: 'Ir a', label: 'Perfil', icon: 'profile', run: go('/profile'), keywords: 'cuenta usuario email contraseña' },
      { group: 'Acciones', label: 'Nueva transacción', icon: 'plus', run: () => App.newTransaction(), keywords: 'gasto ingreso reembolso agregar' },
      { group: 'Acciones', label: 'Nueva transferencia', icon: 'transfer', run: () => App.newTransfer(), keywords: 'conversion mover dinero cuentas' },
      { group: 'Acciones', label: 'Nueva meta', icon: 'goals', run: () => App.newGoal(), keywords: 'objetivo limite ahorro' },
      { group: 'Acciones', label: 'Nueva categoría', icon: 'categories', run: () => App.newCategory() },
      { group: 'Acciones', label: Viz.isPrivate() ? 'Mostrar importes' : 'Ocultar importes', icon: Viz.isPrivate() ? 'eye' : 'eyeOff', run: () => App.togglePrivacy(), keywords: 'privacidad' },
      { group: 'Acciones', label: App.isDesktop() ? 'Cambiar a vista móvil' : 'Cambiar a vista de escritorio', icon: App.isDesktop() ? 'phone' : 'monitor', run: () => App.setExperience(App.isDesktop() ? 'mobile' : 'desktop'), keywords: 'experiencia escritorio movil vista diseño' },
      { group: 'Acciones', label: 'Cerrar sesión', icon: 'logout', run: () => App.logout(), keywords: 'salir logout' }
    ];
  },

  // Subsequence match with bonuses for word starts and consecutive letters.
  score(query, text) {
    if (!query) return 1;
    const q = normalizeText(query);
    const t = normalizeText(text);
    let score = 0;
    let ti = 0;
    let streak = 0;
    for (const char of q) {
      if (char === ' ') continue;
      const found = t.indexOf(char, ti);
      if (found === -1) return -1;
      const wordStart = found === 0 || t[found - 1] === ' ';
      streak = found === ti ? streak + 1 : 0;
      score += 1 + (wordStart ? 3 : 0) + streak * 2 - Math.min(found - ti, 6) * 0.2;
      ti = found + 1;
    }
    return score;
  },

  open() {
    if (this.overlay) return;
    this.previousFocus = document.activeElement;
    const overlay = create('div', { className: 'palette-overlay' });
    const dialog = create('div', { className: 'palette', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Buscar o ir a' });
    const field = create('div', { className: 'palette-field' });
    field.innerHTML = icon('search', 20);
    const input = create('input', {
      className: 'palette-input', type: 'text', placeholder: 'Buscar una página o acción',
      role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false'
    });
    field.appendChild(input);
    field.appendChild(create('kbd', { textContent: 'Esc' }));
    const list = create('ul', { className: 'palette-list', id: 'palette-list', role: 'listbox' });
    const foot = create('div', { className: 'palette-foot', 'aria-hidden': 'true' });
    foot.innerHTML = '<span><kbd>↑</kbd><kbd>↓</kbd> moverte</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span>';
    dialog.append(field, list, foot);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    this.overlay = overlay;
    this.input = input;
    this.list = list;

    on(overlay, 'click', event => { if (event.target === overlay) this.close(); });
    on(input, 'input', () => { this.activeIndex = 0; this.renderList(); });
    on(dialog, 'keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); this.close(); }
      else if (event.key === 'ArrowDown') { event.preventDefault(); this.move(1); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); this.move(-1); }
      else if (event.key === 'Enter') { event.preventDefault(); this.run(this.results[this.activeIndex]); }
      else if (event.key === 'Tab') event.preventDefault();
    });
    this.activeIndex = 0;
    this.renderList();
    input.focus();
  },

  renderList() {
    const query = this.input.value.trim();
    this.results = this.commands()
      .map(command => ({ ...command, score: Math.max(this.score(query, command.label), this.score(query, command.keywords || '') - 2) }))
      .filter(command => command.score >= 0);
    if (query) this.results.sort((a, b) => b.score - a.score);
    this.list.replaceChildren();
    if (!this.results.length) {
      this.list.appendChild(create('li', { className: 'palette-empty', textContent: `No hay resultados para “${query}”` }));
      this.input.removeAttribute('aria-activedescendant');
      return;
    }
    let lastGroup = null;
    this.results.forEach((command, index) => {
      if (!query && command.group !== lastGroup) {
        this.list.appendChild(create('li', { className: 'palette-group', role: 'presentation', textContent: command.group }));
        lastGroup = command.group;
      }
      const item = create('li', {
        className: 'palette-item', role: 'option', id: `palette-opt-${index}`,
        'aria-selected': String(index === this.activeIndex),
        innerHTML: `<span class="palette-icon">${icon(command.icon, 18)}</span><span class="palette-label"></span><span class="palette-kind">${command.group === 'Ir a' ? 'Página' : 'Acción'}</span>`
      });
      $('.palette-label', item).textContent = command.label;
      on(item, 'pointermove', () => { if (this.activeIndex !== index) { this.activeIndex = index; this.highlight(); } });
      on(item, 'click', () => this.run(command));
      this.list.appendChild(item);
    });
    this.highlight();
  },

  highlight() {
    $$('.palette-item', this.list).forEach((item, index) => {
      const active = index === this.activeIndex;
      item.setAttribute('aria-selected', String(active));
      if (active) {
        this.input.setAttribute('aria-activedescendant', item.id);
        item.scrollIntoView({ block: 'nearest' });
      }
    });
  },

  move(delta) {
    if (!this.results.length) return;
    this.activeIndex = (this.activeIndex + delta + this.results.length) % this.results.length;
    this.highlight();
  },

  run(command) {
    if (!command) return;
    this.close(false);
    command.run();
  },

  close(restoreFocus = true) {
    if (!this.overlay) return;
    this.overlay.remove();
    this.overlay = null;
    if (restoreFocus && this.previousFocus?.isConnected) this.previousFocus.focus();
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Palette;
}
