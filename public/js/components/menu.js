// Small popover menu for secondary actions (overflow "⋯" buttons).
const Menu = {
  current: null,

  open(anchor, items) {
    if (this.current?.anchor === anchor) {
      this.close();
      return;
    }
    this.close();
    const menu = create('div', { className: 'menu', role: 'menu' });
    items.filter(Boolean).forEach(item => {
      const button = create('button', {
        type: 'button', role: 'menuitem', tabindex: '-1',
        className: `menu-item${item.danger ? ' is-danger' : ''}`,
        innerHTML: `${icon(item.icon || 'chevronRight', 18)}<span></span>`
      });
      $('span', button).textContent = item.label;
      on(button, 'click', () => {
        this.close(false);
        item.run();
      });
      menu.appendChild(button);
    });
    document.body.appendChild(menu);
    const box = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    let left = box.right - width;
    if (left < 8) left = 8;
    let top = box.bottom + 6;
    if (top + height > window.innerHeight - 8) top = box.top - height - 6;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top + window.scrollY)}px`;
    anchor.setAttribute('aria-expanded', 'true');

    const entries = $$('.menu-item', menu);
    let index = 0;
    entries[0]?.focus();
    on(menu, 'keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        index = (index + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
        entries[index].focus();
      } else if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        this.close();
      }
    });
    const outside = event => {
      if (!menu.contains(event.target) && event.target !== anchor && !anchor.contains(event.target)) this.close(false);
    };
    setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    this.current = { menu, anchor, outside };
  },

  close(restoreFocus = true) {
    if (!this.current) return;
    const { menu, anchor, outside } = this.current;
    document.removeEventListener('pointerdown', outside);
    menu.remove();
    anchor.setAttribute('aria-expanded', 'false');
    if (restoreFocus && anchor.isConnected) anchor.focus();
    this.current = null;
  },

  trigger(label, items) {
    const button = create('button', {
      type: 'button', className: 'icon-btn icon-btn-sm', innerHTML: icon('moreV', 18),
      'aria-label': label, title: label, 'aria-haspopup': 'menu', 'aria-expanded': 'false'
    });
    on(button, 'click', () => this.open(button, typeof items === 'function' ? items() : items));
    return button;
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Menu;
}
