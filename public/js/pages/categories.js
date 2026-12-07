const CategoriesPage = {
  palette: ['#FF6B6B', '#4ECDC4', '#FFE66D', '#95E1D3', '#AA96DA', '#F38181', '#A8D8EA', '#FFA07A', '#DDA0DD', '#98D8C8', '#F7DC6F', '#85C1E9'],
  reopenParent: null,

  async render() {
    const content = $('#page-content');
    if (!content.querySelector('.page-categories')) {
      content.innerHTML = '<div class="page page-categories is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton skeleton-hero"></div></div>';
    }

    try {
      const categories = await API.categories.list();
      this.renderContent(content, categories);
    } catch (err) {
      content.replaceChildren(HomePage.errorState(err.message));
    }
  },

  renderContent(content, categories) {
    this.lastCategories = categories;
    const page = create('div', { className: 'page page-categories' });
    const head = create('header', { className: 'page-head' });
    const titleBlock = create('div');
    titleBlock.appendChild(create('h1', { className: 'page-title', textContent: 'Categorías' }));
    titleBlock.appendChild(create('p', { className: 'page-sub', textContent: 'Creá y ordená las categorías con las que clasificás tus movimientos. Las subcategorías suman en su categoría principal.' }));
    head.appendChild(titleBlock);
    page.appendChild(head);

    page.appendChild(this.renderCreator(content, categories));

    const parents = categories.filter(c => !c.parentId);
    const childrenMap = {};
    categories.forEach(c => {
      if (c.parentId) (childrenMap[c.parentId] = childrenMap[c.parentId] || []).push(c);
    });

    if (!parents.length) {
      const empty = create('div', { className: 'empty-state empty-inline' });
      empty.innerHTML = `${icon('categories', 28)}<p class="empty-state-title">Todavía no tenés categorías</p><p class="empty-state-text">Escribí un nombre arriba para crear la primera. Después podés sumarle subcategorías.</p>`;
      page.appendChild(empty);
      Motion.swap(content, page);
      return;
    }

    const count = create('p', { className: 'cat-count' });
    const subs = categories.length - parents.length;
    count.textContent = `${parents.length} ${parents.length === 1 ? 'categoría' : 'categorías'} y ${subs} ${subs === 1 ? 'subcategoría' : 'subcategorías'}`;
    page.appendChild(count);

    const grid = create('div', { className: 'cat-masonry' });
    parents.forEach(cat => grid.appendChild(this.renderGroup(content, cat, childrenMap[cat.id] || [], categories)));
    page.appendChild(grid);
    this.sortable(grid, '.cat-card');
    $$('.sub-chips', grid).forEach(list => this.sortable(list, '.sub-chip', { axis: 'x' }));
    count.appendChild(create('span', { className: 'cat-count-hint', textContent: ' · Arrastrá tarjetas o subcategorías para ordenarlas.' }));
    Motion.swap(content, page);

    if (this.reopenParent) {
      const trigger = $(`.sub-add[data-parent="${this.reopenParent}"]`, grid);
      this.reopenParent = null;
      trigger?.click();
    }
  },

  // Primary action: name, colour and create, right at the top of the page.
  renderCreator(content, categories) {
    const form = create('form', { className: 'cat-creator', 'aria-label': 'Crear una categoría' });
    const badge = create('span', { className: 'cat-creator-icon', 'aria-hidden': 'true', innerHTML: icon('plus', 22) });
    form.appendChild(badge);
    const field = create('div', { className: 'cat-creator-field' });
    const label = create('label', { htmlFor: 'new-category-name', className: 'cat-creator-label', textContent: 'Nueva categoría' });
    const input = create('input', { id: 'new-category-name', className: 'cat-creator-input', type: 'text', placeholder: 'Por ejemplo, Mascotas', autocomplete: 'off', maxlength: '40' });
    field.append(label, input);
    form.appendChild(field);
    const usedColors = categories.filter(c => !c.parentId).map(c => c.color);
    const suggested = this.palette.find(color => !usedColors.includes(color)) || this.palette[0];
    const picker = this.createColorPicker(suggested, true);
    form.appendChild(picker);
    const submit = create('button', { type: 'submit', className: 'btn btn-primary', innerHTML: `${icon('plus', 18)}<span>Crear categoría</span>` });
    form.appendChild(submit);
    const updateTone = () => form.style.setProperty('--tone', picker.dataset.selected);
    updateTone();
    on(picker, 'click', updateTone);
    on(form, 'submit', async event => {
      event.preventDefault();
      const nombre = input.value.trim();
      if (!nombre) {
        input.focus();
        return showToast('Escribí un nombre para la categoría', 'error');
      }
      submit.disabled = true;
      try {
        await API.categories.create({ nombre, color: picker.dataset.selected || null });
        showToast(`Categoría ${nombre} creada`);
        await this.render();
        $('#new-category-name')?.focus();
      } catch (err) {
        showToast(err.message, 'error');
        submit.disabled = false;
      }
    });
    return form;
  },

  renderGroup(content, cat, children, categories) {
    const tone = cat.color || '#6A6E8C';
    const group = create('section', { className: 'cat-card', 'aria-label': cat.nombre });
    group.dataset.id = cat.id;
    group.dataset.name = cat.nombre;
    group.style.setProperty('--tone', tone);
    on(group, 'keydown', event => {
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key) || event.target.closest('.sub-chips')) return;
      event.preventDefault();
      this.moveBy(group, event.key === 'ArrowUp' ? -1 : 1, '.cat-card', '.cat-card-head [aria-haspopup]');
    });
    const header = create('div', { className: 'cat-card-head' });
    const badge = create('span', { className: 'tx-icon', 'aria-hidden': 'true', innerHTML: icon(categoryIconName(cat), 18) });
    badge.style.setProperty('--tone', tone);
    header.appendChild(badge);
    const title = create('div', { className: 'cat-card-title' });
    title.appendChild(create('h2', { textContent: cat.nombre }));
    title.appendChild(create('span', { className: 'cat-sub', textContent: children.length ? `${children.length} ${children.length === 1 ? 'subcategoría' : 'subcategorías'}` : 'Sin subcategorías' }));
    header.appendChild(title);
    header.appendChild(Menu.trigger(`Más acciones para ${cat.nombre}`, () => {
      const siblings = [...group.parentElement.querySelectorAll(':scope > .cat-card')];
      const index = siblings.indexOf(group);
      const items = [{ label: 'Editar nombre y color', icon: 'edit', run: () => this.showEditModal(content, cat, categories) }];
      if (index > 0) items.push({ label: 'Mover antes', icon: 'arrowUp', run: () => this.moveBy(group, -1, '.cat-card', '.cat-card-head [aria-haspopup]') });
      if (index < siblings.length - 1) items.push({ label: 'Mover después', icon: 'arrowDown', run: () => this.moveBy(group, 1, '.cat-card', '.cat-card-head [aria-haspopup]') });
      items.push({ label: 'Eliminar categoría', icon: 'trash', danger: true, run: () => this.deleteCategory(content, cat, children.length) });
      return items;
    }));
    group.appendChild(header);

    const list = create('ul', { className: 'sub-chips', 'aria-label': `Subcategorías de ${cat.nombre}` });
    children.forEach(child => list.appendChild(this.renderChip(content, child, cat)));
    const addItem = create('li');
    const add = create('button', { type: 'button', className: 'sub-add', innerHTML: `${icon('plus', 15)}<span>Subcategoría</span>`, 'aria-label': `Agregar subcategoría en ${cat.nombre}` });
    add.dataset.parent = cat.id;
    on(add, 'click', () => this.inlineInput(addItem, add, '', async nombre => {
      await API.categories.create({ nombre, parentId: cat.id, color: cat.color || null });
      showToast(`Subcategoría ${nombre} creada`);
      this.reopenParent = cat.id;
      await this.render();
    }, 'Nombre de la subcategoría'));
    addItem.appendChild(add);
    list.appendChild(addItem);
    group.appendChild(list);
    return group;
  },

  renderChip(content, child, parent) {
    const item = create('li', { className: 'sub-chip' });
    item.dataset.id = child.id;
    item.dataset.name = child.nombre;
    on(item, 'keydown', event => {
      if (!event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      this.moveBy(item, ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1, '.sub-chip', '.sub-chip-name');
    });
    const name = create('button', { type: 'button', className: 'sub-chip-name', title: 'Renombrar. Alt y flechas para mover', 'aria-label': `Renombrar ${child.nombre}. Alt y flechas para cambiar el orden` });
    name.innerHTML = `${icon(categoryIconName(child, parent), 15)}<span></span>`;
    $('span', name).textContent = child.nombre;
    on(name, 'click', () => this.inlineInput(item, null, child.nombre, async nombre => {
      if (nombre === child.nombre) return this.render();
      await API.categories.update(child.id, { nombre });
      showToast('Subcategoría renombrada');
      await this.render();
    }, `Nuevo nombre para ${child.nombre}`));
    item.appendChild(name);
    const more = create('button', { type: 'button', className: 'sub-chip-action', innerHTML: icon('edit', 14), title: `Mover o cambiar color de ${child.nombre}`, 'aria-label': `Mover o cambiar color de ${child.nombre}` });
    on(more, 'click', () => this.showEditModal(content, child, this.lastCategories || []));
    item.appendChild(more);
    const remove = create('button', { type: 'button', className: 'sub-chip-action is-danger', innerHTML: icon('close', 14), title: `Eliminar ${child.nombre}`, 'aria-label': `Eliminar ${child.nombre}` });
    on(remove, 'click', () => this.deleteCategory(content, child));
    item.appendChild(remove);
    return item;
  },

  // ---------------------------------------------------------------------------
  // Reordering. Cards and subcategory chips can be dragged (mouse, pen, or a long
  // press on touch); the menu and Alt + arrow keys offer the same moves from the
  // keyboard. The order is saved with the existing reorder endpoint (`orden`).

  // FLIP: moves `change()` makes to the DOM glide instead of jumping.
  flip(items, change) {
    const before = new Map(items.map(item => [item, item.getBoundingClientRect()]));
    change();
    if (Viz.reducedMotion()) return;
    items.forEach(item => {
      const old = before.get(item);
      const now = item.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      item.getAnimations().forEach(animation => animation.cancel());
      item.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    });
  },

  async saveOrder(container, selector, label) {
    const ids = [...container.querySelectorAll(`:scope > ${selector}`)].map(item => item.dataset.id);
    try {
      await API.categories.reorder(ids);
      ids.forEach((id, index) => {
        const cat = (this.lastCategories || []).find(item => item.id === id);
        if (cat) cat.orden = index + 1;
      });
      this.announce(label);
    } catch (err) {
      showToast(err.message || 'No se pudo guardar el orden', 'error');
      await this.render();
    }
  },

  announce(text) {
    let live = $('#cat-live');
    if (!live) {
      live = create('p', { id: 'cat-live', className: 'sr-only', 'aria-live': 'polite' });
      document.body.appendChild(live);
    }
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = text; });
  },

  // Keyboard and menu alternative: moves one item a step and keeps focus on it.
  moveBy(item, step, selector, focusSelector) {
    const container = item.parentElement;
    const items = [...container.querySelectorAll(`:scope > ${selector}`)];
    const index = items.indexOf(item);
    const target = items[index + step];
    if (!target) return;
    this.flip(items, () => container.insertBefore(item, step > 0 ? target.nextSibling : target));
    (focusSelector ? $(focusSelector, item) : item)?.focus({ preventScroll: false });
    this.saveOrder(container, selector, `${item.dataset.name} quedó en la posición ${index + step + 1} de ${items.length}.`);
  },

  sortable(container, selector, { axis = 'y', ignore = 'input, textarea, select, .menu-trigger, [aria-haspopup]' } = {}) {
    let pending = null;
    let drag = null;
    let suppressClick = false;

    const items = () => [...container.querySelectorAll(`:scope > ${selector}`)];
    const cleanup = () => {
      clearTimeout(pending?.timer);
      pending = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };

    const start = event => {
      const item = pending.item;
      const rect = item.getBoundingClientRect();
      const ghost = item.cloneNode(true);
      ghost.classList.add('sort-ghost');
      ghost.style.setProperty('--tone', getComputedStyle(item).getPropertyValue('--tone'));
      ghost.removeAttribute('id');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { width: `${rect.width}px`, height: `${rect.height}px`, left: `${rect.left}px`, top: `${rect.top}px` });
      document.body.appendChild(ghost);
      item.classList.add('is-placeholder');
      container.classList.add('is-sorting');
      document.body.classList.add('is-dragging');
      drag = { item, ghost, offsetX: pending.x - rect.left, offsetY: pending.y - rect.top, lastTarget: null, moved: false };
      if (navigator.vibrate && pending.pointerType === 'touch') navigator.vibrate(8);
      pending = { ...pending, started: true };
      follow(event);
    };

    const follow = event => {
      const { ghost, item } = drag;
      ghost.style.transform = `translate(${event.clientX - drag.offsetX - parseFloat(ghost.style.left)}px, ${event.clientY - drag.offsetY - parseFloat(ghost.style.top)}px) scale(1.03)`;
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const target = under?.closest(selector);
      if (!target || target === item || target.parentElement !== container) return;
      const box = target.getBoundingClientRect();
      const after = axis === 'x'
        ? (event.clientY > box.bottom - 4 || (event.clientX > box.left + box.width / 2 && event.clientY >= box.top))
        : event.clientY > box.top + box.height / 2;
      const reference = after ? target.nextSibling : target;
      if (reference === item || reference === item.nextSibling) return;
      this.flip(items(), () => container.insertBefore(item, reference));
      drag.moved = true;
    };

    const move = event => {
      if (!pending) return;
      if (!pending.started) {
        const distance = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
        if (pending.pointerType === 'touch') {
          if (distance > 8) cleanup(); // a scroll, not a long press
          return;
        }
        if (distance > 6) start(event);
        return;
      }
      event.preventDefault();
      follow(event);
    };

    const finish = save => {
      const current = drag;
      cleanup();
      drag = null;
      if (!current) return;
      const { item, ghost } = current;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      const settle = () => {
        ghost.remove();
        item.classList.remove('is-placeholder');
        container.classList.remove('is-sorting');
        document.body.classList.remove('is-dragging');
      };
      const to = item.getBoundingClientRect();
      if (Viz.reducedMotion()) settle();
      else ghost.animate([{ transform: ghost.style.transform }, { transform: `translate(${to.left - parseFloat(ghost.style.left)}px, ${to.top - parseFloat(ghost.style.top)}px)` }], { duration: 200, easing: 'ease-out' }).onfinish = settle;
      if (save && current.moved) {
        const position = items().indexOf(item) + 1;
        this.saveOrder(container, selector, `${item.dataset.name} quedó en la posición ${position} de ${items().length}.`);
      }
    };
    const up = () => finish(true);
    const cancel = () => finish(true);

    on(container, 'pointerdown', event => {
      if (event.button !== 0 || drag) return;
      const item = event.target.closest(selector);
      if (!item || item.parentElement !== container || event.target.closest(ignore)) return;
      if (event.target.closest(selector) !== item) return;
      // Nested sortables (chips inside a card) handle their own drags.
      if (selector === '.cat-card' && event.target.closest('.sub-chips')) return;
      pending = { item, x: event.clientX, y: event.clientY, pointerType: event.pointerType, started: false };
      if (event.pointerType === 'touch') {
        pending.timer = setTimeout(() => { if (pending && !pending.started) start({ clientX: pending.x, clientY: pending.y }); }, 380);
      }
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
    });
    // Once a long press has picked an item up, the finger drags it instead of scrolling.
    container.addEventListener('touchmove', event => { if (drag) event.preventDefault(); }, { passive: false });
    on(container, 'contextmenu', event => { if (pending || drag) event.preventDefault(); });
    container.addEventListener('click', event => {
      if (!suppressClick) return;
      event.stopPropagation();
      event.preventDefault();
    }, true);
  },

  // Swaps a chip (or the add button) for a small input. Enter saves, Escape cancels.
  inlineInput(host, trigger, value, save, label) {
    const previous = [...host.childNodes];
    const form = create('form', { className: 'sub-edit' });
    const input = create('input', { type: 'text', className: 'sub-edit-input', value, 'aria-label': label, placeholder: label, maxlength: '40' });
    const ok = create('button', { type: 'submit', className: 'sub-edit-ok', innerHTML: icon('check', 15), 'aria-label': 'Guardar', title: 'Guardar' });
    form.append(input, ok);
    host.classList.add('is-editing');
    host.replaceChildren(form);
    input.focus();
    input.select();
    let busy = false;
    const restore = () => {
      if (busy || !host.isConnected) return;
      host.classList.remove('is-editing');
      host.replaceChildren(...previous);
      (trigger || previous.find(node => node.tagName === 'BUTTON'))?.focus();
    };
    on(input, 'keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        restore();
      }
    });
    on(input, 'blur', () => setTimeout(() => {
      if (!form.contains(document.activeElement) && !input.value.trim()) restore();
    }, 120));
    on(form, 'submit', async event => {
      event.preventDefault();
      const nombre = input.value.trim();
      if (!nombre) return restore();
      busy = true;
      ok.disabled = true;
      try {
        await save(nombre);
      } catch (err) {
        busy = false;
        ok.disabled = false;
        showToast(err.message, 'error');
      }
    });
  },

  showCreateModal(content, categories, preselectedParentId) {
    const form = create('div');

    const nameGroup = create('div', { className: 'form-group' });
    nameGroup.appendChild(create('label', { textContent: 'Nombre' }));
    const nameInput = create('input', {
      className: 'form-control',
      type: 'text',
      placeholder: 'Ej: Supermercado'
    });
    nameGroup.appendChild(nameInput);
    form.appendChild(nameGroup);

    const parentGroup = create('div', { className: 'form-group' });
    parentGroup.appendChild(create('label', { textContent: 'Categoría padre (opcional)' }));
    const parentSelect = create('select', { className: 'form-control' });
    parentSelect.appendChild(create('option', { value: '', textContent: 'Ninguna (categoría principal)' }));
    categories.filter(c => !c.parentId).forEach(cat => {
      parentSelect.appendChild(create('option', { value: cat.id, textContent: cat.nombre }));
    });
    if (preselectedParentId) parentSelect.value = preselectedParentId;
    parentGroup.appendChild(parentSelect);
    form.appendChild(parentGroup);

    const colorGroup = create('div', { className: 'form-group' });
    colorGroup.appendChild(create('label', { textContent: 'Color' }));
    const colorPicker = this.createColorPicker();
    colorGroup.appendChild(colorPicker);
    form.appendChild(colorGroup);

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-ghost',
      type: 'button',
      textContent: 'Cancelar',
      onClick: () => Modal.hide()
    }));
    footer.appendChild(create('button', {
      className: 'btn btn-primary',
      textContent: 'Crear'
    }));

    on(footer.lastChild, 'click', async () => {
      const nombre = nameInput.value.trim();
      if (!nombre) return showToast('El nombre es obligatorio', 'error');

      try {
        const data = { nombre, color: colorPicker.dataset.selected || null };
        if (parentSelect.value) data.parentId = parentSelect.value;
        await API.categories.create(data);
        Modal.hide();
        showToast('Categoría creada');
        this.render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show('Nueva categoría', form, { footer });
    nameInput.focus();
  },

  showEditModal(content, cat, categories) {
    const form = create('div');

    const nameGroup = create('div', { className: 'form-group' });
    nameGroup.appendChild(create('label', { textContent: 'Nombre' }));
    const nameInput = create('input', {
      className: 'form-control',
      type: 'text',
      value: cat.nombre
    });
    nameGroup.appendChild(nameInput);
    form.appendChild(nameGroup);

    const parentGroup = create('div', { className: 'form-group' });
    parentGroup.appendChild(create('label', { textContent: 'Categoría padre' }));
    const parentSelect = create('select', { className: 'form-control' });
    parentSelect.appendChild(create('option', { value: '', textContent: 'Ninguna (categoría principal)' }));
    categories.filter(c => !c.parentId && c.id !== cat.id).forEach(c => {
      parentSelect.appendChild(create('option', { value: c.id, textContent: c.nombre }));
    });
    parentSelect.value = cat.parentId || '';
    parentGroup.appendChild(parentSelect);
    form.appendChild(parentGroup);

    const colorGroup = create('div', { className: 'form-group' });
    colorGroup.appendChild(create('label', { textContent: 'Color' }));
    const colorPicker = this.createColorPicker(cat.color);
    colorGroup.appendChild(colorPicker);
    form.appendChild(colorGroup);

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-ghost',
      type: 'button',
      textContent: 'Cancelar',
      onClick: () => Modal.hide()
    }));
    footer.appendChild(create('button', {
      className: 'btn btn-primary',
      textContent: 'Guardar'
    }));

    on(footer.lastChild, 'click', async () => {
      const nombre = nameInput.value.trim();
      if (!nombre) return showToast('El nombre es obligatorio', 'error');

      try {
        const data = { nombre, color: colorPicker.dataset.selected || null, parentId: parentSelect.value || null };
        await API.categories.update(cat.id, data);
        Modal.hide();
        showToast('Categoría actualizada');
        this.render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show('Editar categoría', form, { footer });
    nameInput.focus();
  },

  async deleteCategory(content, cat, childCount = 0) {
    if (childCount) {
      const ok = create('div', { className: 'modal-actions' });
      ok.appendChild(create('span', { className: 'modal-actions-spacer' }));
      ok.appendChild(create('button', { type: 'button', className: 'btn btn-primary', textContent: 'Entendido', onClick: () => Modal.hide() }));
      Modal.show('Primero sus subcategorías', create('p', { className: 'modal-text', textContent: `${cat.nombre} tiene ${childCount} ${childCount === 1 ? 'subcategoría' : 'subcategorías'}. Eliminalas o movelas a otra categoría antes de eliminarla.` }), { footer: ok });
      return;
    }
    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-ghost',
      type: 'button',
      textContent: 'Cancelar',
      onClick: () => Modal.hide()
    }));
    footer.appendChild(create('button', {
      className: 'btn btn-danger',
      textContent: 'Eliminar'
    }));

    on(footer.lastChild, 'click', async () => {
      try {
        await API.categories.delete(cat.id);
        Modal.hide();
        showToast('Categoría eliminada');
        this.render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show(
      'Eliminar categoría',
      create('p', { className: 'modal-text', textContent: `Se elimina ${cat.nombre}.` }),
      { footer }
    );
  },

  createColorPicker(selectedColor, compact = false) {
    const colors = this.palette;
    const wrapper = create('div', { className: `color-picker${compact ? ' is-compact' : ''}`, role: 'group', 'aria-label': 'Color' });
    wrapper.dataset.selected = selectedColor || colors[0];

    colors.forEach(color => {
      const dot = create('button', {
        type: 'button', 'aria-label': `Color ${color}`, 'aria-pressed': String(color === (selectedColor || colors[0])),
        className: `color-option ${color === (selectedColor || colors[0]) ? 'selected' : ''}`,
        style: { background: color }
      });
      on(dot, 'click', (e) => {
        e.preventDefault();
        wrapper.querySelectorAll('.color-option').forEach(d => { d.classList.remove('selected'); d.setAttribute('aria-pressed', 'false'); });
        dot.classList.add('selected');
        dot.setAttribute('aria-pressed', 'true');
        wrapper.dataset.selected = color;
      });
      wrapper.appendChild(dot);
    });

    return wrapper;
  }
};
