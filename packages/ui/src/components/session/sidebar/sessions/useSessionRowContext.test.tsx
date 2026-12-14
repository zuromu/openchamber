import { describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '@/lib/i18n';
import { useProjectsStore } from '@/stores/useProjectsStore';
import type { Session } from '@/lib/opencode/model';
import type { SessionNode } from '../types';
import { useSessionRowContext } from './useSessionRowContext';
import { installHookTestDom } from '../test-utils/testDom';

const session: Session = {
  id: 'child',
  parentID: 'lead',
  projectID: 'project-b',
  title: 'Child',
  directory: '/project-b',
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 1, updated: 1 },
} as Session;

const childNode: SessionNode = { session, children: [], worktree: null };

const mountTooltipLabel = async (input: {
  projectId: string | null;
  sessionProjectId: string | null;
  sessionDirectory: string | null;
}) => {
  const dom = installHookTestDom();
  const originalProjects = useProjectsStore.getState();
  useProjectsStore.setState({
    projects: [
      { id: 'project-a', path: '/project-a' },
      { id: 'project-b', path: '/project-b' },
    ],
  });
  const root = createRoot(dom.container);
  let label: string | null = null;
  const Harness = () => {
    label = useSessionRowContext({
      node: childNode,
      projectId: input.projectId,
      secondaryMeta: null,
      renderContext: 'project',
      archivedBucket: false,
      isVSCode: true,
      sessionDirectory: input.sessionDirectory,
      sessionProjectId: input.sessionProjectId,
      projectRootDirectory: input.sessionProjectId === 'project-b' ? '/project-b' : null,
    }).tooltipProjectLabel;
    return null;
  };
  await act(async () => root.render(<I18nProvider><Harness /></I18nProvider>));
  return {
    label: () => label,
    cleanup: async () => {
      await act(async () => root.unmount());
      useProjectsStore.setState(originalProjects, true);
      dom.restore();
    },
  };
};

describe('useSessionRowContext tooltip project label', () => {
  test('a child session running in another project names its own project, not the row container', async () => {
    const mounted = await mountTooltipLabel({
      projectId: 'project-a',
      sessionProjectId: 'project-b',
      sessionDirectory: '/project-b',
    });
    try {
      expect(mounted.label()).toBe('project-b');
    } finally {
      await mounted.cleanup();
    }
  });

  test('a session in the container project keeps the container project label', async () => {
    const mounted = await mountTooltipLabel({
      projectId: 'project-a',
      sessionProjectId: 'project-a',
      sessionDirectory: '/project-a',
    });
    try {
      expect(mounted.label()).toBe('project-a');
    } finally {
      await mounted.cleanup();
    }
  });
});
