import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('debug network page and native inspector wiring are removed', () => {
  assert.equal(existsSync(resolve('app/debug/network/page.tsx')), false);
  const home = readFileSync(resolve('app/page.tsx'), 'utf8');
  const nativeFetch = readFileSync(resolve('lib/nativeBrowserFetch.ts'), 'utf8');
  const plugin = readFileSync(resolve('packages/capacitor-browser-fetch/android/src/main/java/com/blackzecond/novelcrawler/browserfetch/BrowserFetchPlugin.java'), 'utf8');
  const definitions = readFileSync(resolve('packages/capacitor-browser-fetch/dist/definitions.d.ts'), 'utf8');
  assert.equal(home.includes('/debug/network'), false);
  assert.equal(nativeFetch.includes('debugNetwork'), false);
  assert.equal(plugin.includes('debugNetwork'), false);
  assert.equal(definitions.includes('debugNetwork'), false);
});

test('unused cheerio dependency and dead forceRender flag are gone', () => {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
  assert.equal(Object.hasOwn(pkg.dependencies ?? {}, 'cheerio'), false);
  for (const file of [
    'app/api/parse/route.ts',
    'app/api/toc/route.ts',
    'lib/fetchHtml.ts',
    'app/read/page.tsx',
    'app/project/[id]/ProjectClient.tsx',
  ]) {
    assert.equal(readFileSync(resolve(file), 'utf8').includes('forceRender'), false, file);
  }
});
