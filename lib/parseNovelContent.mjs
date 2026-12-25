import { parseHTML } from 'linkedom';
import { escapeReaderText } from './readerIntegrity.mjs';

export function processNovelContent(rawHtml) {
  if (!rawHtml) return { formattedHtml: '', plainText: '' };

  let clean = String(rawHtml)
    .replace(/[\r\n]+/g, ' ')
    .replace(/(<br\s*\/?>\s*)+/gi, '</p><p>')
    .replace(/<p>\s*<\/p>/gi, '');

  if (!clean.startsWith('<p>')) {
    clean = `<p>${clean}</p>`;
  }

  const { document } = parseHTML(`<div>${clean}</div>`);
  let paragraphs = Array.from(document.querySelectorAll('p'))
    .map((p) => (p.textContent || '').trim())
    .filter((text) => text.length > 0);

  // Some novels are structured as lists rather than paragraphs. Preserve each
  // list item as a paragraph instead of returning a successful empty article.
  if (!paragraphs.length) {
    paragraphs = Array.from(document.querySelectorAll('li'))
      .map((item) => (item.textContent || '').trim())
      .filter((text) => text.length > 0);
  }

  const plainText = paragraphs.join('\n\n');
  const formattedHtml = paragraphs.map((text) => `<p>${escapeReaderText(text)}</p>`).join('');

  return { formattedHtml, plainText };
}
