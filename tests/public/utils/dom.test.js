/** @jest-environment jsdom */
global.icon = jest.fn((name) => `<svg data-icon="${name}"></svg>`);
const { $, $$, create, on, showToast, clearElement, ICONS } = require('../../../public/js/utils/dom.js');

describe('dom utilities', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  test('$ and $$ query the document or a given context', () => {
    document.body.innerHTML = '<div class="a"></div><div class="a"></div>';
    expect($('.a')).not.toBeNull();
    expect($$('.a')).toHaveLength(2);
  });

  test('create builds an element with className, textContent and attributes', () => {
    const el = create('button', { className: 'btn', textContent: 'Go', 'data-id': '5' });
    expect(el.tagName).toBe('BUTTON');
    expect(el.className).toBe('btn');
    expect(el.textContent).toBe('Go');
    expect(el.getAttribute('data-id')).toBe('5');
  });

  test('create supports innerHTML, dataset, style, booleans and event handlers', () => {
    const handler = jest.fn();
    const el = create('div', {
      innerHTML: '<span>x</span>',
      dataset: { foo: 'bar' },
      style: { color: 'red' },
      disabled: true,
      hidden: false,
      nullable: null,
      onClick: handler
    });
    expect(el.innerHTML).toBe('<span>x</span>');
    expect(el.dataset.foo).toBe('bar');
    expect(el.style.color).toBe('red');
    expect(el.hasAttribute('disabled')).toBe(true);
    expect(el.hasAttribute('hidden')).toBe(false);
    expect(el.hasAttribute('nullable')).toBe(false);
    el.dispatchEvent(new window.Event('click'));
    expect(handler).toHaveBeenCalled();
  });

  test('create appends string and element children, skipping falsy ones', () => {
    const child = create('span', { textContent: 'child' });
    const el = create('div', {}, ['text', child, null, false]);
    expect(el.childNodes).toHaveLength(2);
    expect(el.textContent).toBe('textchild');
  });

  test('on attaches an event listener', () => {
    const el = document.createElement('div');
    const handler = jest.fn();
    on(el, 'click', handler);
    el.dispatchEvent(new window.Event('click'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('clearElement removes all children', () => {
    const el = document.createElement('div');
    el.innerHTML = '<span></span><span></span>';
    clearElement(el);
    expect(el.childNodes).toHaveLength(0);
  });

  test('showToast appends a toast and removes an existing one', (done) => {
    showToast('First message');
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    showToast('Second message', 'error');
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    const toast = document.querySelector('.toast');
    expect(toast.className).toContain('error');
    expect(toast.getAttribute('role')).toBe('alert');
    setTimeout(() => {
      done();
    }, 10);
  });

  test('ICONS exposes edit/trash/plus markup', () => {
    expect(ICONS.edit).toContain('data-icon="edit"');
    expect(ICONS.trash).toContain('data-icon="trash"');
    expect(ICONS.plus).toContain('data-icon="plus"');
  });
});
