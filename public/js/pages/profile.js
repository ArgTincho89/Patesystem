const ProfilePage = {
  async render() {
    const content = $('#page-content');
    if (!content.querySelector('.page-profile')) {
      content.innerHTML = '<div class="page page-profile is-loading" aria-busy="true"><div class="page-head"><div class="skeleton skeleton-title"></div></div><div class="skeleton skeleton-hero"></div></div>';
    }

    try {
      const [user, transactions, categories, accounts] = await Promise.all([
        API.auth.me(),
        API.transactions.list().catch(() => []),
        API.categories.list().catch(() => []),
        API.accounts.list().catch(() => [])
      ]);
      App.user = { ...App.user, ...user };
      Nav.renderUser();
      this.renderContent(content, user, this.computeStats(transactions, categories, accounts));
    } catch (err) {
      content.replaceChildren(HomePage.errorState(err.message));
    }
  },

  computeStats(transactions, categories, accounts) {
    const today = getToday();
    const currency = localStorage.getItem('pate_app_currency') || 'EUR';
    const past = transactions.filter(tx => tx.fecha <= today);
    const months = new Set(past.map(tx => tx.fecha.slice(0, 7)));
    const catMap = Object.fromEntries(categories.map(category => [category.id, category]));
    const byParent = {};
    past.filter(tx => tx.tipo === 'expense' && (tx.currencyCode || currency) === currency).forEach(tx => {
      const category = catMap[tx.categoryId];
      const root = category?.parentId ? catMap[category.parentId] : category;
      if (!root) return;
      byParent[root.id] = (byParent[root.id] || 0) + tx.monto;
    });
    const topEntry = Object.entries(byParent).sort((a, b) => b[1] - a[1])[0];
    const first = past.map(tx => tx.fecha).sort()[0];
    return {
      months: months.size,
      movements: past.length,
      top: topEntry ? { category: catMap[topEntry[0]], amount: topEntry[1] } : null,
      since: first || null,
      accounts: accounts.filter(account => account.activo !== false).length,
      currency
    };
  },

  renderContent(content, user, stats) {
    const page = create('div', { className: 'page page-profile' });
    const head = create('header', { className: 'page-head' });
    head.appendChild(create('h1', { className: 'page-title', textContent: 'Perfil' }));
    page.appendChild(head);

    const hero = create('section', { className: 'profile-hero', 'aria-label': 'Tu perfil' });
    const avatarWrap = create('div', { className: 'profile-avatar-wrap' });
    const initial = (user.nombre || 'U').charAt(0).toUpperCase();
    const avatar = create('div', { className: 'avatar avatar-xl' });
    if (user.photo) avatar.appendChild(create('img', { src: user.photo, alt: '' }));
    else avatar.textContent = initial;
    avatarWrap.appendChild(avatar);
    const photoButton = create('button', { type: 'button', className: 'avatar-edit', 'aria-label': 'Cambiar foto', title: 'Cambiar foto', innerHTML: icon('camera', 18) });
    on(photoButton, 'click', () => this.pickPhoto());
    avatarWrap.appendChild(photoButton);
    hero.appendChild(avatarWrap);

    const identity = create('div', { className: 'profile-identity' });
    identity.appendChild(create('p', { className: 'profile-name', textContent: user.nombre }));
    identity.appendChild(create('p', { className: 'profile-email', textContent: user.email }));
    if (stats.since) identity.appendChild(create('p', { className: 'profile-since', textContent: `Registrando tus finanzas desde ${formatMonth(stats.since.slice(0, 7)).toLowerCase()}.` }));
    const photoActions = create('div', { className: 'profile-photo-actions' });
    const change = create('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: user.photo ? 'Cambiar foto' : 'Subir foto' });
    on(change, 'click', () => this.pickPhoto());
    photoActions.appendChild(change);
    if (user.photo) {
      const remove = create('button', { type: 'button', className: 'btn btn-quiet btn-sm', textContent: 'Quitar foto' });
      on(remove, 'click', async () => {
        try {
          await API.auth.deletePhoto();
          App.user.photo = null;
          showToast('Foto quitada');
          this.render();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
      photoActions.appendChild(remove);
    }
    identity.appendChild(photoActions);
    hero.appendChild(identity);
    page.appendChild(hero);

    const strip = create('section', { className: 'result-strip is-stats', 'aria-label': 'Tu actividad' });
    const figure = (label, value, note, kind = '') => {
      const item = create('div', { className: `result-figure ${kind}` });
      item.appendChild(create('span', { className: 'result-label', textContent: label }));
      item.appendChild(create('span', { className: 'result-value', textContent: value }));
      if (note) item.appendChild(create('span', { className: 'result-note', textContent: note }));
      strip.appendChild(item);
    };
    figure('Meses registrados', String(stats.months), stats.months === 1 ? 'mes con movimientos' : 'meses con movimientos');
    figure('Movimientos', new Intl.NumberFormat(localStorage.getItem('pate_locale') || 'es-AR').format(stats.movements), 'cargados hasta hoy');
    figure('Categoría principal', stats.top?.category?.nombre || 'Sin datos', stats.top ? `${HomePage.money(stats.top.amount, stats.currency)} en total` : 'todavía no hay gastos', 'is-expense');
    figure('Cuentas activas', String(stats.accounts), 'con saldo propio');
    page.appendChild(strip);

    const grid = create('div', { className: 'split-pair' });
    const data = create('section', { className: 'panel', 'aria-labelledby': 'profile-data-title' });
    data.appendChild(create('h2', { id: 'profile-data-title', className: 'section-title', textContent: 'Datos de la cuenta' }));
    const rows = create('div', { className: 'setting-rows' });
    const settingRow = (iconName, label, value, actionLabel, action) => {
      const row = create('div', { className: 'setting-row' });
      row.appendChild(create('span', { className: 'setting-icon', innerHTML: icon(iconName, 18), 'aria-hidden': 'true' }));
      const text = create('div', { className: 'setting-text' });
      text.appendChild(create('span', { className: 'setting-label', textContent: label }));
      text.appendChild(create('span', { className: 'setting-value', textContent: value }));
      row.appendChild(text);
      if (actionLabel) {
        const button = create('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: actionLabel });
        on(button, 'click', action);
        row.appendChild(button);
      }
      rows.appendChild(row);
    };
    settingRow('profile', 'Usuario', user.nombre);
    settingRow('mail', 'Email', user.email, 'Cambiar', () => this.showChangeEmailModal());
    settingRow('lock', 'Contraseña', '••••••••', 'Cambiar', () => this.showChangePasswordModal());
    data.appendChild(rows);
    grid.appendChild(data);

    const session = create('section', { className: 'panel', 'aria-labelledby': 'profile-session-title' });
    session.appendChild(create('h2', { id: 'profile-session-title', className: 'section-title', textContent: 'Sesión y datos' }));
    session.appendChild(create('p', { className: 'panel-text', textContent: 'Cerrá la sesión en este dispositivo. Tus datos quedan guardados.' }));
    const logout = create('button', { type: 'button', className: 'btn btn-ghost', innerHTML: `${icon('logout', 18)}<span>Cerrar sesión</span>` });
    on(logout, 'click', () => App.logout());
    session.appendChild(logout);
    const experience = create('div', { className: 'experience-field is-inline' });
    experience.appendChild(create('span', { className: 'experience-label', id: 'profile-experience-label', textContent: 'Experiencia en este dispositivo' }));
    const picker = create('div', { className: 'segmented experience-picker', role: 'group', 'aria-labelledby': 'profile-experience-label' });
    [['mobile', 'Móvil', 'phone'], ['desktop', 'Escritorio', 'monitor']].forEach(([value, label, iconName]) => {
      const option = create('button', { type: 'button', className: 'segmented-option experience-option', 'aria-pressed': String(App.getExperience() === value), innerHTML: `${icon(iconName, 16)}<span>${label}</span>` });
      on(option, 'click', () => {
        App.setExperience(value);
        $$('.experience-option', picker).forEach(item => item.setAttribute('aria-pressed', String(item === option)));
      });
      picker.appendChild(option);
    });
    experience.appendChild(picker);
    session.appendChild(experience);
    const danger = create('div', { className: 'danger-zone' });
    danger.appendChild(create('p', { className: 'danger-title', textContent: 'Eliminar la cuenta' }));
    danger.appendChild(create('p', { className: 'panel-text', textContent: 'Borra tu cuenta con todas sus transacciones, categorías y metas. No se puede deshacer.' }));
    const remove = create('button', { type: 'button', className: 'btn btn-danger-ghost', innerHTML: `${icon('trash', 18)}<span>Eliminar mi cuenta</span>` });
    on(remove, 'click', () => this.showDeleteAccountModal());
    danger.appendChild(remove);
    session.appendChild(danger);
    grid.appendChild(session);
    page.appendChild(grid);

    Motion.swap(content, page);
  },

  pickPhoto() {
    const fileInput = create('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    on(fileInput, 'change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        return showToast('La imagen no puede superar 2 MB', 'error');
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = async () => {
          const canvas = create('canvas');
          const size = 200;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const min = Math.min(img.width, img.height);
          const sx = (img.width - min) / 2;
          const sy = (img.height - min) / 2;
          ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          try {
            await API.auth.uploadPhoto(dataUrl);
            App.user.photo = dataUrl;
            this.render();
            showToast('Foto actualizada');
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    fileInput.click();
  },

  showAccountActionsModal() {
    const actions = create('div', {
      style: { display: 'flex', flexDirection: 'column', gap: '8px' }
    });

    const changeEmailOption = create('button', {
      className: 'btn btn-ghost btn-full',
      textContent: 'Cambiar email',
      id: 'account-action-change-email'
    });
    on(changeEmailOption, 'click', () => this.showChangeEmailModal());
    actions.appendChild(changeEmailOption);

    const changePwOption = create('button', {
      className: 'btn btn-ghost btn-full',
      textContent: 'Cambiar contraseña',
      id: 'account-action-change-password'
    });
    on(changePwOption, 'click', () => this.showChangePasswordModal());
    actions.appendChild(changePwOption);

    const deleteOption = create('button', {
      className: 'btn btn-danger btn-full',
      textContent: 'Eliminar mi cuenta',
      id: 'account-action-delete'
    });
    on(deleteOption, 'click', () => this.showDeleteAccountModal());
    actions.appendChild(deleteOption);

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-ghost',
      textContent: 'Cerrar',
      onClick: () => Modal.hide()
    }));

    Modal.show('Acciones de cuenta', actions, { footer });
  },

  showChangeEmailModal() {
    const form = create('div');
    form.appendChild(create('div', { className: 'form-group', innerHTML: `
      <label>Nuevo email</label>
      <input type="email" class="form-control" id="new-email" placeholder="nuevo@email.com">
    ` }));
    form.appendChild(create('div', { className: 'form-group', innerHTML: `
      <label>Contraseña actual (para confirmar)</label>
      <input type="password" class="form-control" id="confirm-pw-email" placeholder="Tu contraseña">
    ` }));

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { className: 'btn btn-ghost', textContent: 'Cancelar', onClick: () => Modal.hide() }));
    footer.appendChild(create('button', { className: 'btn btn-primary', type: 'button', textContent: 'Guardar' }));

    on(footer.lastChild, 'click', async () => {
      const email = $('#new-email').value.trim();
      const password = $('#confirm-pw-email').value;
      if (!email) return showToast('Ingresá el nuevo email', 'error');
      if (!password) return showToast('Ingresá tu contraseña', 'error');
      try {
        const res = await API.post('/auth/change-email', { email, password });
        App.user.email = res.email;
        Modal.hide();
        showToast('Email actualizado');
        this.render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show('Cambiar email', form, { footer });
  },

  showChangePasswordModal() {
    const form = create('div');
    form.appendChild(create('div', { className: 'form-group', innerHTML: `
      <label>Contraseña actual</label>
      <input type="password" class="form-control" id="current-pw" placeholder="Tu contraseña actual">
    ` }));
    form.appendChild(create('div', { className: 'form-group', innerHTML: `
      <label>Nueva contraseña</label>
      <input type="password" class="form-control" id="new-pw" placeholder="Mínimo 6 caracteres" minlength="6">
    ` }));
    form.appendChild(create('div', { className: 'form-group', innerHTML: `
      <label>Repetir nueva contraseña</label>
      <input type="password" class="form-control" id="repeat-pw" placeholder="Repetí la contraseña" minlength="6">
    ` }));

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', { className: 'btn btn-ghost', textContent: 'Cancelar', onClick: () => Modal.hide() }));
    footer.appendChild(create('button', { className: 'btn btn-primary', type: 'button', textContent: 'Guardar' }));

    on(footer.lastChild, 'click', async () => {
      const currentPassword = $('#current-pw').value;
      const newPassword = $('#new-pw').value;
      const repeatPw = $('#repeat-pw').value;
      if (!currentPassword) return showToast('Ingresá tu contraseña actual', 'error');
      if (!newPassword || newPassword.length < 6) return showToast('La nueva contraseña debe tener al menos 6 caracteres', 'error');
      if (newPassword !== repeatPw) return showToast('Las contraseñas no coinciden', 'error');
      try {
        await API.post('/auth/change-password', { currentPassword, newPassword });
        Modal.hide();
        showToast('Contraseña actualizada');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show('Cambiar contraseña', form, { footer });
  },

  showDeleteAccountModal() {
    const form = create('div');
    form.appendChild(create('p', {
      className: 'modal-text',
      textContent: 'Esta acción es irreversible. Se eliminarán tu cuenta y todos tus datos (transacciones, categorías y metas).'
    }));

    const confirmGroup = create('div', { className: 'form-group' });
    confirmGroup.appendChild(create('label', {
      textContent: 'Escribí ELIMINAR para confirmar'
    }));
    const confirmInput = create('input', {
      className: 'form-control',
      type: 'text',
      id: 'delete-account-confirm',
      placeholder: 'ELIMINAR'
    });
    confirmGroup.appendChild(confirmInput);
    form.appendChild(confirmGroup);

    const footer = create('div', { className: 'modal-actions' });
    footer.appendChild(create('span', { className: 'modal-actions-spacer' }));
    footer.appendChild(create('button', {
      className: 'btn btn-ghost',
      textContent: 'Cancelar',
      onClick: () => Modal.hide()
    }));
    const confirmBtn = create('button', {
      className: 'btn btn-danger',
      textContent: 'Eliminar mi cuenta'
    });
    footer.appendChild(confirmBtn);

    on(confirmBtn, 'click', async () => {
      const value = $('#delete-account-confirm').value.trim();
      if (value !== 'ELIMINAR') {
        return showToast('Escribí ELIMINAR para confirmar', 'error');
      }
      try {
        await API.delete('/auth/account');
        Modal.hide();
        App.user = null;
        App.setSignedIn(false);
        showToast('Cuenta eliminada');
        Router.navigate('/login');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    Modal.show('Eliminar mi cuenta', form, { footer });
  }
};
