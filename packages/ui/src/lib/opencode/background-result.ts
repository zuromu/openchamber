// external: https://github.com/anomalyco/opencode/blob/v2.4.1/packages/core/src/session/background-result.ts Since 2.4.0 every background report is one <background-result kind="..."> block; history from 2.3 keeps <subagent> and <shell> blocks.
const ENVELOPE = /^\s*<(background-result|subagent|shell)\b([^>]*)>\r?\n?([\s\S]*?)\r?\n?<\/\1>\s*$/i
const ENVELOPE_WITH_RAW_ATTRIBUTES = /^\s*<(background-result)\b(\s[^>]*?\bcommand="[\s\S]*?")>\r?\n([\s\S]*?)\r?\n?<\/\1>\s*$/i
const KIND = /\bkind="([^"]*)"/
const ATTRIBUTE = /([\w-]+)="([^"]*)"/g

export type BackgroundResultKind = "subagent" | "shell" | "codemode"

function matchEnvelope(text: string) {
  return text.match(ENVELOPE_WITH_RAW_ATTRIBUTES) ?? text.match(ENVELOPE)
}

export function unwrapBackgroundResult(text: string, kind: BackgroundResultKind): string | undefined {
  const match = matchEnvelope(text)
  if (!match) return undefined
  const [, tag, attributes, body] = match
  const name = tag.toLowerCase()
  const reported = name === "background-result" ? attributes.match(KIND)?.[1] : name
  return reported === kind ? body : undefined
}

/**
 * The kind and quoted attributes of a `<background-result>` envelope, for a
 * reader that has no metadata to go by: OpenCode's own synthetic messages
 * name the child, its state and the description in the tag. Only the 2.4
 * envelope carries them; the older `<subagent>`/`<shell>` blocks do not.
 */
export function readBackgroundResultEnvelope(
  text: string
): { kind: BackgroundResultKind; attributes: Record<string, string> } | undefined {
  const match = matchEnvelope(text)
  if (!match) return undefined
  const [, tag, rawAttributes] = match
  if (tag.toLowerCase() !== "background-result") return undefined
  const attributes: Record<string, string> = {}
  for (const [, name, value] of rawAttributes.matchAll(ATTRIBUTE)) attributes[name] = value
  const kind = attributes.kind
  if (kind !== "subagent" && kind !== "shell" && kind !== "codemode") return undefined
  return { kind, attributes }
}
