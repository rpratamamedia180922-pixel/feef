import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatefulButton } from '../src/components/ui/StatefulButton.tsx';

test('selected controls expose their state and a visible non-color indicator', () => {
  const markup = renderToStaticMarkup(
    createElement(StatefulButton, { type: 'button', selected: true }, 'POS Terminal'),
  );

  assert.match(markup, /aria-pressed="true"/);
  assert.match(markup, /class="feef-state-control/);
  assert.match(markup, /data-selection-indicator="true"/);
  assert.match(markup, /<svg[^>]*aria-hidden="true"/);
});

test('unselected controls expose a false pressed state without a selected indicator', () => {
  const markup = renderToStaticMarkup(
    createElement(StatefulButton, { type: 'button', selected: false }, 'Kitchen orders'),
  );

  assert.match(markup, /aria-pressed="false"/);
  assert.doesNotMatch(markup, /<svg/);
});
