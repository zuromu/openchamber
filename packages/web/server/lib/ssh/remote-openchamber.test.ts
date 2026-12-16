import { describe, expect, it } from 'vitest';
import { REMOTE_USER_PREFIX, startRemoteOpenChamber } from './remote-openchamber.js';

const captureRun = () => {
  const scripts: string[] = [];
  const run = async (script: string) => {
    scripts.push(script);
    return '4321';
  };
  return { run, scripts };
};

const start = async (binPath: string) => {
  const { run, scripts } = captureRun();
  await startRemoteOpenChamber(
    run,
    { binPath, port: 4321, bindHost: '127.0.0.1', password: null },
    { resolveTool: async () => null, hasBundledOpenCode: async () => true },
  );
  expect(scripts).toHaveLength(1);
  return scripts[0];
};

describe('startRemoteOpenChamber', () => {
  it('points npm at the installer prefix when the running copy was installed there', async () => {
    const script = await start('/home/user/.openchamber/npm-global/bin/openchamber');

    expect(script).toContain(`npm_config_prefix="${REMOTE_USER_PREFIX}"`);
  });

  it('leaves npm alone for a running copy outside the installer prefix', async () => {
    const script = await start('/usr/local/bin/openchamber');

    expect(script).not.toContain('npm_config_prefix');
  });
});
