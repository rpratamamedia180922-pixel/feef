import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PosLoadingState } from '../src/views/pos/PosLoadingState.tsx';

test('POS loading skeleton announces status and marks its region busy', () => {
  const markup = renderToStaticMarkup(
    createElement(PosLoadingState),
  );

  assert.match(markup, /role="status"/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /Loading point of sale/);
});
