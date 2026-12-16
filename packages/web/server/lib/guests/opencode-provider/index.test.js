import { afterEach, describe, expect, test } from 'bun:test';
import http from 'node:http';

import { GUEST_REQUEST_RESPONSE_MAX } from '@openchamber/sdk';

import { createGuestOpenCodeProvider } from './index.js';

const guest = {
  enabled: true,
  service: { provides: ['opencode'] },
  capabilityGrants: ['service', 'opencode'],
};

const listen = (handler) => new Promise((resolve) => {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1', () => resolve(server));
});

const stop = (server) => new Promise((resolve) => {
  server.closeAllConnections();
  server.close(() => resolve());
});

const opened = [];

const startProvider = async (upstreamUrl) => {
  const provider = createGuestOpenCodeProvider({
    currentGuest: async () => guest,
    buildOpenCodeUrl: (route) => new URL(route, upstreamUrl),
    getOpenCodeAuthHeaders: () => ({ authorization: 'Bearer upstream' }),
  });
  opened.push(provider);
  const { OPENCHAMBER_OPENCODE_URL } = await provider.environmentFor({ guestId: 'test-guest', token: 'test-token' });
  return OPENCHAMBER_OPENCODE_URL;
};

const get = (url) => fetch(`${url}/api/session?limit=500`, {
  headers: { authorization: 'Bearer test-token' },
});

afterEach(async () => {
  await Promise.all(opened.splice(0).map((provider) => provider.stop()));
});

describe('opencode role response limit', () => {
  test('relays a response under the limit unchanged', async () => {
    const upstream = await listen((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"sessions":[]}');
    });
    try {
      const url = await startProvider(`http://127.0.0.1:${upstream.address().port}/`);
      const answer = await get(url);
      expect(answer.status).toBe(200);
      expect(await answer.text()).toBe('{"sessions":[]}');
    } finally {
      await stop(upstream);
    }
  });

  test('answers a declared over-limit response with an error instead of a torn body', async () => {
    const body = `{"data":"${'x'.repeat(GUEST_REQUEST_RESPONSE_MAX)}"}`;
    const upstream = await listen((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
      response.end(body);
    });
    try {
      const url = await startProvider(`http://127.0.0.1:${upstream.address().port}/`);
      const answer = await get(url);
      expect(answer.status).toBe(502);
      expect(await answer.json()).toEqual({
        error: {
          code: 'RESPONSE_TOO_LARGE',
          message: 'The OpenCode response exceeds the transfer limit.',
        },
      });
    } finally {
      await stop(upstream);
    }
  });

  test('answers an undeclared over-limit response with an error instead of a torn body', async () => {
    const body = `{"data":"${'x'.repeat(GUEST_REQUEST_RESPONSE_MAX)}"}`;
    const upstream = await listen((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(body);
    });
    try {
      const url = await startProvider(`http://127.0.0.1:${upstream.address().port}/`);
      const answer = await get(url);
      expect(answer.status).toBe(502);
      expect(await answer.json()).toEqual({
        error: {
          code: 'RESPONSE_TOO_LARGE',
          message: 'The OpenCode response exceeds the transfer limit.',
        },
      });
    } finally {
      await stop(upstream);
    }
  });
});
