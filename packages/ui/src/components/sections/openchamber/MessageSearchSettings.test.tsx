import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import type { Root } from 'react-dom/client';

import { I18nProvider } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';

const readyStatus = {
  state: 'on' as const,
  sizeBytes: 129_000_000,
  index: {
    backfill: { state: 'done' as const, total: 0, done: 0 },
    sessions: 361,
    messages: 60362,
  },
};

mock.module('@/lib/messageSearch', () => ({
  readMessageSearchStatus: async () => readyStatus,
  deleteMessageSearchIndex: async () => readyStatus,
}));

const { MessageSearchSettings } = await import('./MessageSearchSettings');

describe('MessageSearchSettings', () => {
  let windowInstance: Window;
  let host: HTMLDivElement;
  let root: Root;
  let initialMessageSearchEnabled: boolean;
  let globalDescriptors: Map<string, PropertyDescriptor | undefined>;

  const globalNames = ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'ResizeObserver', 'localStorage', 'sessionStorage', 'navigator', 'IS_REACT_ACT_ENVIRONMENT'];

  beforeEach(async () => {
    windowInstance = new Window({ url: 'http://localhost' });
    initialMessageSearchEnabled = useUIStore.getState().messageSearchEnabled;
    useUIStore.setState({ messageSearchEnabled: true });
    globalDescriptors = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    Object.assign(globalThis, {
      window: windowInstance,
      document: windowInstance.document,
      HTMLElement: windowInstance.HTMLElement,
      Element: windowInstance.Element,
      Node: windowInstance.Node,
      Event: windowInstance.Event,
      ResizeObserver: windowInstance.ResizeObserver,
      localStorage: windowInstance.localStorage,
      sessionStorage: windowInstance.sessionStorage,
      navigator: windowInstance.navigator,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    host = document.createElement('div');
    document.body.append(host);
    const { createRoot } = await import('react-dom/client');
    root = createRoot(host);
  });

  afterEach(async () => {
    try {
      await act(async () => root.unmount());
    } finally {
      useUIStore.setState({ messageSearchEnabled: initialMessageSearchEnabled });
      windowInstance.close();
      for (const [name, descriptor] of globalDescriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  test('the index status groups the message count so it cannot read as a size', async () => {
    await act(async () => root.render(
      <I18nProvider>
        <MessageSearchSettings />
      </I18nProvider>,
    ));
    await act(async () => { await Promise.resolve(); });

    expect(host.textContent).toContain('messages: 60,362');
    expect(host.textContent).not.toContain('messages: 60362');
  });
});
