// external: https://github.com/anomalyco/opencode/blob/v2.4.1/packages/core/src/session/background-result.ts Since 2.4.0 every background report is one <background-result kind="..."> block; history from 2.3 keeps <subagent> and <shell> blocks.
const ENVELOPE = /^\s*<(background-result|subagent|shell)\b([^>]*)>\r?\n?([\s\S]*?)\r?\n?<\/\1>\s*$/i
const ENVELOPE_WITH_RAW_ATTRIBUTES = /^\s*<(background-result)\b(\s[^>]*?\bcommand="[\s\S]*?")>\r?\n([\s\S]*?)\r?\n?<\/\1>\s*$/i
const ATTRIBUTE = /([A-Za-z][\w-]*)="([^"]*)"/g

export type BackgroundResultKind = "subagent" | "shell" | "codemode"

export type BackgroundResultAttributes = Record<string, string>

export type BackgroundResultEnvelope = {
  kind?: string
  native: boolean
  attributes: BackgroundResultAttributes
  body: string
}

const readAttributes = (source: string) => {
  const attributes: BackgroundResultAttributes = {}
  for (const match of source.matchAll(ATTRIBUTE)) attributes[match[1]] = match[2]
  return attributes
}

export function readBackgroundResultEnvelope(text: string): BackgroundResultEnvelope | undefined {
  const match = text.match(ENVELOPE_WITH_RAW_ATTRIBUTES) ?? text.match(ENVELOPE)
  if (!match) return undefined
  const [, tag, source, body] = match
  const name = tag.toLowerCase()
  const attributes = readAttributes(source)
  const native = name === "background-result"
  return { kind: native ? attributes.kind : name, native, attributes, body }
}

export function unwrapBackgroundResult(text: string, kind: BackgroundResultKind): string | undefined {
  const envelope = readBackgroundResultEnvelope(text)
  return envelope?.kind === kind ? envelope.body : undefined
}
