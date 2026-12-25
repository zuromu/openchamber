import { describe, expect, it } from 'vitest';
import { readMergeBypass } from './merge-bypass.js';

const eligible = {
  state: 'OPEN', isDraft: false, headRefOid: 'abc', mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED',
  viewerCanMergeAsAdmin: true, isInMergeQueue: false, mergeQueue: null,
};
const run = (name, conclusion, fields = {}) => ({
  __typename: 'CheckRun', databaseId: 1, name, status: conclusion ? 'COMPLETED' : 'IN_PROGRESS', conclusion, startedAt: '2026-12-24T10:00:00Z',
  checkSuite: { app: { databaseId: 5 } }, isRequired: true, ...fields,
});
const rules = ({ contexts = [], more = false, baseRef = {}, ...fields } = {}) => ({
  reviewDecision: null, latestOpinionatedReviews: { nodes: [] }, reviewThreads: { nodes: [] },
  baseRef: { refUpdateRule: null, rules: { nodes: [] }, ...baseRef },
  headCommit: { nodes: [{ commit: { statusCheckRollup: { contexts: { pageInfo: { hasNextPage: more }, nodes: contexts } } } }] },
  ...fields,
});
const read = (pull, holds = rules()) => readMergeBypass({
  owner: 'acme', repo: 'app', number: 7,
  octokit: { graphql: async (query) => {
    const answer = query.includes('MergeBypassHolds') ? holds : pull;
    if (answer instanceof Error) throw answer;
    return { repository: { pullRequest: answer } };
  } },
});
const readPages = (holdsFor) => {
  const calls = [];
  const result = readMergeBypass({
    owner: 'acme', repo: 'app', number: 7,
    octokit: { graphql: async (query, variables) => {
      if (!query.includes('MergeBypassHolds')) return { repository: { pullRequest: eligible } };
      calls.push(variables);
      return { repository: { pullRequest: holdsFor(calls.length, variables) } };
    } },
  });
  return { calls, result };
};

