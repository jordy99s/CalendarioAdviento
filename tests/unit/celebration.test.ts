// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import { showCelebration } from '../../src/ui/celebration';
import { ui } from '../../src/ui/strings';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.className = '';
  delete document.documentElement.dataset.effects;
});

describe('celebración final', () => {
  it('con effects.particles en false no hay lluvia de corazones', () => {
    const config = baseConfig();
    config.effects.particles = false;
    void showCelebration(config);
    const dialog = document.querySelector('dialog.celebration')!;
    expect(dialog.textContent).toContain(config.messages.allOpened.title);
    expect(dialog.querySelector('.celebration__rain')).toBeNull();
    expect(dialog.querySelectorAll('.celebration__heart')).toHaveLength(0);
  });


  it('muestra el mensaje, la firma y un botón Cerrar que resuelve la promesa', async () => {
    const config = baseConfig();
    const done = showCelebration(config);
    const dialog = document.querySelector('dialog.celebration')!;
    expect(dialog.textContent).toContain(config.messages.allOpened.title);
    expect(dialog.textContent).toContain(config.messages.allOpened.message);
    expect(dialog.textContent).toContain(config.signature);
    expect(dialog.querySelectorAll('.celebration__heart').length).toBeGreaterThan(20);
    const close = [...dialog.querySelectorAll('button')].find((b) => b.textContent === ui.close)!;
    close.click();
    await done;
    expect(document.querySelector('dialog.celebration')).toBeNull();
  });

  it('con efectos apagados la lluvia queda reducida a corazones quietos', () => {
    document.documentElement.dataset.effects = 'off';
    void showCelebration(baseConfig());
    expect(document.querySelectorAll('.celebration__heart').length).toBeLessThanOrEqual(14);
  });

  it('Escape también la cierra', async () => {
    const done = showCelebration(baseConfig());
    document.querySelector('dialog.celebration')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await done;
    expect(document.querySelector('dialog.celebration')).toBeNull();
  });
});
