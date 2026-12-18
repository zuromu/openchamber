import { getMarkdownSelectionText, serializeRenderedMarkdown } from '../markdown/selectionMarkdown';
import { cloneSelectionAncestor, cloneSelectionContent } from '../markdown/selectionRange';
import { normalizeLineBreaks, trimSelectionValue } from './selectionText';
import { resolveShadowSelectionRange } from './shadowSelection';

export { trimSelectionValue } from './selectionText';

const isElement = (node: Node | null): node is Element => node?.nodeType === 1;

export const formatCodeSelectionMarkdown = (code: string, language = ''): string => {
  const normalizedCode = normalizeLineBreaks(code).replace(/\n$/, '');
  const longestBacktickRun = Math.max(0, ...Array.from(normalizedCode.matchAll(/`+/g), (match) => match[0].length));
  const fence = '`'.repeat(Math.max(3, longestBacktickRun + 1));
  return `${fence}${language}\n${normalizedCode}\n${fence}`;
};

export const rangeToMarkdown = (range: Range, plainText: string): string => {
  // A selection inside a shadow root reaches the document as a collapsed
  // range over the host, so serialize the range the shadow root reports.
  const sourceRange = resolveShadowSelectionRange(range, plainText) ?? range;
  const markdown = getMarkdownSelectionText(sourceRange);
  if (markdown !== null) return markdown;
  const fragment = cloneSelectionContent(sourceRange);
  const start = isElement(sourceRange.startContainer) ? sourceRange.startContainer : sourceRange.startContainer.parentElement;
  const card = start?.closest('[data-streamdown="code-block"]') ?? start?.closest('pre');
  if (card?.contains(sourceRange.endContainer)) {
    let current: Node | null = sourceRange.commonAncestorContainer;
    if (current.nodeType === 3) current = current.parentNode;
    while (isElement(current)) {
      const shell = cloneSelectionAncestor(sourceRange, current);
      shell.appendChild(fragment);
      fragment.replaceChildren(shell);
      if (current === card) break;
      current = current.parentNode;
    }
  }
  return serializeRenderedMarkdown(fragment) || trimSelectionValue(plainText);
};

export const wrapMarkdownSelectionForChat = (markdown: string): string => {
  const longestBacktickRun = Math.max(0, ...Array.from(markdown.matchAll(/`+/g), (match) => match[0].length));
  const fence = '`'.repeat(Math.max(3, longestBacktickRun + 1));
  return `${fence}md\n${markdown}\n${fence}`;
};
