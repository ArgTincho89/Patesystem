// Dialogs: centred glass panel on wide screens, bottom sheet on phones.
const Modal = {
  previousFocus: null,
  show(title, content, options = {}) {
    const root = $('#modal-root');
    clearElement(root);
    if (!this.previousFocus || !root.childElementCount) this.previousFocus = document.activeElement;

    const overlay = create('div', { className: 'modal-overlay' });

    const modal = create('div', {
      className: `modal-dialog${options.size ? ` modal-${options.size}` : ''}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'modal-title',
      tabindex: '-1'
    });

    const header = create('div', { className: 'modal-header' }, [
      create('h2', { id: 'modal-title', className: 'modal-title', textContent: title }),
      create('button', {
        type: 'button',
        className: 'modal-close',
        'aria-label': 'Cerrar',
        innerHTML: icon('close', 18),
        onClick: () => this.hide()
      })
    ]);

    modal.appendChild(header);

    const body = create('div', { className: 'modal-body' });
    if (typeof content === 'string') {
      body.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      body.appendChild(content);
    }
    modal.appendChild(body);

    if (options.footer) {
      const footer = create('div', { className: 'modal-footer' });
      if (typeof options.footer === 'string') {
        footer.innerHTML = options.footer;
      } else {
        footer.appendChild(options.footer);
      }
      modal.appendChild(footer);
    }

    overlay.appendChild(modal);
    on(modal, 'keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.hide();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = $$('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])', modal)
        .filter(element => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    on(overlay, 'click', (e) => {
      if (e.target === overlay) this.hide();
    });

    root.appendChild(overlay);
    document.body.classList.add('has-modal');
    const firstFocusable = $('input:not([disabled]):not([type="checkbox"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]):not(.modal-close)', body)
      || $('button:not([disabled]), [tabindex]:not([tabindex="-1"])', modal);
    (firstFocusable || modal).focus({ preventScroll: true });
  },

  hide() {
    const root = $('#modal-root');
    clearElement(root);
    document.body.classList.remove('has-modal');
    if (this.previousFocus?.isConnected) this.previousFocus.focus({ preventScroll: true });
    this.previousFocus = null;
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Modal;
}
