export function sameSite(abs: URL, base: URL): boolean;
export function findNavigationUrls(doc: { querySelectorAll(selector: string): ArrayLike<{ textContent?: string | null; getAttribute(name: string): string | null }> }, baseUrl: string): { prevUrl: string | null; nextUrl: string | null };
