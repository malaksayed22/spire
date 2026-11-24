import type { SyntaxKind } from '@/theme/tokens';

export type CodeLanguage = 'json' | 'xml' | 'auto';
export type CodeToken = { text: string; kind: SyntaxKind | null };

const JSON_PATTERN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;
const JSON_PUNCTUATION = /^[{}\[\],:]$/;
const XML_PATTERN = /<\/?[\w:.-]+|\/?>|[\w:.-]+(?==)|"[^"]*"|=/g;

const detect = (code: string): 'json' | 'xml' => (code.trimStart().startsWith('<') ? 'xml' : 'json');

const push = (tokens: CodeToken[], text: string, kind: SyntaxKind | null): void => {
  if (text.length > 0) tokens.push({ text, kind });
};

const tokenizeJson = (code: string): CodeToken[] => {
  const tokens: CodeToken[] = [];
  let cursor = 0;
  for (const match of code.matchAll(JSON_PATTERN)) {
    const start = match.index ?? 0;
    push(tokens, code.slice(cursor, start), null);
    const [whole, quoted, colon, literal] = match;
    if (quoted !== undefined) {
      push(tokens, quoted, colon ? 'key' : 'string');
      push(tokens, colon ?? '', 'punctuation');
    } else if (literal !== undefined) push(tokens, whole, 'literal');
    else if (JSON_PUNCTUATION.test(whole)) push(tokens, whole, 'punctuation');
    else push(tokens, whole, 'number');
    cursor = start + whole.length;
  }
  push(tokens, code.slice(cursor), null);
  return tokens;
};

const tokenizeXml = (code: string): CodeToken[] => {
  const tokens: CodeToken[] = [];
  let cursor = 0;
  for (const match of code.matchAll(XML_PATTERN)) {
    const start = match.index ?? 0;
    const whole = match[0];
    push(tokens, code.slice(cursor, start), null);
    if (whole.startsWith('<') || whole.endsWith('>')) push(tokens, whole, 'tag');
    else if (whole.startsWith('"')) push(tokens, whole, 'string');
    else if (whole === '=') push(tokens, whole, 'punctuation');
    else push(tokens, whole, 'attribute');
    cursor = start + whole.length;
  }
  push(tokens, code.slice(cursor), null);
  return tokens;
};

/** Splits code into coloured runs. Never throws, and always re-joins to the exact input text. */
export const tokenizeCode = (code: string, language: CodeLanguage = 'auto'): CodeToken[] => {
  const resolved = language === 'auto' ? detect(code) : language;
  return resolved === 'xml' ? tokenizeXml(code) : tokenizeJson(code);
};
