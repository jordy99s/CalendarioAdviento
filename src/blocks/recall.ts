/**
 * Bloque "recordar una respuesta": trae la pregunta de otro día y un texto según lo que ella respondió
 * (Sí, No, o nada si no la contestó o abrió el calendario en otro teléfono). Solo lee: nunca cambia la
 * respuesta guardada. Todo el texto entra por `h()` como texto.
 */
import { DEFAULT_ANSWER_ID, isAnswerId } from '../content/answer-id';
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';
import { art } from './question';
import { SPRIG, VIEWBOX } from './question-art';

const DEFAULT_EYEBROW = '¿Se acuerda de esta pregunta?';
/** Sirve sin saber qué respondió. */
const DEFAULT_EMPTY = 'Hoy se la vuelvo a hacer, mi amor.';
const ANSWERED_YES = 'Usted me dijo que sí';

registerBlock('recall', (block, ctx) => {
  if (typeof block.question !== 'string' || block.question.trim() === '') fail('Falta la pregunta que se recuerda');
  const day = Number(block.fromDay);
  if (!Number.isInteger(day) || day < 1) fail('Día de la pregunta no válido');
  const id = block.id || DEFAULT_ANSWER_ID;
  if (!isAnswerId(id)) fail('Identificador de pregunta no válido');

  // En la vista previa del editor no hay respuestas: se muestra la versión del Sí.
  const answer = ctx.answerOf ? ctx.answerOf(day, id) : 'yes';
  const empty = block.emptyText?.trim() || DEFAULT_EMPTY;
  // Sin texto para el No se usa el neutro: nunca se le agradece un Sí que no dio.
  const reply = answer === 'yes' ? block.yesText : answer === 'no' ? block.noText?.trim() || empty : empty;

  return h(
    'section',
    { class: 'block block--recall ask recall', dataset: { answer: answer ?? 'none' } },
    h('span', { class: 'ask__sprig', 'aria-hidden': 'true' }, art(SPRIG, VIEWBOX.sprig)),
    h('p', { class: 'hand ask__eyebrow' }, block.eyebrow?.trim() || DEFAULT_EYEBROW),
    h('p', { class: 'recall__q' }, `«${block.question.trim()}»`),
    answer === 'yes' ? h('p', { class: 'recall__answer' }, h('span', { 'aria-hidden': 'true' }, '♥ '), ANSWERED_YES) : null,
    h('p', { class: 'recall__reply' }, reply),
  );
});
