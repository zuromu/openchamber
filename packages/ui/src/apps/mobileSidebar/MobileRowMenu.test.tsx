import { afterEach, beforeEach, expect, test } from 'bun:test';
import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { useMobileRowMenuStore } from './mobileRowMenuState';

let mobile: typeof import('./MobileRowMenu');
let dom: Window;
let root: Root;
const globals = new Map<string, PropertyDescriptor | undefined>();

beforeEach(async () => {
  useMobileRowMenuStore.setState({ openKey: null });
  dom = new Window({ url: 'http://localhost' });
  const values = {
    window: dom, document: dom.document, navigator: dom.navigator,
    Node: dom.Node, Element: dom.Element, HTMLElement: dom.HTMLElement,
    HTMLInputElement: dom.HTMLInputElement, HTMLButtonElement: dom.HTMLButtonElement,
    Event: dom.Event, MouseEvent: dom.MouseEvent, PointerEvent: dom.PointerEvent,
    KeyboardEvent: dom.KeyboardEvent, FocusEvent: dom.FocusEvent,
    DOMRect: dom.DOMRect, getComputedStyle: dom.getComputedStyle.bind(dom), ResizeObserver: dom.ResizeObserver,
    requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
    cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom), IS_REACT_ACT_ENVIRONMENT: true,
    setTimeout: dom.setTimeout.bind(dom), clearTimeout: dom.clearTimeout.bind(dom),
  };
  for (const [name, value] of Object.entries(values)) {
    globals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  mobile = await import('./MobileRowMenu');
  const host = document.createElement('div');
  document.body.append(host);
  const { createRoot } = await import('react-dom/client');
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  globals.clear();
  await dom.happyDOM.abort();
  dom.close();
});

const openMenu = async (trigger: Element) => {
  await act(async () => {
    trigger.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
  });
  await act(async () => {});
};

test('opening one row menu closes the menu of another row', async () => {
  const { MobileRowMenu } = mobile;
  await act(async () => root.render(
    <>
      <MobileRowMenu menu={<div data-test="menu-a">A</div>}><button type="button">row a</button></MobileRowMenu>
      <MobileRowMenu menu={<div data-test="menu-b">B</div>}><button type="button">row b</button></MobileRowMenu>
    </>,
  ));
  const triggers = document.querySelectorAll('button');
  await openMenu(triggers[0]);
  expect(document.querySelector('[data-test="menu-a"]')).not.toBeNull();
  await openMenu(triggers[1]);
  expect(document.querySelector('[data-test="menu-b"]')).not.toBeNull();
  expect(document.querySelector('[data-test="menu-a"]')).toBeNull();
});
