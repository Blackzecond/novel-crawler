/** Same host policy used by TOC extraction: ignore www/wwwN prefixes and allow parent/subdomain matches. */
export function sameSite(abs, base) {
  if (!abs || !base) return false;
  if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return false;
  const a = String(abs.hostname || '').replace(/^www\d?\./, '');
  const b = String(base.hostname || '').replace(/^www\d?\./, '');
  return a === b || a.endsWith('.' + b) || b.endsWith('.' + a);
}

export function findNavigationUrls(doc, baseUrl) {
  let prevUrl = null;
  let nextUrl = null;
  let base;
  try {
    base = new URL(baseUrl);
  } catch {
    return { prevUrl, nextUrl };
  }
  const links = Array.from(doc.querySelectorAll('a'));

  for (const link of links) {
    const text = (link.textContent || '').trim().toLowerCase();
    const href = link.getAttribute('href');
    const rel = (link.getAttribute('rel') || '').toLowerCase();

    if (!href || href.startsWith('javascript:') || href === '#' || href.startsWith('mailto:')) continue;

    try {
      const abs = new URL(href, base);
      if (!sameSite(abs, base)) continue;
      const absUrl = abs.href;
      if (!prevUrl && (rel === 'prev' || /上一章|上一页|上一頁|บทก่อน|ก่อนหน้า|prev|previous/.test(text))) {
        prevUrl = absUrl;
      }
      if (!nextUrl && (rel === 'next' || /下一章|下一页|下一頁|บทถัดไป|ถัดไป|next/.test(text))) {
        nextUrl = absUrl;
      }
    } catch {
      // Ignore malformed hrefs and keep scanning the remaining anchors.
    }
  }
  return { prevUrl, nextUrl };
}
