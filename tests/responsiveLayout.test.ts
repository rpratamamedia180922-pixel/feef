import assert from 'node:assert/strict';
import test from 'node:test';
import { isMobileNavigationViewport } from '../src/lib/responsiveLayout.ts';

test('navigation uses the drawer below the desktop breakpoint, including 752px', () => {
  for (const width of [320, 360, 752, 1023]) {
    assert.equal(isMobileNavigationViewport(width), true, `${width}px should use the navigation drawer`);
  }

  for (const width of [1024, 1280]) {
    assert.equal(isMobileNavigationViewport(width), false, `${width}px should use the desktop sidebar`);
  }
});
