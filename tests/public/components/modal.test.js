/** @jest-environment jsdom */
global.icon = jest.fn((name) => `<svg data-icon="${name}"></svg>`);
const { $, $$, create, on, clearElement } = require('../../../public/js/utils/dom.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.clearElement = clearElement;
const Modal = require('../../../public/js/components/modal.js');

describe('Modal component', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="modal-root"></div>';
    Modal.previousFocus = null;
  });

  test('show renders a dialog with title and string content', () => {
    Modal.show('Título', '<p>Hola</p>');
    expect(document.querySelector('.modal-title').textContent).toBe('Título');
    expect(document.querySelector('.modal-body').innerHTML).toBe('<p>Hola</p>');
    expect(document.body.classList.contains('has-modal')).toBe(true);
  });

  test('show accepts an HTMLElement as content and a size/footer option', () => {
    const content = document.createElement('div');
    content.textContent = 'body content';
    const footer = document.createElement('div');
    footer.textContent = 'footer content';
    Modal.show('T', content, { size: 'lg', footer });
    expect(document.querySelector('.modal-dialog').className).toContain('modal-lg');
    expect(document.querySelector('.modal-body').textContent).toBe('body content');
    expect(document.querySelector('.modal-footer').textContent).toBe('footer content');
  });

  test('show accepts a string footer', () => {
    Modal.show('T', 'x', { footer: '<span>pie</span>' });
    expect(document.querySelector('.modal-footer').innerHTML).toBe('<span>pie</span>');
  });

  test('clicking the close button hides the modal', () => {
    Modal.show('T', 'x');
    document.querySelector('.modal-close').click();
    expect(document.querySelector('.modal-overlay')).toBeNull();
    expect(document.body.classList.contains('has-modal')).toBe(false);
  });

  test('clicking the overlay background hides the modal, but clicking inside does not', () => {
    Modal.show('T', 'x');
    const overlay = document.querySelector('.modal-overlay');
    document.querySelector('.modal-dialog').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('.modal-overlay')).not.toBeNull();
    overlay.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('.modal-overlay')).toBeNull();
  });

  test('Escape key hides the modal', () => {
    Modal.show('T', 'x');
    document.querySelector('.modal-dialog').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.modal-overlay')).toBeNull();
  });

  test('Tab keydown exits early when there is nothing focusable (jsdom has no layout)', () => {
    const content = document.createElement('div');
    content.innerHTML = '<input id="first"><button id="last">Ok</button>';
    Modal.show('T', content);
    const dialog = document.querySelector('.modal-dialog');
    const last = document.getElementById('last');
    last.focus();
    expect(() => dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))).not.toThrow();
    expect(document.activeElement).toBe(last);
  });

  test('hide restores focus to the previously focused element', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    Modal.show('T', 'x');
    Modal.hide();
    expect(document.activeElement).toBe(trigger);
  });
});
