const SettingsPage = {
  section: 'accounts',
  settings: null,
  accounts: [],
  currencies: ['EUR', 'USD', 'ARS', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY', 'BRL', 'CLP', 'MXN', 'CNY', 'UYU', 'PYG', 'COP', 'PEN', 'BOB', 'CRC', 'DOP', 'PLN', 'SEK', 'NOK', 'DKK', 'NZD', 'INR', 'ZAR', 'KRW'],

  async render(params = {}) {
    this.section = ['accounts', 'alerts'].includes(params.section) ? params.section : this.section;
    const content = $('#page-content');
    if (!content.querySelector('.page-settings')) {
      content.innerHTML = '<div class="page page-settings is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton skeleton-hero"></div></div>';
    }
    try {
      const [setup, accounts] = await Promise.all([API.accounts.setup(), API.accounts.list()]);
      this.settings = setup.settings;
      this.accounts = accounts;
      localStorage.setItem('pate_app_currency', this.settings.appCurrency || 'EUR');
      localStorage.setItem('pate_locale', this.settings.locale || 'es-AR');
      this.renderContent(content);
      if (typeof App !== 'undefined' && App.refreshAlertIndicator) App.refreshAlertIndicator();
    } catch (error) {
      const message = create('div', { className: 'empty-state', role: 'alert' });
      message.appendChild(create('p', { textContent: `No se pudo cargar la configuración: ${error.message}` }));
      content.replaceChildren(message);
    }
  },

  renderContent(content) {
    const page = create('div', { className: 'page page-settings' });
    const head = create('header', { className: 'page-head' });
    const titleBlock = create('div');
    titleBlock.appendChild(create('h1', { className: 'page-title', textContent: 'Configuración' }));
    titleBlock.appendChild(create('p', { className: 'page-sub', textContent: 'Cuentas, transferencias entre ellas y avisos de saldo.' }));
    head.appendChild(titleBlock);
    const hidden = Viz.isPrivate();
    const privacy = create('button', {
      className: 'icon-btn', type: 'button', 'aria-pressed': String(hidden),
      'aria-label': hidden ? 'Mostrar importes' : 'Ocultar importes', title: hidden ? 'Mostrar importes' : 'Ocultar importes',
      innerHTML: icon(hidden ? 'eyeOff' : 'eye', 20)
    });
    on(privacy, 'click', () => App.togglePrivacy());
    head.appendChild(privacy);
    page.appendChild(head);

    const navigation = create('nav', { className: 'tabs', 'aria-label': 'Secciones de configuración' });
    [['accounts', 'Cuentas', 'wallet'], ['alerts', 'Avisos', 'bell']].forEach(([id, label, iconName]) => {
      const button = create('button', {
        className: `tab${this.section === id ? ' is-active' : ''}`,
        type: 'button', innerHTML: `${icon(iconName, 18)}<span>${label}</span>`,
        'aria-current': this.section === id ? 'page' : 'false'
      });
      if (id === 'alerts') button.dataset.route = '/settings';
      on(button, 'click', () => Router.navigate(`/settings?section=${id}`));
      navigation.appendChild(button);
    });
    page.appendChild(navigation);
    const panel = create('div', { className: 'settings-panel' });
    page.appendChild(panel);
    Motion.swap(content, page);
    if (this.section === 'accounts') this.renderAccounts(panel);
    else this.renderAlerts(panel);
  },

  renderAccounts(panel) {
    const section = create('section', { className: 'panel', 'aria-labelledby': 'accounts-title' });
    const heading = create('div', { className: 'section-head' });
    heading.appendChild(create('h2', { id: 'accounts-title', className: 'section-title', textContent: 'Cuentas' }));
    const add = create('button', { className: 'btn btn-ghost btn-sm', type: 'button', innerHTML: `${icon('plus', 16)}<span>Agregar cuenta</span>` });
    on(add, 'click', () => this.showAccountForm());
    heading.appendChild(add);
    section.appendChild(heading);
    const list = create('div', { className: 'row-list' });
    this.accounts.forEach(account => list.appendChild(this.renderAccount(account)));
    if (!this.accounts.length) list.appendChild(create('p', { className: 'panel-text', textContent: 'Todavía no hay cuentas.' }));
    section.appendChild(list);
    panel.appendChild(section);

    const transfers = create('section', { className: 'panel', 'aria-labelledby': 'transfers-title' });
    const transferHeading = create('div', { className: 'section-head' });
    transferHeading.appendChild(create('h2', { id: 'transfers-title', className: 'section-title', textContent: 'Transferencias y conversiones' }));
    const transferButton = create('button', { className: 'btn btn-ghost btn-sm', type: 'button', innerHTML: `${icon('transfer', 16)}<span>Nueva transferencia</span>` });
    on(transferButton, 'click', () => this.showTransferForm());
    transferHeading.appendChild(transferButton);
    transfers.appendChild(transferHeading);
    panel.appendChild(transfers);
    this.renderTransfers(transfers);
  },

  renderAccount(account) {
    const row = create('article', { className: `row-item acct-row${account.activo ? '' : ' is-archived'}` });
    const look = HomePage.cardTreatment(account, this.accounts.indexOf(account));
    const chip = create('span', { className: 'acct-chip', textContent: account.currency, 'aria-hidden': 'true' });
    chip.style.setProperty('--wc-from', look.from);
    chip.style.setProperty('--wc-to', look.to);
    chip.style.setProperty('--wc-ink', look.ink);
    row.appendChild(chip);
    const text = create('div', { className: 'row-text' });
    const title = create('h3', { className: 'row-title', textContent: account.nombre });
    if (account.primary) title.appendChild(create('span', { className: 'badge', textContent: 'Principal' }));
    if (!account.activo) title.appendChild(create('span', { className: 'badge is-muted', textContent: 'Archivada' }));
    text.appendChild(title);
    text.appendChild(create('p', { className: 'row-meta', textContent: account.reconciled ? `Conciliada${account.openingDate ? ` desde ${formatFechaCorta(account.openingDate)}` : ''}` : 'Sin conciliar' }));
    row.appendChild(text);
    const balance = create('span', { className: 'row-amount sensitive-value' });
    this.setSensitive(balance, account.balanceStatus === 'verified' ? HomePage.money(account.balance, account.currency) : 'Por conciliar');
    row.appendChild(balance);
    const actions = create('div', { className: 'row-actions' });
    const detail = create('button', { className: 'btn btn-ghost btn-sm', type: 'button', textContent: 'Movimientos' });
    on(detail, 'click', () => this.showAccountDetails(account));
    actions.appendChild(detail);
    const run = task => async () => {
      try { await task(); await this.render(); }
      catch (error) { showToast(error.message, 'error'); }
    };
    actions.appendChild(Menu.trigger(`Más acciones para ${account.nombre}`, () => [
      { label: account.reconciled ? 'Editar conciliación' : 'Conciliar saldo', icon: 'reconcile', run: () => this.showReconcileForm(account) },
      { label: 'Editar cuenta', icon: 'edit', run: () => this.showAccountForm(account) },
      !account.primary && account.activo && { label: 'Hacer principal', icon: 'star', run: run(() => API.accounts.update(account.id, { primary: true })) },
      !account.primary && account.activo && { label: 'Archivar', icon: 'archive', run: run(() => API.accounts.archive(account.id)) },
      !account.primary && { label: 'Eliminar', icon: 'trash', danger: true, run: () => this.confirm(`Eliminar ${account.nombre}`, 'La cuenta se elimina de forma permanente.', 'Eliminar cuenta', run(() => API.accounts.delete(account.id))) }
    ]));
    row.appendChild(actions);
    return row;
  },

  confirm(title, text, actionLabel, action) {
    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Cancelar', onClick: () => Modal.hide() }));
    footer.appendChild(create('button', {
      type: 'button', className: 'btn btn-danger', textContent: actionLabel,
      onClick: async () => { Modal.hide(); await action(); }
    }));
    Modal.show(title, create('p', { className: 'modal-text', textContent: text }), { footer });
  },

  async renderTransfers(panel) {
    const list = create('div', { className: 'row-list' });
    panel.appendChild(list);
    try {
      const [transfers, transactions] = await Promise.all([API.transfers.list(), API.transactions.list()]);
      if (!transfers.length) list.appendChild(create('p', { className: 'panel-text', textContent: 'Todavía no hay transferencias. Usalas para mover dinero entre cuentas o registrar una compra de moneda.' }));
      [...transfers].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).forEach(transfer => {
        const row = create('article', { className: `row-item transfer-row${transfer.status === 'posted' ? '' : ' is-pending'}` });
        const badge = create('span', { className: 'tx-icon', 'aria-hidden': 'true', innerHTML: icon('transfer', 18) });
        badge.style.setProperty('--tone', '#8A90C9');
        row.appendChild(badge);
        const info = create('div', { className: 'row-text' });
        const from = this.accounts.find(account => account.id === transfer.fromAccountId)?.nombre || 'Cuenta archivada';
        const to = this.accounts.find(account => account.id === transfer.toAccountId)?.nombre || 'Cuenta archivada';
        const title = create('h3', { className: 'row-title', textContent: `${from} a ${to}` });
        if (transfer.status !== 'posted') title.appendChild(create('span', { className: 'badge is-warn', textContent: 'Programada' }));
        info.appendChild(title);
        const sentText = formatearMoneda(ledgerAmount(transfer.sentMinor, transfer.fromCurrency), transfer.fromCurrency);
        const receivedText = formatearMoneda(ledgerAmount(transfer.receivedMinor, transfer.toCurrency), transfer.toCurrency);
        const debitText = formatearMoneda(ledgerAmount(transfer.sentMinor + (transfer.feeMinor || 0), transfer.fromCurrency), transfer.fromCurrency);
        const isConversion = transfer.fromCurrency !== transfer.toCurrency;
        const metaParts = [formatFechaLarga(transfer.fecha)];
        if (transfer.reference) metaParts.unshift(transfer.reference);
        info.appendChild(create('p', { className: 'row-meta', textContent: metaParts.join(', ') }));
        if (isConversion || transfer.feeMinor) {
          const rate = create('p', { className: 'row-meta sensitive-value' });
          this.setSensitive(rate, isConversion
            ? `Tasa efectiva: ${receivedText} por ${sentText}. Débito total ${debitText}.`
            : `Débito total ${debitText}.`);
          info.appendChild(rate);
        }
        if (transfer.feeMinor) {
          const fee = create('p', { className: 'row-meta sensitive-value' });
          this.setSensitive(fee, `Comisión: ${formatearMoneda(ledgerAmount(transfer.feeMinor, transfer.fromCurrency), transfer.fromCurrency)}, registrada como gasto.`);
          info.appendChild(fee);
        }
        (transfer.normalizationAllocations || []).forEach(allocation => {
          const lineage = allocation.lineage?.length ? allocation.lineage : [{ originalIncomeId: allocation.originalIncomeId }];
          const sources = lineage.map(part => transactions.find(tx => tx.id === part.originalIncomeId)).filter(Boolean);
          if (!sources.length) return;
          const original = sources.map(source => `${source.titulo} (${source.fecha})`).join(', ');
          const normalization = create('p', { className: 'row-meta sensitive-value' });
          this.setSensitive(normalization, `Normaliza ${original}: ${formatearMoneda(ledgerAmount(allocation.receivedMinor, transfer.toCurrency), transfer.toCurrency)}, ejecutada el ${transfer.postedAt || transfer.fecha}.`);
          info.appendChild(normalization);
        });
        row.appendChild(info);
        const amount = create('span', { className: 'row-amount sensitive-value is-transfer' });
        this.setSensitive(amount, isConversion ? `${sentText} a ${receivedText}` : sentText);
        row.appendChild(amount);
        const actions = create('div', { className: 'row-actions' });
        const run = task => async () => {
          try { await task(); await this.render(); }
          catch (error) { showToast(error.message, 'error'); }
        };
        if (transfer.status === 'scheduled') {
          const post = create('button', { className: 'btn btn-ghost btn-sm', type: 'button', textContent: 'Contabilizar' });
          on(post, 'click', run(() => API.transfers.post(transfer.id)));
          actions.appendChild(post);
        }
        actions.appendChild(Menu.trigger(`Más acciones para la transferencia de ${from} a ${to}`, [
          { label: 'Editar', icon: 'edit', run: () => this.showTransferForm(transfer) },
          { label: 'Eliminar', icon: 'trash', danger: true, run: () => this.confirm('Eliminar transferencia', `Se elimina la transferencia de ${from} a ${to}.`, 'Eliminar', run(() => API.transfers.delete(transfer.id))) }
        ]));
        row.appendChild(actions);
        list.appendChild(row);
      });
    } catch (error) { list.appendChild(create('p', { role: 'alert', className: 'form-error', textContent: error.message })); }
  },

  async renderAlerts(panel) {
    const prefs = create('section', { className: 'panel', 'aria-labelledby': 'alerts-title' });
    prefs.appendChild(create('h2', { id: 'alerts-title', className: 'section-title', textContent: 'Avisos de saldo' }));
    prefs.appendChild(create('p', { className: 'panel-text', textContent: 'Avisos internos únicamente. No se envían correos ni notificaciones y no se ejecutan pagos.' }));
    const form = create('form', { className: 'form-grid' });
    const lead = create('input', { id: 'alert-lead', className: 'form-control', type: 'number', min: '0', max: '30', step: '1', value: this.settings.alertLeadDays ?? 5 });
    form.appendChild(this.field('Avisar con anticipación (días)', lead));
    const horizon = create('input', { id: 'alert-horizon', className: 'form-control', type: 'number', min: '1', max: '365', step: '1', value: this.settings.forecastHorizonDays ?? 30 });
    form.appendChild(this.field('Horizonte de pronóstico (días)', horizon));
    const dailyLabel = create('label', { className: 'switch-label is-wide' });
    const daily = create('input', { type: 'checkbox', className: 'switch' });
    daily.checked = this.settings.dailyReview !== false;
    dailyLabel.appendChild(daily);
    dailyLabel.appendChild(create('span', { textContent: 'Revisar los saldos todos los días en el servidor' }));
    form.appendChild(dailyLabel);
    const save = create('button', { className: 'btn btn-primary', type: 'submit', textContent: 'Guardar avisos' });
    const saveRow = create('div', { className: 'form-actions is-wide' });
    saveRow.appendChild(save);
    form.appendChild(saveRow);
    on(form, 'submit', async event => {
      event.preventDefault();
      try {
        this.settings = await API.accounts.updateSettings({ alertLeadDays: Number(lead.value), forecastHorizonDays: Number(horizon.value), dailyReview: daily.checked });
        await this.render();
        showToast('Avisos guardados');
      } catch (error) { this.showError(form, error.message); }
    });
    prefs.appendChild(form);
    panel.appendChild(prefs);

    const activeSection = create('section', { className: 'panel', 'aria-labelledby': 'active-alerts-title' });
    activeSection.appendChild(create('h2', { id: 'active-alerts-title', className: 'section-title', textContent: 'Avisos activos' }));
    const list = create('div', { className: 'row-list' });
    activeSection.appendChild(list);
    panel.appendChild(activeSection);
    const forecastSection = create('section', { className: 'panel', 'aria-labelledby': 'forecast-title' });
    forecastSection.appendChild(create('h2', { id: 'forecast-title', className: 'section-title', textContent: 'Pronóstico por cuenta' }));
    const forecastList = create('div', { className: 'row-list' });
    forecastSection.appendChild(forecastList);
    panel.appendChild(forecastSection);

    const [forecasts, alerts] = await Promise.all([
      Promise.all(this.accounts.map(async account => ({ account, forecast: await API.accounts.forecast(account.id) }))),
      API.accounts.alerts()
    ]);
    if (!alerts.length) {
      const calm = create('div', { className: 'calm-note' });
      calm.innerHTML = `${icon('checkCircle', 20)}<span>No hay avisos activos. Tus saldos cubren los pagos programados.</span>`;
      list.appendChild(calm);
    }
    alerts.forEach(alert => {
      const account = this.accounts.find(item => item.id === alert.accountId);
      const row = create('article', { className: `row-item alert-row${alert.status === 'covered' ? ' is-covered' : ''}` });
      const badge = create('span', { className: 'tx-icon', 'aria-hidden': 'true', innerHTML: icon(alert.status === 'covered' ? 'checkCircle' : 'alert', 18) });
      badge.style.setProperty('--tone', alert.status === 'covered' ? '#4ECDC4' : '#FFE66D');
      row.appendChild(badge);
      const info = create('div', { className: 'row-text' });
      info.appendChild(create('h3', { className: 'row-title', textContent: account?.nombre || 'Cuenta archivada' }));
      info.appendChild(create('p', { className: 'row-meta', textContent: `${alert.title}, ${formatFechaLarga(alert.date)}` }));
      if (alert.status === 'covered') info.appendChild(create('p', { className: 'row-meta', textContent: 'Cubierto por una transferencia planificada; el saldo actual no cambia.' }));
      if (alert.plannedTransfer) {
        const coverage = create('p', { className: 'row-meta sensitive-value' });
        const planned = alert.coverageTransfers.map(item => `${item.title}, ${item.date}, ${formatearMoneda(ledgerAmount(item.amountMinor, alert.currency), alert.currency)}`).join('; ');
        this.setSensitive(coverage, `${alert.status === 'covered' ? 'Cobertura planificada' : 'Cobertura parcial'}: ${planned}.`);
        info.appendChild(coverage);
      }
      row.appendChild(info);
      const needed = create('span', { className: 'row-amount is-warn sensitive-value' });
      this.setSensitive(needed, `Faltan ${formatearMoneda(ledgerAmount(alert.neededMinor, alert.currency), alert.currency)}`);
      row.appendChild(needed);
      list.appendChild(row);
    });
    forecasts.forEach(({ account, forecast }) => {
      if (!forecast.reconciled) return;
      const row = create('article', { className: 'row-item' });
      const badge = create('span', { className: 'tx-icon', 'aria-hidden': 'true', innerHTML: icon('forecast', 18) });
      badge.style.setProperty('--tone', '#4ECDC4');
      row.appendChild(badge);
      const info = create('div', { className: 'row-text' });
      info.appendChild(create('h3', { className: 'row-title', textContent: account.nombre }));
      const nextPayment = create('p', { className: 'row-meta sensitive-value' });
      this.setSensitive(nextPayment, forecast.nextPayment
        ? `Próximo pago: ${forecast.nextPayment.title}, ${formatFechaLarga(forecast.nextPayment.date)}, ${formatearMoneda(ledgerAmount(forecast.nextPayment.amountMinor, account.currency), account.currency)}`
        : 'No hay pagos programados en el horizonte.');
      info.appendChild(nextPayment);
      row.appendChild(info);
      const min = create('span', { className: 'row-amount sensitive-value' });
      min.title = 'Saldo mínimo proyectado en el horizonte';
      this.setSensitive(min, `Mínimo ${HomePage.money(ledgerAmount(forecast.minimumMinor, account.currency), account.currency)}`);
      row.appendChild(min);
      forecastList.appendChild(row);
    });
    if (!forecastList.childElementCount) forecastList.appendChild(create('p', { className: 'panel-text', textContent: 'Conciliá una cuenta para ver su pronóstico de saldo.' }));
  },

  async showAccountDetails(account) {
    const body = create('div', { className: 'detail' });
    const head = create('div', { className: 'detail-hero' });
    const chip = create('span', { className: 'acct-chip', textContent: account.currency, 'aria-hidden': 'true' });
    const look = HomePage.cardTreatment(account, this.accounts.indexOf(account));
    chip.style.setProperty('--wc-from', look.from);
    chip.style.setProperty('--wc-to', look.to);
    chip.style.setProperty('--wc-ink', look.ink);
    head.appendChild(chip);
    const text = create('div');
    text.appendChild(create('p', { className: 'detail-title', textContent: `${account.nombre}${account.activo ? '' : ' (archivada)'}` }));
    const balance = create('p', { className: 'detail-amount sensitive-value' });
    this.setSensitive(balance, account.balanceStatus === 'verified' ? formatearMoneda(account.balance, account.currency) : 'Saldo por conciliar');
    text.appendChild(balance);
    head.appendChild(text);
    body.appendChild(head);
    const list = create('div', { className: 'mini-ledger' });
    body.appendChild(list);
    try {
      const transactions = await API.transactions.list(null, account.id);
      if (!transactions.length) list.appendChild(create('p', { className: 'panel-text', textContent: 'No hay movimientos registrados.' }));
      [...transactions].sort((a, b) => b.fecha.localeCompare(a.fecha)).forEach(transaction => {
        const row = create('div', { className: 'mini-row' });
        row.appendChild(create('span', { className: 'mini-date', textContent: formatFechaCorta(transaction.fecha) }));
        row.appendChild(create('span', { className: 'mini-title', textContent: transaction.titulo }));
        const amount = create('span', { className: `mini-amount is-${transaction.tipo}` });
        this.setSensitive(amount, transaction.isTransfer
          ? `${formatearMoneda(transaction.monto, transaction.fromCurrency)} a ${formatearMoneda(transaction.receivedAmount, transaction.toCurrency)}`
          : `${transaction.tipo === 'expense' ? '−' : '+'}${formatearMoneda(transaction.monto, transaction.currencyCode || account.currency)}`);
        row.appendChild(amount);
        list.appendChild(row);
      });
      const forecast = await API.accounts.forecast(account.id);
      if (forecast.reconciled) {
        const min = create('p', { className: 'panel-foot sensitive-value' });
        this.setSensitive(min, `Saldo mínimo proyectado en ${forecast.horizonDays} días: ${formatearMoneda(ledgerAmount(forecast.minimumMinor, account.currency), account.currency)}`);
        body.appendChild(min);
      }
    } catch (error) { body.appendChild(create('p', { role: 'alert', className: 'form-error', textContent: error.message })); }
    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { className: 'btn btn-ghost', type: 'button', textContent: 'Cerrar', onClick: () => Modal.hide() }));
    if (account.activo) {
      footer.appendChild(create('button', {
        className: 'btn btn-primary', type: 'button', innerHTML: `${icon('plus', 18)}<span>Nuevo movimiento</span>`,
        onClick: () => {
          Modal.hide();
          TransactionForm.show(() => this.render({ section: 'accounts' }), null, { accountId: account.id });
        }
      }));
    }
    Modal.show('Detalle de cuenta', body, { footer });
  },

  showAccountForm(account = null) {
    const form = create('form');
    const name = create('input', { id: 'account-name', className: 'form-control', type: 'text', maxlength: '80', required: 'required', value: account?.nombre || '' });
    form.appendChild(this.field('Nombre de cuenta', name));
    let currencyValue = account?.currency || this.settings.appCurrency || 'EUR';
    const currencySelect = create('div', { className: 'currency-select' });
    const currencyTrigger = create('button', {
      id: 'account-currency', className: 'form-control', type: 'button',
      textContent: currencyValue, 'aria-haspopup': 'listbox', 'aria-expanded': 'false'
    });
    const currencyDropdown = create('div', { className: 'currency-dropdown', role: 'listbox', 'aria-label': 'Moneda' });
    currencyDropdown.hidden = true;
    const setDropdownOpen = open => {
      currencyDropdown.hidden = !open;
      currencyTrigger.setAttribute('aria-expanded', String(open));
    };
    this.currencies.forEach(code => {
      const option = create('button', {
        className: `currency-option${code === currencyValue ? ' is-selected' : ''}`,
        role: 'option', type: 'button', textContent: code,
        'aria-selected': String(code === currencyValue)
      });
      option.dataset.currency = code;
      on(option, 'click', () => {
        currencyValue = code;
        currencyTrigger.textContent = code;
        $$('button', currencyDropdown).forEach(button => {
          const selected = button.dataset.currency === code;
          button.classList.toggle('is-selected', selected);
          button.setAttribute('aria-selected', String(selected));
        });
        setDropdownOpen(false);
        currencyTrigger.focus();
      });
      currencyDropdown.appendChild(option);
    });
    currencyTrigger.disabled = Boolean(account && (account.hasMovement || account.reconciled || account.openingBalanceMinor !== null));
    on(currencyTrigger, 'click', () => {
      if (currencyTrigger.disabled) return;
      setDropdownOpen(currencyDropdown.hidden);
    });
    on(currencySelect, 'keydown', event => {
      if (event.key === 'Escape' && !currencyDropdown.hidden) {
        event.preventDefault();
        event.stopPropagation();
        setDropdownOpen(false);
        currencyTrigger.focus();
      }
    });
    const closeOnOutsideClick = event => {
      if (!currencySelect.isConnected) {
        document.removeEventListener('click', closeOnOutsideClick);
        return;
      }
      if (!currencySelect.contains(event.target)) setDropdownOpen(false);
    };
    document.addEventListener('click', closeOnOutsideClick);
    currencySelect.appendChild(currencyTrigger);
    currencySelect.appendChild(currencyDropdown);
    const currencyGroup = this.field('Moneda', currencySelect);
    currencyGroup.querySelector('label').setAttribute('for', 'account-currency');
    form.appendChild(currencyGroup);
    const primaryLabel = create('label', { className: 'checkbox-label' });
    const primary = create('input', { type: 'checkbox', className: 'form-checkbox' });
    primary.checked = account?.primary || false;
    primary.disabled = Boolean(account?.primary);
    if (!account && this.accounts.some(item => item.primary && item.activo)) primary.disabled = true;
    primaryLabel.appendChild(primary);
    primaryLabel.appendChild(document.createTextNode(' Cuenta principal'));
    form.appendChild(primaryLabel);
    const save = create('button', { className: 'btn btn-primary form-submit', type: 'submit', textContent: account ? 'Guardar cuenta' : 'Crear cuenta' });
    form.appendChild(save);
    on(form, 'submit', async event => {
      event.preventDefault();
      try {
        if (account) await API.accounts.update(account.id, { name: name.value.trim(), currency: currencyValue, primary: primary.checked });
        else await API.accounts.create({ name: name.value.trim(), currency: currencyValue, primary: primary.checked });
        Modal.hide();
        await this.render();
      } catch (error) { this.showError(form, error.message); }
    });
    Modal.show(account ? 'Editar cuenta' : 'Nueva cuenta', form);
    name.focus();
  },

  async showReconcileForm(account) {
    const form = create('form');
    const setup = await API.accounts.reconciliation(account.id);
    const amount = create('input', { id: 'opening-balance', className: 'form-control', type: 'number', step: account.currency === 'JPY' ? '1' : '0.01', required: 'required', value: account.openingBalanceMinor === null ? '' : ledgerAmount(account.openingBalanceMinor, account.currency) });
    form.appendChild(this.field(`Saldo al inicio de la fecha (${account.currency})`, amount));
    const date = create('input', { id: 'opening-date', className: 'form-control', type: 'date', required: 'required', value: account.openingDate || getToday() });
    form.appendChild(this.field('Fecha de referencia', date));
    form.appendChild(create('p', { className: 'account-status-note', textContent: 'El saldo indicado corresponde al inicio de esta fecha. Los movimientos de la fecha se aplican después.' }));
    const selected = new Set(account.includedMovementIds || []);
    const movementGroup = create('fieldset', { className: 'form-group' });
    movementGroup.appendChild(create('legend', { textContent: 'Movimientos históricos ya incluidos en el saldo' }));
    const toolbar = create('div', { className: 'reconcile-toolbar' });
    const toggleAll = create('button', { className: 'btn btn-sm btn-ghost', type: 'button', textContent: 'Seleccionar todos', 'aria-pressed': 'false' });
    toolbar.appendChild(toggleAll);
    movementGroup.appendChild(toolbar);
    const movementList = create('div', { className: 'reconcile-movement-list' });
    movementGroup.appendChild(movementList);
    const updateToggleState = () => {
      const checkboxes = $$('input[type="checkbox"]', movementList);
      const allSelected = checkboxes.length > 0 && checkboxes.every(input => input.checked);
      toggleAll.textContent = allSelected ? 'Quitar selección' : 'Seleccionar todos';
      toggleAll.setAttribute('aria-pressed', String(allSelected));
    };
    const renderMovements = (referenceDate, checkedIds = new Set()) => {
      movementList.replaceChildren();
      setup.movements.filter(item => item.date < referenceDate).forEach(item => {
        const label = create('label', { className: 'checkbox-label', style: { display: 'flex', gap: '8px', marginBottom: '8px' } });
        const checkbox = create('input', { type: 'checkbox', className: 'form-checkbox', value: item.id });
        checkbox.checked = checkedIds.has(item.id) || selected.has(item.id);
        checkbox.dataset.movementId = item.id;
        label.appendChild(checkbox);
        label.appendChild(document.createTextNode(`${item.date} · ${item.title} · `));
        const movementAmount = create('span');
        this.setSensitive(movementAmount, formatearMoneda(item.amount, item.currency));
        label.appendChild(movementAmount);
        movementList.appendChild(label);
      });
      if (!movementList.querySelector('input')) movementList.appendChild(create('p', { className: 'account-status-note', textContent: 'No hay movimientos anteriores a la fecha elegida.' }));
      updateToggleState();
    };
    on(toggleAll, 'click', () => {
      const checkboxes = $$('input[type="checkbox"]', movementList);
      if (!checkboxes.length) return;
      const allSelected = checkboxes.every(input => input.checked);
      checkboxes.forEach(input => { input.checked = !allSelected; });
      updateToggleState();
    });
    on(movementList, 'change', updateToggleState);
    on(date, 'change', () => {
      const checked = new Set($$('input[type="checkbox"]', movementList).filter(input => input.checked).map(input => input.value));
      renderMovements(date.value, checked);
    });
    renderMovements(account.openingDate || getToday());
    form.appendChild(movementGroup);
    const save = create('button', { className: 'btn btn-primary form-submit', type: 'submit', textContent: 'Guardar conciliación' });
    form.appendChild(save);
    on(form, 'submit', async event => {
      event.preventDefault();
      try {
        const includedMovementIds = $$('input[type="checkbox"]', movementList).filter(input => input.checked).map(input => input.value);
        await API.accounts.reconcile(account.id, { openingBalance: Number(amount.value), openingDate: date.value, includedMovementIds });
        Modal.hide();
        await this.render();
      } catch (error) { this.showError(form, error.message); }
    });
    Modal.show('Conciliar saldo', form);
    amount.focus();
  },

  async showTransferForm(existingTransfer = null, onSave = null) {
    const activeAccounts = this.accounts.filter(account => account.activo);
    if (activeAccounts.length < 2) return showToast('Agregá dos cuentas activas para registrar una transferencia', 'error');
    const [transactions, categories, transfers] = await Promise.all([API.transactions.list(), API.categories.list(), API.transfers.list()]);
    const form = create('form');
    const from = create('select', { id: 'transfer-from', className: 'form-control' });
    const to = create('select', { id: 'transfer-to', className: 'form-control' });
    activeAccounts.forEach(account => {
      from.appendChild(create('option', { value: account.id, textContent: `${account.nombre} (${account.currency})` }));
      to.appendChild(create('option', { value: account.id, textContent: `${account.nombre} (${account.currency})` }));
    });
    if (existingTransfer) {
      from.value = existingTransfer.fromAccountId;
      to.value = existingTransfer.toAccountId;
    } else if (activeAccounts[1]) to.value = activeAccounts[1].id;
    form.appendChild(this.field('Cuenta de origen', from));
    form.appendChild(this.field('Cuenta de destino', to));
    const sent = create('input', { id: 'transfer-sent', className: 'form-control', type: 'number', step: '0.01', min: '0.01', required: 'required' });
    const received = create('input', { id: 'transfer-received', className: 'form-control', type: 'number', step: '0.01', min: '0.01' });
    if (existingTransfer) {
      sent.value = ledgerAmount(existingTransfer.sentMinor, existingTransfer.fromCurrency);
      received.value = ledgerAmount(existingTransfer.receivedMinor, existingTransfer.toCurrency);
    }
    form.appendChild(this.field('Importe enviado', sent));
    form.appendChild(this.field('Importe realmente recibido (obligatorio si cambia la moneda)', received));
    const date = create('input', { id: 'transfer-date', className: 'form-control', type: 'date', value: getToday(), required: 'required' });
    if (existingTransfer) date.value = existingTransfer.fecha;
    form.appendChild(this.field('Fecha', date));
    const status = create('select', { id: 'transfer-status', className: 'form-control' });
    status.appendChild(create('option', { value: 'posted', textContent: 'Contabilizada ahora' }));
    status.appendChild(create('option', { value: 'scheduled', textContent: 'Programada (solo pronóstico)' }));
    status.value = existingTransfer?.status || 'posted';
    form.appendChild(this.field('Estado', status));
    const title = create('input', { id: 'transfer-reference', className: 'form-control', type: 'text', maxlength: '100' });
    title.value = existingTransfer?.reference || '';
    form.appendChild(this.field('Descripción', title));
    const fee = create('input', { id: 'transfer-fee', className: 'form-control', type: 'number', step: '0.01', min: '0' });
    fee.value = existingTransfer?.feeMinor ? ledgerAmount(existingTransfer.feeMinor, existingTransfer.fromCurrency) : '';
    form.appendChild(this.field('Comisión explícita (opcional)', fee));
    const feeCategory = create('select', { id: 'transfer-fee-category', className: 'form-control' });
    feeCategory.appendChild(create('option', { value: '', textContent: 'Seleccionar categoría para la comisión' }));
    categories.forEach(category => feeCategory.appendChild(create('option', { value: category.id, textContent: category.nombre })));
    form.appendChild(this.field('Categoría de comisión', feeCategory));
    const allocationGroup = create('fieldset', { className: 'form-group' });
    allocationGroup.appendChild(create('legend', { textContent: 'Ingresos a normalizar (opcional)' }));
    const allocationRows = create('div', { className: 'settings-card-actions' });
    const incomeSources = transactions.filter(tx => tx.tipo === 'income').map(tx => ({
      id: tx.id, sourceType: 'income', accountId: tx.accountId, currency: tx.currencyCode || 'EUR',
      label: `${tx.titulo} · ${tx.fecha} · ${formatearMoneda(tx.monto, tx.currencyCode || 'EUR')}`
    }));
    const transferSources = transfers.filter(item => item.status === 'posted' && item.normalizationAllocations?.length).map(item => ({
      id: item.id, sourceType: 'transfer', accountId: item.toAccountId, currency: item.toCurrency,
      label: `Conversión · ${item.fecha} · ${formatearMoneda(ledgerAmount(item.receivedMinor, item.toCurrency), item.toCurrency)}`
    }));
    const allSources = [...incomeSources, ...transferSources];
    const addAllocationRow = allocation => {
      const row = create('div', { className: 'settings-allocation-row' });
      const source = create('select', { className: 'form-control', 'aria-label': 'Ingreso o conversión de origen' });
      source.appendChild(create('option', { value: '', textContent: 'Sin vincular' }));
      allSources.forEach(item => {
        const option = create('option', { value: `${item.sourceType}:${item.id}` });
        option.dataset.publicValue = item.label;
        option.textContent = localStorage.getItem('pate_hide_income') === 'true' ? item.label.replace(/ · [^·]*$/, ' · ••••••') : item.label;
        option.dataset.accountId = item.accountId || '';
        option.dataset.currency = item.currency;
        option.dataset.sourceType = item.sourceType;
        source.appendChild(option);
      });
      const amount = create('input', { className: 'form-control', type: 'number', min: '0.01', step: '0.01', 'aria-label': 'Importe del ingreso asignado' });
      if (allocation) {
        source.value = `${allocation.sourceType}:${allocation.sourceId}`;
        amount.value = Number.isSafeInteger(allocation.sourceMinor)
          ? ledgerAmount(allocation.sourceMinor, existingTransfer.fromCurrency)
          : allocation.amount ?? '';
      }
      const remove = create('button', { className: 'btn btn-sm btn-ghost', type: 'button', textContent: 'Quitar asignación', 'aria-label': 'Quitar asignación de ingreso' });
      on(remove, 'click', () => { if (allocationRows.children.length > 1) row.remove(); else { source.value = ''; amount.value = ''; } });
      row.appendChild(source);
      row.appendChild(amount);
      row.appendChild(remove);
      allocationRows.appendChild(row);
      return { source, amount };
    };
    const initialAllocations = existingTransfer?.normalizationAllocations?.length
      ? existingTransfer.normalizationAllocations
      : existingTransfer?.pendingAllocations || [];
    const allocationControls = (initialAllocations.length ? initialAllocations : [null]).map(addAllocationRow);
    const addAllocation = create('button', { className: 'btn btn-sm btn-ghost', type: 'button', textContent: 'Agregar otro ingreso' });
    on(addAllocation, 'click', () => allocationControls.push(addAllocationRow(null)));
    allocationGroup.appendChild(allocationRows);
    allocationGroup.appendChild(addAllocation);
    form.appendChild(allocationGroup);
    const note = create('p', { className: 'account-status-note', textContent: 'No se consulta una cotización. La tasa se obtiene de los importes reales enviados y recibidos.' });
    form.appendChild(note);
    const save = create('button', { className: 'btn btn-primary form-submit', type: 'submit', textContent: 'Guardar movimiento' });
    form.appendChild(save);
    const updateAllocationOptions = () => allocationRows.querySelectorAll('select').forEach(select => {
      const account = activeAccounts.find(item => item.id === from.value);
      Array.from(select.options).forEach(option => {
        if (option.value && (option.dataset.currency !== account?.currency || (option.dataset.sourceType === 'transfer' && option.dataset.accountId !== account?.id))) option.hidden = true;
        else option.hidden = false;
      });
      if (select.selectedOptions[0]?.hidden) select.value = '';
    });
    on(from, 'change', () => { this.updateTransferCurrencyLabels(from, to, sent, received); updateAllocationOptions(); });
    on(to, 'change', () => this.updateTransferCurrencyLabels(from, to, sent, received));
    this.updateTransferCurrencyLabels(from, to, sent, received);
    updateAllocationOptions();
    on(form, 'submit', async event => {
      event.preventDefault();
      const source = activeAccounts.find(account => account.id === from.value);
      const destination = activeAccounts.find(account => account.id === to.value);
      const allocationEntries = Array.from(allocationRows.children).map(row => {
        const selected = row.querySelector('select').value;
        const amount = row.querySelector('input').value;
        if (selected && !amount) return { error: 'Indicá el importe para cada ingreso seleccionado' };
        if (!selected && amount) return { error: 'Seleccioná el ingreso o conversión que corresponde al importe' };
        if (!selected) return null;
        const [sourceType, sourceId] = selected.split(':');
        return { sourceType, sourceId, amount: Number(amount) };
      });
      const allocationError = allocationEntries.find(item => item?.error);
      if (allocationError) return this.showError(form, allocationError.error);
      const allocations = allocationEntries.filter(Boolean);
      const payload = {
        fromAccountId: source.id, toAccountId: destination.id,
        sentAmount: Number(sent.value), receivedAmount: received.value ? Number(received.value) : undefined,
        fecha: date.value, status: status.value, reference: title.value.trim(),
        feeAmount: fee.value ? Number(fee.value) : undefined,
        feeCategoryId: feeCategory.value || undefined, allocations
      };
      try {
        if (existingTransfer) await API.transfers.update(existingTransfer.id, payload);
        else await API.transfers.create(payload);
        Modal.hide();
        showToast(existingTransfer ? 'Transferencia actualizada' : 'Transferencia guardada');
        if (onSave) await onSave();
        else await this.render();
      } catch (error) { this.showError(form, error.message); }
    });
    Modal.show('Transferencia o conversión', form);
    sent.focus();
  },

  updateTransferCurrencyLabels(from, to, sent, received) {
    const source = this.accounts.find(account => account.id === from.value);
    const destination = this.accounts.find(account => account.id === to.value);
    sent.setAttribute('aria-label', `Importe enviado en ${source?.currency || ''}`);
    received.setAttribute('aria-label', `Importe realmente recibido en ${destination?.currency || ''}`);
    if (source?.currency === destination?.currency && !received.value) received.value = sent.value;
  },

  field(label, input) {
    const group = create('div', { className: 'form-group' });
    const labelNode = create('label', { textContent: label });
    labelNode.setAttribute('for', input.id);
    group.appendChild(labelNode);
    group.appendChild(input);
    return group;
  },

  setSensitive(element, value) {
    element.dataset.publicValue = value;
    element.textContent = localStorage.getItem('pate_hide_income') === 'true' ? '••••••' : value;
  },

  showError(form, message) {
    let error = form.querySelector('[role="alert"]');
    if (!error) {
      error = create('p', { role: 'alert', className: 'settings-error' });
      form.prepend(error);
    }
    error.textContent = message;
  }
};

function ledgerAmount(minor, currency) {
  const precision = ['JPY', 'KRW', 'CLP', 'PYG', 'BIF', 'DJF', 'GNF', 'KMF', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].includes(currency) ? 0 : 2;
  return minor / (10 ** precision);
}
