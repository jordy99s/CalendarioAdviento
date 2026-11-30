// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { clear, h, html } from '../../src/ui/dom';

describe('h()', () => {
  it('trata las strings como texto, nunca como HTML', () => {
    const p = h('p', {}, '<b>x</b>');
    expect(p.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt;');
    expect(p.querySelector('b')).toBeNull();
  });

  it('llama al manejador de on.click', () => {
    const click = vi.fn();
    const b = h('button', { on: { click } }, 'Ok');
    b.click();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('aplica class, dataset y atributos', () => {
    const el = h('div', { class: 'a b', dataset: { day: '3' }, id: 'x', 'aria-label': 'Hola', hidden: true, disabled: false });
    expect(el.className).toBe('a b');
    expect(el.dataset.day).toBe('3');
    expect(el.id).toBe('x');
    expect(el.getAttribute('aria-label')).toBe('Hola');
    expect(el.hasAttribute('hidden')).toBe(true);
    expect(el.hasAttribute('disabled')).toBe(false);
  });

  it('nunca acepta innerHTML ni outerHTML ni atributos on*', () => {
    const el = h('div', { innerHTML: '<i>x</i>', outerHTML: '<i>y</i>', onclick: 'alert(1)' } as never);
    expect(el.querySelector('i')).toBeNull();
    expect(el.innerHTML).toBe('');
    expect(el.hasAttribute('onclick')).toBe(false);
  });

  it('añade hijos nodo y descarta null/undefined/false', () => {
    const child = h('span', {}, 'hijo');
    const el = h('div', {}, child, null, undefined, false, 'texto');
    expect(el.childNodes).toHaveLength(2);
    expect(el.firstChild).toBe(child);
    expect(el.textContent).toBe('hijotexto');
  });

  it('funciona sin props', () => {
    expect(h('hr').tagName).toBe('HR');
  });
});

describe('clear()', () => {
  it('vacía el elemento', () => {
    const el = h('div', {}, h('b', {}, 'a'), 'b');
    clear(el);
    expect(el.childNodes).toHaveLength(0);
  });
});

describe('html()', () => {
  it('construye un DocumentFragment con el marcado', () => {
    const frag = html('<p>Hola <em>amor</em></p>');
    expect(frag.nodeType).toBe(11);
    expect(frag.querySelector('em')?.textContent).toBe('amor');
  });
});
