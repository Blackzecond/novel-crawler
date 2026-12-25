import { parseHTML } from 'linkedom';
import { escapeReaderText } from './readerIntegrity.mjs';

function normalizeParagraphText(text) {
  return String(text ?? '').replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

function splitParagraphBreaks(text) {
  const normalized = normalizeParagraphText(text);
  if (!normalized) return [];
  // Blank lines are paragraph boundaries even when Readability wrapped the
  // chapter in a single <p>. Single newlines inside a paragraph become spaces.
  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n+/g, ' ').replace(/ {2,}/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0);
}

function paragraphsFromNewlineText(rawHtml) {
  const source = String(rawHtml).replace(/\r\n?/g, '\n');
  const { document } = parseHTML(`<div>${source}</div>`);
  const decoded = String(document.querySelector('div')?.textContent || '').replace(/\r\n?/g, '\n');
  return decoded
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((text) => text.length > 0);
}

export function processNovelContent(rawHtml) {
  if (!rawHtml) return { formattedHtml: '', plainText: '' };

  const source = String(rawHtml).replace(/\r\n?/g, '\n');
  const hasStructuredMarkup = /<(?:p|br|li)(?:\s|\/|>)/i.test(source);

  let paragraphs;
  if (!hasStructuredMarkup) {
    paragraphs = paragraphsFromNewlineText(source);
  } else {
    // Keep <br> as paragraph breaks, but do not collapse newlines first:
    // chapter text that uses blank lines must survive inside <p> wrappers.
    let clean = source
      .replace(/(<br\s*\/?>\s*)+/gi, '</p><p>')
      .replace(/<p>\s*<\/p>/gi, '');

    if (!clean.startsWith('<p>')) {
      clean = `<p>${clean}</p>`;
    }

    const { document } = parseHTML(`<div>${clean}</div>`);
    const paragraphNodes = Array.from(document.querySelectorAll('p'))
      .map((p) => p.textContent || '')
      .filter((text) => text.trim().length > 0);

    // Readability often wraps newline-separated chapter text in one <p>.
    // Split that single block on its original line breaks.
    if (paragraphNodes.length === 1 && /\n/.test(paragraphNodes[0])) {
      paragraphs = paragraphNodes[0]
        .replace(/\r\n?/g, '\n')
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((text) => text.length > 0);
    } else {
      paragraphs = paragraphNodes.flatMap((text) => splitParagraphBreaks(text));
    }

    // Some novels are structured as lists rather than paragraphs. Preserve each
    // list item as a paragraph instead of returning a successful empty article.
    if (!paragraphs.length) {
      paragraphs = Array.from(document.querySelectorAll('li'))
        .flatMap((item) => splitParagraphBreaks(item.textContent || ''));
    }
  }

  const plainText = paragraphs.join('\n\n');
  const formattedHtml = paragraphs.map((text) => `<p>${escapeReaderText(text)}</p>`).join('');

  return { formattedHtml, plainText };
}
