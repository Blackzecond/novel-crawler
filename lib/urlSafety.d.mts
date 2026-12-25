export class UrlSafetyError extends Error {
  constructor(message?: string);
}

export function isPrivateIpAddress(address: string): boolean;
export function parsePublicHttpUrl(value: string): URL | null;
export function resolvePublicHttpUrl(
  value: string,
  options?: { lookup?: (hostname: string) => Promise<string[]> },
): Promise<URL | null>;
export function assertPublicHttpUrl(
  value: string,
  options?: { lookup?: (hostname: string) => Promise<string[]> },
): Promise<URL>;
export function fetchPublicHttp(
  targetUrl: string,
  init?: RequestInit,
  deps?: {
    fetch?: typeof fetch;
    lookup?: (hostname: string) => Promise<string[]>;
    maxRedirects?: number;
  },
): Promise<{ response: Response; url: URL }>;
