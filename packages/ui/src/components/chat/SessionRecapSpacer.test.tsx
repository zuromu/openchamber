import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';

mock.module('@/hooks/useSessionAssist', () => ({
  useSessionAssistState: () => ({
    assist: null,
    visibleRecap: 'A recap that is longer than the two lines shown in the chat, so the rest can only be read by opening it',
    suggestion: null,
    sessionKnown: true,
  }),
}));

mock.module('@/lib/i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

const { SessionRecapNote } = await import('./SessionRecapSpacer');

let win: Window;
let root: Root;
let host: HTMLElement;

beforeEach(() => {
  win = new Window({ url: 'http://localhost/' });
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    navigator: win.navigator,
    Node: win.Node,
    Element: win.Element,
    HTMLElement: win.HTMLElement,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  win.close();
});

test('a clamped recap opens to its full text when clicked', () => {
  act(() => root.render(<SessionRecapNote sessionId="ses_1" isMobile={false} />));

  const button = host.querySelector('button');
  expect(button).not.toBeNull();
  expect(button?.getAttribute('aria-expanded')).toBe('false');
  expect(host.querySelector('.line-clamp-2')).not.toBeNull();

  act(() => {
    button!.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });

  expect(button?.getAttribute('aria-expanded')).toBe('true');
  expect(host.querySelector('.line-clamp-2')).toBeNull();
});

test('the mobile recap clamps to three lines until it is opened', () => {
  act(() => root.render(<SessionRecapNote sessionId="ses_1" isMobile />));

  expect(host.querySelector('.line-clamp-3')).not.toBeNull();
  act(() => {
    host.querySelector('button')!.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });
  expect(host.querySelector('.line-clamp-3')).toBeNull();
});
