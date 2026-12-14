import { afterAll, expect, mock, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import * as composerAddress from '@/hooks/useComposerAddress';
import * as effectiveDirectory from '@/hooks/useEffectiveDirectory';
import { I18nProvider } from '@/lib/i18n';

// The menu only needs these for the draft target; the selection handling is
// what this file exercises.
mock.module('@/hooks/useEffectiveDirectory', () => ({ ...effectiveDirectory, useEffectiveDirectory: () => '/tmp' }));
mock.module('@/hooks/useComposerAddress', () => ({ ...composerAddress, useComposerDraftTarget: () => null }));

const { FilePreviewCommentMenu } = await import('./FilePreviewCommentMenu');

const browser = new Window();
Object.assign(globalThis, {
  window: browser,
  document: browser.document,
  navigator: browser.navigator,
  HTMLElement: browser.HTMLElement,
  Element: browser.Element,
  Node: browser.Node,
  Range: browser.Range,
  MutationObserver: browser.MutationObserver,
  ResizeObserver: browser.ResizeObserver,
  requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
  cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser),
  getComputedStyle: browser.getComputedStyle.bind(browser),
  localStorage: browser.localStorage,
  IS_REACT_ACT_ENVIRONMENT: true,
});
afterAll(() => browser.happyDOM.close());

const mount = async () => {
  document.body.innerHTML = '';
  const outer = document.createElement('div');
  const container = document.createElement('div');
  container.innerHTML = '<p id="first">First paragraph</p><p id="last">Last paragraph</p>';
  outer.append(container);
  const after = document.createElement('div');
  after.textContent = 'Outside';
  outer.append(after);
  document.body.append(outer);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      <I18nProvider>
        <FilePreviewCommentMenu
          containerRef={{ current: container }}
          filePath="note.md"
          fileContent={'First paragraph\nLast paragraph'}
        />
      </I18nProvider>,
    );
  });
  const select = async (range: Range) => {
    await act(async () => {
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new browser.Event('selectionchange'));
    });
  };
  return { container, outer, after, root, select };
};

const menuShown = () => (document.body.textContent ?? '').includes('Comment');

test('keeps the menu for a selection wholly inside the preview', async () => {
  const { container, outer, root, select } = await mount();
  try {
    const first = document.getElementById('first')!.firstChild!;
    const last = document.getElementById('last')!;
    const range = document.createRange();
    range.setStart(first, 2);
    range.setEnd(last, 0);
    await select(range);
    expect(container.contains(range.commonAncestorContainer)).toBe(true);
    expect(menuShown()).toBe(true);
  } finally {
    await act(async () => root.unmount());
    outer.remove();
  }
});

test('keeps the menu when a triple-click ends the range at the preview boundary', async () => {
  const { outer, after, root, select } = await mount();
  try {
    const last = document.getElementById('last')!.firstChild!;
    const range = document.createRange();
    range.setStart(last, 0);
    range.setEnd(outer, Array.prototype.indexOf.call(outer.childNodes, after));
    await select(range);
    expect(menuShown()).toBe(true);
  } finally {
    await act(async () => root.unmount());
    outer.remove();
  }
});

test('hides the menu for a selection outside the preview', async () => {
  const { outer, after, root, select } = await mount();
  try {
    const range = document.createRange();
    range.selectNodeContents(after);
    await select(range);
    expect(menuShown()).toBe(false);
  } finally {
    await act(async () => root.unmount());
    outer.remove();
  }
});
