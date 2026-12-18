/**
 * Bloque "quiz": preguntas de opción múltiple, una a la vez. Al elegir una opción se bloquean las demás,
 * se marca la correcta (y la suya si falló), aparece la nota de la pregunta y el botón para seguir.
 * Al final muestra cuántas acertó, una frase según el puntaje y `doneText`, con un botón para jugar
 * otra vez. No se guarda nada: al reabrir el día empieza de nuevo.
 * Todo el texto entra por `h()` como texto.
 */
import { QUIZ_LETTERS } from '../content/block-schema';
import type { QuizQuestion } from '../content/types';
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';

const RIGHT = '¡Exacto!';
const WRONG = 'Casi… la respuesta era';
const NEXT = 'Siguiente pregunta';
const FINISH = 'Ver mi resultado';
const AGAIN = 'Jugar otra vez';

/** Frase del resultado según la proporción de aciertos. */
export function scoreLine(right: number, total: number): string {
  if (right === total) return '¡Me conoce de memoria!';
  if (right / total >= 0.5) return '¡Me conoce muy bien!';
  return 'Nos quedan muchos años para conocernos todavía más.';
}

/** Distingue entre varias copias del bloque en la misma página (editor + app, o dos renders). */
let renders = 0;

function usable(q: unknown): q is QuizQuestion {
  if (typeof q !== 'object' || q === null) return false;
  const { question, options, answer } = q as Partial<QuizQuestion>;
  return (
    typeof question === 'string' &&
    question.trim() !== '' &&
    Array.isArray(options) &&
    options.length >= 2 &&
    options.length <= QUIZ_LETTERS.length &&
    options.every((o) => typeof o === 'string' && o.trim() !== '') &&
    typeof answer === 'number' &&
    Number.isInteger(answer) &&
    answer >= 0 &&
    answer < options.length
  );
}

registerBlock('quiz', (block) => {
  const list = Array.isArray(block.questions) ? block.questions : [];
  if (list.length === 0) fail('El quiz necesita al menos una pregunta');
  if (!list.every(usable)) fail('Hay una pregunta del quiz incompleta');
  const prefix = `quiz-${++renders}`;

  let index = 0;
  let right = 0;

  const progress = h('p', { class: 'quiz__progress' });
  const stage = h('div', { class: 'quiz__stage', 'aria-live': 'polite' });
  const el = h(
    'section',
    { class: 'block block--quiz quiz' },
    block.title?.trim() ? h('h3', { class: 'quiz__title' }, block.title) : null,
    block.intro?.trim() ? h('p', { class: 'quiz__intro' }, block.intro) : null,
    progress,
    stage,
  );

  function showQuestion(): void {
    const q = list[index] as QuizQuestion;
    const qid = `${prefix}-q${index}`;
    const last = index === list.length - 1;
    el.removeAttribute('data-done');
    progress.hidden = false;
    progress.textContent = `Pregunta ${index + 1} de ${list.length}`;

    const feedback = h('div', { class: 'quiz__feedback' });
    feedback.hidden = true;
    const next = h('button', { type: 'button', class: 'btn quiz__next' }, last ? FINISH : NEXT);
    next.hidden = true;
    next.addEventListener('click', () => {
      index += 1;
      if (index < list.length) showQuestion();
      else showResult();
      stage.querySelector<HTMLElement>('button, [tabindex]')?.focus();
    });

    const buttons = q.options.map((text, i) =>
      h(
        'button',
        { type: 'button', class: 'quiz__opt', dataset: { option: String(i) } },
        h('span', { class: 'quiz__letter', 'aria-hidden': 'true' }, QUIZ_LETTERS[i] ?? ''),
        h('span', { class: 'quiz__text' }, text),
      ),
    );
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => {
        if (el.hasAttribute('data-answered')) return;
        el.setAttribute('data-answered', '');
        const ok = i === q.answer;
        if (ok) right += 1;
        buttons.forEach((b, j) => {
          b.disabled = true;
          if (j === q.answer) b.classList.add('is-correct');
          else if (j === i) b.classList.add('is-wrong');
        });
        feedback.replaceChildren(
          h(
            'p',
            { class: `quiz__verdict ${ok ? 'quiz__verdict--right' : 'quiz__verdict--wrong'}` },
            ok ? RIGHT : `${WRONG} «${q.options[q.answer] ?? ''}».`,
          ),
        );
        if (q.note?.trim()) feedback.append(h('p', { class: 'quiz__note' }, q.note));
        feedback.hidden = false;
        next.hidden = false;
        next.focus();
      });
    });

    el.removeAttribute('data-answered');
    stage.replaceChildren(
      h(
        'div',
        { class: 'quiz__card', role: 'group', 'aria-labelledby': qid },
        h('p', { class: 'quiz__question', id: qid }, q.question),
        h('div', { class: 'quiz__opts' }, ...buttons),
        feedback,
        next,
      ),
    );
  }

  function showResult(): void {
    el.setAttribute('data-done', '');
    progress.hidden = true;
    const again = h('button', { type: 'button', class: 'btn btn--ghost quiz__again' }, AGAIN);
    again.addEventListener('click', () => {
      index = 0;
      right = 0;
      showQuestion();
      stage.querySelector<HTMLButtonElement>('.quiz__opt')?.focus();
    });
    stage.replaceChildren(
      h(
        'div',
        { class: 'quiz__result', tabindex: '-1' },
        h('p', { class: 'quiz__score-label' }, 'Acertó'),
        h('p', { class: 'quiz__score foil-text' }, `${right} de ${list.length}`),
        h('p', { class: 'quiz__verdict-final' }, scoreLine(right, list.length)),
        block.doneText?.trim() ? h('p', { class: 'quiz__done' }, block.doneText) : null,
        again,
      ),
    );
  }

  showQuestion();
  return el;
});
