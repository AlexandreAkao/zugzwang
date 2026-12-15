import { afterEach, expect, it } from 'vitest';
import { ownsKeys } from './ownsKeys.ts';

afterEach(() => document.body.replaceChildren());

/** Appends `html` to the body and returns the element marked `data-target`. */
function target(html: string): Element {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.querySelector('[data-target]')!;
}

it('only composite controls own the arrows', () => {
  for (const html of [
    '<input data-target>',
    '<select data-target></select>',
    '<textarea data-target></textarea>',
    '<div role="tablist"><button role="tab" data-target>A</button></div>',
    '<div role="radiogroup"><button role="radio" data-target>A</button></div>',
    '<dialog open><button data-target>Ok</button></dialog>',
  ]) {
    expect(ownsKeys(target(html)), html).toBe(true);
    document.body.replaceChildren();
  }
  for (const html of ['<button data-target>Ok</button>', '<div role="slider" tabindex="0" data-target></div>']) {
    expect(ownsKeys(target(html)), html).toBe(false);
    document.body.replaceChildren();
  }
  expect(ownsKeys(document.body)).toBe(false);
  expect(ownsKeys(null)).toBe(false);
});