describe('readMergeBypass', () => {
  it.each([
    ['a viewer GitHub does not let bypass', { viewerCanMergeAsAdmin: false }],
    ['a draft', { isDraft: true }],
    ['a closed pull request', { state: 'CLOSED' }],
    ['conflicts', { mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }],
    ['a state GitHub has not worked out', { mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }],
    ['a pull request that merges normally', { mergeStateStatus: 'CLEAN' }],
    ['a failing check no rule requires', { mergeStateStatus: 'UNSTABLE' }],
    ['a pull request already in the queue', { isInMergeQueue: true, mergeQueue: { id: 'Q' } }],
  ])('offers nothing for %s', async (_name, fields) => {
    expect(await read({ ...eligible, ...fields })).toBeNull();
  });

  it('fails instead of guessing when GitHub does not answer the permission', async () => {
    await expect(read({ ...eligible, viewerCanMergeAsAdmin: undefined })).rejects.toThrow();
    await expect(read(new Error('timeout'))).rejects.toThrow('timeout');
  });

  it('names a queue that would take a pull request ready to merge', async () => {
    expect(await read({ ...eligible, mergeStateStatus: 'CLEAN', mergeQueue: { id: 'Q' } })).toEqual({ headSha: 'abc', holds: [{ kind: 'queue' }] });
  });

  it('names what classic protection still waits for', async () => {
    const holds = rules({
      reviewDecision: 'REVIEW_REQUIRED',
      reviewThreads: { nodes: [{ isResolved: true }, { isResolved: false }] },
      contexts: [
        run('build', 'FAILURE'), run('build', 'SUCCESS', { databaseId: 2, startedAt: '2026-12-24T11:00:00Z' }),
        run('test', null), run('lint', 'FAILURE', { isRequired: false }),
      ],
      baseRef: { refUpdateRule: { requiredApprovingReviewCount: 1, requiredStatusCheckContexts: ['build', 'test', 'deploy'], requiresConversationResolution: true } },
    });
    expect((await read({ ...eligible, mergeStateStatus: 'BEHIND' }, holds)).holds).toEqual([
      { kind: 'review' }, { kind: 'checks', names: ['test', 'deploy'] }, { kind: 'conversations' }, { kind: 'behind' },
    ]);
  });

  it('counts approvals itself when a ruleset leaves the review decision empty', async () => {
    const baseRef = { rules: { nodes: [{ parameters: { __typename: 'PullRequestParameters', requiredApprovingReviewCount: 1, requiredReviewThreadResolution: true } }, { parameters: null }] } };
    expect((await read(eligible, rules({ baseRef }))).holds).toEqual([{ kind: 'review' }]);
    expect((await read(eligible, rules({ baseRef, latestOpinionatedReviews: { nodes: [{ state: 'CHANGES_REQUESTED' }] } }))).holds).toEqual([{ kind: 'changes_requested' }]);
    expect((await read(eligible, rules({ baseRef, latestOpinionatedReviews: { nodes: [{ state: 'APPROVED' }] } }))).holds).toEqual([{ kind: 'unknown' }]);
  });

  it('says the rule is unknown when the rules cannot be read, and does not call unread checks missing', async () => {
    expect((await read(eligible, new Error('no access'))).holds).toEqual([{ kind: 'unknown' }]);
    const baseRef = { rules: { nodes: [{ parameters: { requiredStatusChecks: [{ context: 'deploy' }] } }] } };
    expect((await read(eligible, rules({ baseRef, more: true, contexts: [run('build', 'SUCCESS')] }))).holds).toEqual([{ kind: 'unknown' }]);
  });

  it('reads every page of reviews, rules, threads and checks before naming holds', async () => {
    const holds = (first) => ({
      reviewDecision: null,
      latestOpinionatedReviews: first
        ? { pageInfo: { hasNextPage: true, endCursor: 'reviews-1' }, nodes: [{ state: 'COMMENTED' }] }
        : { pageInfo: { hasNextPage: false, endCursor: 'reviews-2' }, nodes: [{ state: 'CHANGES_REQUESTED' }] },
      reviewThreads: first
        ? { pageInfo: { hasNextPage: true, endCursor: 'threads-1' }, nodes: [{ isResolved: true }] }
        : { pageInfo: { hasNextPage: false, endCursor: 'threads-2' }, nodes: [{ isResolved: false }] },
      baseRef: {
        refUpdateRule: null,
        rules: first
          ? {
            pageInfo: { hasNextPage: true, endCursor: 'rules-1' },
            nodes: [{ parameters: { __typename: 'PullRequestParameters', requiredApprovingReviewCount: 1, requiredReviewThreadResolution: true } }],
          }
          : {
            pageInfo: { hasNextPage: false, endCursor: 'rules-2' },
            nodes: [{ parameters: { __typename: 'RequiredStatusChecksParameters', requiredStatusChecks: [{ context: 'deploy' }] } }],
          },
      },
      headCommit: {
        nodes: [{
          commit: {
            statusCheckRollup: {
              contexts: first
                ? { pageInfo: { hasNextPage: true, endCursor: 'contexts-1' }, nodes: [run('build', 'SUCCESS')] }
                : { pageInfo: { hasNextPage: false, endCursor: 'contexts-2' }, nodes: [run('deploy', 'FAILURE')] },
            },
          },
        }],
      },
    });
    const { calls, result } = readPages((count) => holds(count === 1));
    expect(await result).toEqual({
      headSha: 'abc',
      holds: [{ kind: 'changes_requested' }, { kind: 'checks', names: ['deploy'] }, { kind: 'conversations' }],
    });
    expect(calls).toEqual([
      { owner: 'acme', repo: 'app', number: 7, reviewsCursor: null, threadsCursor: null, rulesCursor: null, contextsCursor: null },
      { owner: 'acme', repo: 'app', number: 7, reviewsCursor: 'reviews-1', threadsCursor: 'threads-1', rulesCursor: 'rules-1', contextsCursor: 'contexts-1' },
    ]);
  });

  it('names a required check missing from every page once the last check page is read', async () => {
    const page = (contextsPageInfo, contexts) => rules({
      baseRef: { refUpdateRule: { requiredApprovingReviewCount: 0, requiredStatusCheckContexts: ['build', 'deploy'], requiresConversationResolution: false } },
      headCommit: { nodes: [{ commit: { statusCheckRollup: { contexts: { pageInfo: contextsPageInfo, nodes: contexts } } } }] },
    });
    const { calls, result } = readPages((count) => count === 1
      ? page({ hasNextPage: true, endCursor: 'c1' }, [run('build', 'SUCCESS')])
      : page({ hasNextPage: false, endCursor: 'c2' }, [run('lint', 'SUCCESS')]));
    expect((await result).holds).toEqual([{ kind: 'checks', names: ['deploy'] }]);
    expect(calls[1].contextsCursor).toBe('c1');
  });

  it('says the list is incomplete when GitHub reports another page without a cursor', async () => {
    const first = rules({
      baseRef: { rules: { nodes: [{ parameters: { requiredStatusChecks: [{ context: 'deploy' }] } }] } },
      headCommit: { nodes: [{ commit: { statusCheckRollup: { contexts: { pageInfo: { hasNextPage: true }, nodes: [run('build', 'SUCCESS')] } } } }] },
    });
    const { calls, result } = readPages(() => first);
    expect((await result).holds).toEqual([{ kind: 'unknown' }]);
    expect(calls).toHaveLength(1);
  });
});
