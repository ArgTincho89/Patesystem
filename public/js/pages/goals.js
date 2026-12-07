const GoalsPage = {
  currencyCode: 'EUR',

  async render() {
    const content = $('#page-content');
    if (!content.querySelector('.page-goals')) {
      content.innerHTML = '<div class="page page-goals is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton-row"><div class="skeleton skeleton-tank"></div><div class="skeleton skeleton-tank"></div></div></div>';
    }

    try {
      const month = getCurrentMonth();
      const [goals, settings, summary] = await Promise.all([
        API.goals.list(),
        API.accounts.settings(),
        API.summary.get(month).catch(() => null)
      ]);
      this.currencyCode = settings.appCurrency || 'EUR';
      this.renderContent(content, goals, summary, month);
    } catch (err) {
      content.replaceChildren(HomePage.errorState(err.message));
    }
  },

  renderContent(content, goals, summary, month) {
    const page = create('div', { className: 'page page-goals' });
    const head = create('header', { className: 'page-head' });
    const titleBlock = create('div');
    titleBlock.appendChild(create('h1', { className: 'page-title', textContent: 'Metas' }));
    const [year, m] = month.split('-').map(Number);
    const daysLeft = new Date(year, m, 0).getDate() - Number(getToday().slice(8, 10));
    titleBlock.appendChild(create('p', {
      className: 'page-sub',
      textContent: `${formatMonth(month)}. ${daysLeft > 0 ? `Quedan ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'} para cerrar el mes.` : 'Hoy cierra el mes.'}`
    }));
    head.appendChild(titleBlock);
    const createBtn = create('button', { type: 'button', className: 'btn btn-primary', innerHTML: `${icon('plus', 18)}<span>Crear nueva meta</span>` });
    on(createBtn, 'click', () => this.openCreateModal());
    head.appendChild(createBtn);
    page.appendChild(head);

    if (!goals.length) {
      const empty = create('div', { className: 'empty-state empty-goals' });
      empty.innerHTML = `<div class="tank tank-empty" aria-hidden="true"><div class="tank-glass"><span class="tank-target"><span>Meta</span></span></div></div>
        <p class="empty-state-title">Todavía no tenés metas</p>
        <p class="empty-state-text">Definí cuánto querés ahorrar o hasta cuánto gastar, y seguí el nivel durante el mes.</p>`;
      const cta = create('button', { type: 'button', className: 'btn btn-primary', innerHTML: `${icon('plus', 18)}<span>Crear nueva meta</span>` });
      on(cta, 'click', () => this.openCreateModal());
      empty.appendChild(cta);
      page.appendChild(empty);
      Motion.swap(content, page);
      return;
    }

    const progress = Object.fromEntries((summary?.metas || []).map(item => [item.id, item]));
    const order = { ahorro_mensual: 0, gasto_general: 1, gasto_categoria: 2 };
    const grid = create('div', { className: 'tank-grid' });
    [...goals].sort((a, b) => order[a.tipo] - order[b.tipo]).forEach(goal => grid.appendChild(this.renderGoalCard(goal, progress[goal.id], month)));
    page.appendChild(grid);
    Motion.swap(content, page);

    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('.tank', grid).forEach(tank => tank.classList.add('is-filled'));
    }));
  },

  liquidColor(ratio, isSaving) {
    if (isSaving) return '#4ECDC4';
    const t = Math.max(0, Math.min(1, (ratio - 0.6) / 0.4));
    const a = [78, 205, 196];
    const mid = [255, 214, 120];
    const b = [255, 107, 107];
    const mix = t < 0.5
      ? a.map((c, i) => Math.round(c + (mid[i] - c) * (t / 0.5)))
      : mid.map((c, i) => Math.round(c + (b[i] - c) * ((t - 0.5) / 0.5)));
    return `rgb(${mix.join(', ')})`;
  },

  renderGoalCard(goal, progress, month) {
    const isSaving = goal.tipo === 'ahorro_mensual';
    const currency = goal.currencyCode || this.currencyCode;
    const money = value => HomePage.money(value, currency);
    const active = Boolean(progress) && (goal.meses || []).includes(month);
    const target = progress?.meta || 0;
    const current = progress?.progresoActual || 0;
    const ratio = target > 0 ? Math.max(0, current / target) : 0;
    const catName = (goal.categoryName || 'Categoría').replace(/^\s*[└─]\s*/, '');

    let state = '';
    if (active) {
      if (isSaving) state = ratio >= 1 ? 'is-done' : '';
      else state = ratio > 1 ? 'is-over' : ratio >= 0.85 ? 'is-near' : '';
    }
    const card = create('article', { className: `tank-card ${isSaving ? 'is-saving' : 'is-limit'} ${state}${active ? '' : ' is-idle'}` });

    const level = Math.min(ratio, 1.18) * 0.8;
    const overflow = active && ratio > 1;
    const tank = create('div', { className: `tank${overflow ? ' is-overflow' : ''}`, 'aria-hidden': 'true' });
    tank.style.setProperty('--level', active ? level.toFixed(3) : '0');
    tank.style.setProperty('--liquid', this.liquidColor(ratio, isSaving));
    tank.innerHTML = `
      <div class="tank-glass">
        <div class="tank-liquid">
          <svg class="tank-wave tank-wave-back" viewBox="0 0 240 20" preserveAspectRatio="none"><path d="M0 10 Q 30 2 60 10 T 120 10 T 180 10 T 240 10 V20 H0 Z"/></svg>
          <svg class="tank-wave" viewBox="0 0 240 20" preserveAspectRatio="none"><path d="M0 10 Q 30 18 60 10 T 120 10 T 180 10 T 240 10 V20 H0 Z"/></svg>
        </div>
        <span class="tank-surplus"></span>
        <span class="tank-target"><span>${isSaving ? 'Meta' : 'Límite'}</span></span>
        <span class="tank-ticks"></span>
      </div>`;
    if (overflow) {
      tank.appendChild(create('span', { className: 'tank-overflow', textContent: `+${Math.round((ratio - 1) * 100)} %`, title: isSaving ? 'Por encima de la meta' : 'Por encima del límite' }));
    }
    card.appendChild(tank);

    const info = create('div', { className: 'tank-info' });
    const kind = isSaving ? 'Meta de ahorro' : goal.tipo === 'gasto_general' ? 'Límite de gasto general' : `Límite en ${catName}`;
    info.appendChild(create('p', { className: 'tank-kind', textContent: kind }));
    const pct = create('p', { className: 'tank-pct' });
    pct.appendChild(create('span', { textContent: active ? String(Math.round(ratio * 100)) : '—' }));
    if (active) pct.appendChild(create('small', { textContent: '%' }));
    info.appendChild(pct);

    const title = isSaving
      ? `Ahorrar ${active ? money(target) : this.targetText(goal)}`
      : `Gastar hasta ${active ? money(target) : this.targetText(goal)}${goal.tipo === 'gasto_general' ? ' en total' : ''}`;
    info.appendChild(create('h2', { className: 'tank-title', textContent: title }));

    let message;
    if (!active) message = 'No aplica a este mes.';
    else if (isSaving) {
      if (current >= target) message = `Meta cumplida. Ahorraste ${money(current - target)} de más.`;
      else if (current < 0) message = `Vas ${money(-current)} abajo. Te faltan ${money(target - current)}.`;
      else message = `Te faltan ${money(target - current)}.`;
    } else {
      message = current <= target
        ? `Te quedan ${money(target - current)} para gastar.`
        : `Te pasaste por ${money(current - target)}.`;
    }
    info.appendChild(create('p', { className: 'tank-remaining', textContent: message }));
    if (active) {
      info.appendChild(create('p', { className: 'tank-progress', textContent: `${isSaving ? 'Ahorrado' : 'Gastado'} hasta hoy: ${money(current)}` }));
    }

    const modeLabels = {
      monto_fijo: 'Monto fijo por mes',
      porcentaje_salario: `${goal.porcentaje} % del salario estimado`,
      porcentaje_ingresos_dinamico: `${goal.porcentaje} % de los ingresos del mes`
    };
    const meta = create('p', { className: 'tank-meta' });
    meta.appendChild(create('span', { textContent: modeLabels[goal.modo] || goal.modo }));
    if (goal.meses?.length) {
      const sorted = [...goal.meses].sort();
      const range = sorted.length === 1 ? formatMonth(sorted[0]) : `${formatMonth(sorted[0])} a ${formatMonth(sorted[sorted.length - 1]).toLowerCase()}`;
      meta.appendChild(create('span', { textContent: range }));
    }
    info.appendChild(meta);

    const actions = create('div', { className: 'tank-actions' });
    const editBtn = create('button', { type: 'button', className: 'btn btn-ghost btn-sm', innerHTML: `${icon('edit', 16)}<span>Editar</span>` });
    on(editBtn, 'click', () => this.openEditModal(goal));
    const deleteBtn = create('button', { type: 'button', className: 'icon-btn is-danger', innerHTML: icon('trash', 18), title: 'Eliminar meta', 'aria-label': `Eliminar ${kind}` });
    on(deleteBtn, 'click', () => this.confirmDelete(goal, kind));
    actions.append(editBtn, deleteBtn);
    info.appendChild(actions);
    card.appendChild(info);
    return card;
  },

  targetText(goal) {
    if (goal.modo === 'monto_fijo') return HomePage.money(goal.montoFijo, goal.currencyCode || this.currencyCode);
    if (goal.modo === 'porcentaje_salario') return `el ${goal.porcentaje} % del salario`;
    return `el ${goal.porcentaje} % de los ingresos`;
  },

  confirmDelete(goal, kind) {
    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Cancelar', onClick: () => Modal.hide() }));
    footer.appendChild(create('button', {
      type: 'button', className: 'btn btn-danger', textContent: 'Eliminar meta',
      onClick: async () => {
        try {
          await API.goals.delete(goal.id);
          Modal.hide();
          showToast('Meta eliminada');
          this.render();
        } catch (error) { showToast(error.message, 'error'); }
      }
    }));
    Modal.show('Eliminar meta', create('p', { className: 'modal-text', textContent: `Se va a eliminar "${kind}" de todos sus meses. Esta acción no se puede deshacer.` }), { footer });
  },

  async openCreateModal() {
    const body = create('div', { className: 'goal-modal-body' });

    const tipoGroup = this.renderTipoSelector();
    const catGroup = await this.renderCategoriaSelector();
    catGroup.style.display = 'none';
    const metodoGroup = this.renderMetodoSelector();
    const camposGroup = this.renderCamposDinamicos();
    const periodoGroup = this.renderPeriodoSelector();

    body.appendChild(tipoGroup);
    body.appendChild(catGroup);
    body.appendChild(metodoGroup);
    body.appendChild(camposGroup);
    body.appendChild(periodoGroup);

    const tipoSelect = $('#goal-tipo', body);
    const metodoSelect = $('#goal-modo', body);
    this.updateCamposDinamicos(metodoSelect.value, camposGroup);

    on(tipoSelect, 'change', () => {
      catGroup.style.display = tipoSelect.value === 'gasto_categoria' ? '' : 'none';
    });
    on(metodoSelect, 'change', () => this.updateCamposDinamicos(metodoSelect.value, camposGroup));

    const errorDiv = create('div', { className: 'goal-modal-error', style: { display: 'none' } });
    body.appendChild(errorDiv);

    const saveBtn = create('button', { className: 'btn btn-primary', type: 'button', textContent: 'Guardar meta' });

    const showError = (msg) => {
      errorDiv.textContent = msg;
      errorDiv.style.display = '';
    };
    const hideError = () => { errorDiv.style.display = 'none'; };

    on(saveBtn, 'click', async () => {
      hideError();
      const data = this.gatherFormData(body);
      if (!data) return;

      try {
        const existingGoals = await API.goals.list();
        const conflict = this.findConflict(existingGoals, data);
        if (conflict) {
          const replace = confirm(conflict.msg);
          if (!replace) return;
          await API.goals.delete(conflict.goal.id);
        }

        await API.goals.create(data);
        Modal.hide();
        showToast('Meta guardada');
        this.render();
      } catch (err) {
        showError(err.message);
      }
    });

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(saveBtn);

    Modal.show('Crear nueva meta', body, { footer });
  },

  async openEditModal(goal) {
    this.currencyCode = goal.currencyCode || 'EUR';
    const body = create('div', { className: 'goal-modal-body' });

    const tipoGroup = this.renderTipoSelector();
    const catGroup = await this.renderCategoriaSelector();
    const metodoGroup = this.renderMetodoSelector();
    const camposGroup = this.renderCamposDinamicos();
    const periodoGroup = this.renderPeriodoSelector();

    body.appendChild(tipoGroup);
    body.appendChild(catGroup);
    body.appendChild(metodoGroup);
    body.appendChild(camposGroup);
    body.appendChild(periodoGroup);

    const tipoSelect = $('#goal-tipo', body);
    const metodoSelect = $('#goal-modo', body);
    tipoSelect.value = goal.tipo;
    catGroup.style.display = goal.tipo === 'gasto_categoria' ? '' : 'none';
    metodoSelect.value = goal.modo;
    this.updateCamposDinamicos(goal.modo, camposGroup);

    if (goal.tipo === 'gasto_categoria' && goal.categoryId) {
      const catSelect = $('#goal-category', body);
      if (catSelect) catSelect.value = goal.categoryId;
    }

    if (goal.modo === 'monto_fijo') {
      $('#goal-monto', body).value = goal.montoFijo || '';
    } else {
      $('#goal-porcentaje', body).value = goal.porcentaje || '';
      if (goal.modo === 'porcentaje_salario') {
        $('#goal-salario', body).value = goal.salarioEstimado || '';
      }
    }

    if (goal.meses && goal.meses.length === 1) {
      $('#goal-month-single', body).value = goal.meses[0];
    } else if (goal.meses && goal.meses.length > 1) {
      const sorted = [...goal.meses].sort();
      $('#goal-month-from', body).value = sorted[0];
      $('#goal-month-to', body).value = sorted[sorted.length - 1];
      const tabMultiple = $('.goal-duration-tab:nth-child(2)', body);
      if (tabMultiple) tabMultiple.click();
    }

    on(tipoSelect, 'change', () => {
      catGroup.style.display = tipoSelect.value === 'gasto_categoria' ? '' : 'none';
    });
    on(metodoSelect, 'change', () => this.updateCamposDinamicos(metodoSelect.value, camposGroup));

    const errorDiv = create('div', { className: 'goal-modal-error', style: { display: 'none' } });
    body.appendChild(errorDiv);

    const saveBtn = create('button', { className: 'btn btn-primary', type: 'button', textContent: 'Guardar cambios' });

    const showError = (msg) => {
      errorDiv.textContent = msg;
      errorDiv.style.display = '';
    };
    const hideError = () => { errorDiv.style.display = 'none'; };

    on(saveBtn, 'click', async () => {
      hideError();
      const data = this.gatherFormData(body);
      if (!data) return;

      try {
        await API.goals.delete(goal.id);
        await API.goals.create(data);
        Modal.hide();
        showToast('Meta actualizada');
        this.render();
      } catch (err) {
        showError(err.message);
      }
    });

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(saveBtn);

    Modal.show('Editar meta', body, { footer });
  },

  renderTipoSelector() {
    const group = create('div', { className: 'form-group' });
    group.appendChild(create('label', { textContent: 'Tipo de meta' }));

    const select = create('select', { className: 'form-control', id: 'goal-tipo' });
    select.appendChild(create('option', { value: 'ahorro_mensual', textContent: 'Meta de ahorro mensual' }));
    select.appendChild(create('option', { value: 'gasto_categoria', textContent: 'Límite de gasto por categoría' }));
    select.appendChild(create('option', { value: 'gasto_general', textContent: 'Límite de gasto general' }));
    group.appendChild(select);

    return group;
  },

  async renderCategoriaSelector() {
    const group = create('div', { className: 'form-group', id: 'goal-categoria-group' });
    group.appendChild(create('label', { textContent: 'Categoría / Subcategoría' }));

    const select = create('select', { className: 'form-control', id: 'goal-category' });
    select.appendChild(create('option', { value: '', textContent: 'Seleccionar categoría...' }));

    try {
      const categories = await API.categories.list();
      const catMap = {};
      categories.forEach(c => catMap[c.id] = c);

      const parents = categories.filter(c => !c.parentId);
      const childrenMap = {};
      categories.forEach(c => {
        if (c.parentId) {
          if (!childrenMap[c.parentId]) childrenMap[c.parentId] = [];
          childrenMap[c.parentId].push(c);
        }
      });

      parents.forEach(cat => {
        select.appendChild(create('option', { value: cat.id, textContent: cat.nombre }));
        (childrenMap[cat.id] || []).forEach(child => {
          select.appendChild(create('option', { value: child.id, textContent: `  └ ${child.nombre}` }));
        });
      });
    } catch {
      select.appendChild(create('option', { value: '', textContent: 'Error al cargar categorías', disabled: true }));
    }

    group.appendChild(select);
    return group;
  },

  renderMetodoSelector() {
    const group = create('div', { className: 'form-group', id: 'goal-metodo-group' });
    group.appendChild(create('label', { textContent: 'Método de cálculo' }));

    const select = create('select', { className: 'form-control', id: 'goal-modo' });
    select.appendChild(create('option', { value: 'monto_fijo', textContent: 'Monto fijo por mes' }));
    select.appendChild(create('option', { value: 'porcentaje_salario', textContent: 'Porcentaje del salario' }));
    select.appendChild(create('option', { value: 'porcentaje_ingresos_dinamico', textContent: 'Porcentaje de ingresos (dinámico)' }));
    group.appendChild(select);

    return group;
  },

  renderCamposDinamicos() {
    const container = create('div', { id: 'goal-campos-container' });

    const montoGroup = create('div', { className: 'form-group', id: 'goal-campo-monto' });
    montoGroup.appendChild(create('label', { textContent: `Monto mensual (${this.currencyCode})` }));
    montoGroup.appendChild(create('input', {
      className: 'form-control', type: 'number', id: 'goal-monto',
      placeholder: '0', min: '0', step: '0.01'
    }));
    container.appendChild(montoGroup);

    const salarioGroup = create('div', { className: 'form-group', id: 'goal-campo-salario', style: { display: 'none' } });
    salarioGroup.appendChild(create('label', { textContent: `Salario estimado (${this.currencyCode})` }));
    salarioGroup.appendChild(create('input', {
      className: 'form-control', type: 'number', id: 'goal-salario',
      placeholder: '0', min: '0', step: '0.01'
    }));
    container.appendChild(salarioGroup);

    const porcentajeGroup = create('div', { className: 'form-group', id: 'goal-campo-porcentaje', style: { display: 'none' } });
    porcentajeGroup.appendChild(create('label', { textContent: 'Porcentaje (%)' }));
    porcentajeGroup.appendChild(create('input', {
      className: 'form-control', type: 'number', id: 'goal-porcentaje',
      placeholder: '0', min: '1', max: '100'
    }));
    container.appendChild(porcentajeGroup);

    return container;
  },

  updateCamposDinamicos(valor, container) {
    const montoGroup = $('#goal-campo-monto', container);
    const salarioGroup = $('#goal-campo-salario', container);
    const porcentajeGroup = $('#goal-campo-porcentaje', container);

    montoGroup.style.display = valor === 'monto_fijo' ? '' : 'none';
    salarioGroup.style.display = valor === 'porcentaje_salario' ? '' : 'none';
    porcentajeGroup.style.display = valor !== 'monto_fijo' ? '' : 'none';
  },

  renderPeriodoSelector() {
    const section = create('div', { className: 'goal-periodo-section' });
    section.appendChild(create('label', { textContent: 'Período', style: { marginBottom: '8px', display: 'block', fontWeight: '500' } }));

    const tabs = create('div', { className: 'goal-duration-tabs' });
    const tabUnico = create('button', { type: 'button', className: 'goal-duration-tab active', textContent: 'Mes único' });
    const tabMultiple = create('button', { type: 'button', className: 'goal-duration-tab', textContent: 'Varios meses' });
    tabs.appendChild(tabUnico);
    tabs.appendChild(tabMultiple);
    section.appendChild(tabs);

    const inputsContainer = create('div', { className: 'goal-month-inputs' });

    const singleContainer = create('div', { id: 'goal-periodo-single' });
    singleContainer.appendChild(create('input', {
      className: 'form-control', type: 'month', id: 'goal-month-single', value: getCurrentMonth()
    }));
    inputsContainer.appendChild(singleContainer);

    const rangeContainer = create('div', { className: 'goal-month-range', id: 'goal-periodo-range', style: { display: 'none' } });
    const desdeGroup = create('div', { className: 'form-group' });
    desdeGroup.appendChild(create('label', { textContent: 'Desde' }));
    desdeGroup.appendChild(create('input', {
      className: 'form-control', type: 'month', id: 'goal-month-from'
    }));
    rangeContainer.appendChild(desdeGroup);

    const hastaGroup = create('div', { className: 'form-group' });
    hastaGroup.appendChild(create('label', { textContent: 'Hasta' }));
    hastaGroup.appendChild(create('input', {
      className: 'form-control', type: 'month', id: 'goal-month-to'
    }));
    hastaGroup.appendChild(create('span', { className: 'goal-month-hint', textContent: '(incluido)' }));
    rangeContainer.appendChild(hastaGroup);
    inputsContainer.appendChild(rangeContainer);

    section.appendChild(inputsContainer);

    on(tabUnico, 'click', (e) => {
      e.preventDefault();
      tabUnico.classList.add('active');
      tabMultiple.classList.remove('active');
      singleContainer.style.display = '';
      rangeContainer.style.display = 'none';
    });

    on(tabMultiple, 'click', (e) => {
      e.preventDefault();
      tabMultiple.classList.add('active');
      tabUnico.classList.remove('active');
      singleContainer.style.display = 'none';
      rangeContainer.style.display = '';
    });

    return section;
  },

  gatherFormData(body) {
    const tipo = $('#goal-tipo', body).value;
    const modo = $('#goal-modo', body).value;

    const data = { tipo, modo, currencyCode: this.currencyCode };

    if (tipo === 'gasto_categoria') {
      const catSelect = $('#goal-category', body);
      const categoryId = catSelect ? catSelect.value : '';
      if (!categoryId) {
        showToast('Seleccioná una categoría', 'error');
        return null;
      }
      data.categoryId = categoryId;
      const selectedOption = catSelect.options[catSelect.selectedIndex];
      data.categoryName = selectedOption ? selectedOption.textContent.replace(/^\s*[└─]\s*/, '').trim() : '';
    }

    if (modo === 'monto_fijo') {
      data.montoFijo = parseFloat($('#goal-monto', body).value);
      if (!data.montoFijo || data.montoFijo <= 0) {
        showToast('Ingresá un monto válido', 'error');
        return null;
      }
    } else {
      data.porcentaje = parseFloat($('#goal-porcentaje', body).value);
      if (!data.porcentaje || data.porcentaje <= 0 || data.porcentaje > 100) {
        showToast('Ingresá un porcentaje válido', 'error');
        return null;
      }
      if (modo === 'porcentaje_salario') {
        data.salarioEstimado = parseFloat($('#goal-salario', body).value);
        if (!data.salarioEstimado || data.salarioEstimado <= 0) {
          showToast('Ingresá tu salario estimado', 'error');
          return null;
        }
      }
    }

    const isRange = $('#goal-periodo-range', body).style.display !== 'none';

    if (isRange) {
      const from = $('#goal-month-from', body).value;
      const to = $('#goal-month-to', body).value;
      if (!from || !to) {
        showToast('Seleccioná los meses de inicio y fin', 'error');
        return null;
      }
      if (from > to) {
        showToast('El mes de fin debe ser posterior al de inicio', 'error');
        return null;
      }
      data.meses = this.generateMonthRange(from, to);
    } else {
      const single = $('#goal-month-single', body).value;
      if (!single) {
        showToast('Seleccioná un mes', 'error');
        return null;
      }
      data.meses = [single];
    }

    return data;
  },

  findConflict(existingGoals, newData) {
    for (const existing of existingGoals) {
      if ((existing.currencyCode || 'EUR') !== (newData.currencyCode || 'EUR')) continue;
      const monthsOverlap = existing.meses && existing.meses.some(m => newData.meses.includes(m));
      if (!monthsOverlap) continue;

      if (newData.tipo === 'ahorro_mensual' && existing.tipo === 'ahorro_mensual') {
        const sorted = [...existing.meses].sort();
        const rangeText = sorted.length === 1
          ? formatMonth(sorted[0])
          : `${formatMonth(sorted[0])} - ${formatMonth(sorted[sorted.length - 1])}`;
        return {
          goal: existing,
          msg: `Ya tenés una meta de ahorro para ${rangeText}. ¿Querés reemplazarla con esta nueva meta?`
        };
      }

      if (newData.tipo === 'gasto_categoria' && existing.tipo === 'gasto_categoria' && existing.categoryId === newData.categoryId) {
        const catName = (existing.categoryName || 'Categoría').replace(/^\s*[└─]\s*/, '');
        const sorted = [...existing.meses].sort();
        const rangeText = sorted.length === 1
          ? formatMonth(sorted[0])
          : `${formatMonth(sorted[0])} - ${formatMonth(sorted[sorted.length - 1])}`;
        return {
          goal: existing,
          msg: `Ya tenés un límite de gasto para "${catName}" en ${rangeText}. ¿Querés reemplazarlo con este nuevo límite?`
        };
      }

      if (newData.tipo === 'gasto_general' && existing.tipo === 'gasto_general') {
        const sorted = [...existing.meses].sort();
        const rangeText = sorted.length === 1
          ? formatMonth(sorted[0])
          : `${formatMonth(sorted[0])} - ${formatMonth(sorted[sorted.length - 1])}`;
        return {
          goal: existing,
          msg: `Ya tenés un límite de gasto general para ${rangeText}. ¿Querés reemplazarlo con este nuevo límite?`
        };
      }
    }
    return null;
  },

  generateMonthRange(from, to) {
    const months = [];
    let [y, m] = from.split('-').map(Number);
    const [endY, endM] = to.split('-').map(Number);
    while (y < endY || (y === endY && m <= endM)) {
      months.push(`${y}-${String(m).padStart(2, '0')}`);
      m++;
      if (m > 12) { m = 1; y++; }
    }
    return months;
  }
};
