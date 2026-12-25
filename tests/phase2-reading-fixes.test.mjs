import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { parseHTML } from 'linkedom';
import ts from 'typescript';
import { processNovelContent } from '../lib/parseNovelContent.mjs';
import { findNavigationUrls } from '../lib/siteNavigation.mjs';
import {
  formatNovelMemoryChapterInput,
  formatNovelMemoryUserPrompt,
  joinNovelMemoryLines,
} from '../lib/novelMemoryPrompt.mjs';
import {
  extractCopyText,
  resolveCachedOriginalText,
  restoreCachedReaderContent,
  shouldLoadOriginalChapterText,
} from '../lib/readerIntegrity.mjs';
import {
  glossaryMetadataFromDetectedPair,
  glossaryModeFromDetection,
  isGlossaryAutoDetectEnabled,
  resolveGlossaryDetection,
} from '../lib/glossaryDetection.mjs';

const require = createRequire(import.meta.url);

function compileTsModule(filePath, mocks) {
  const absolutePath = resolve(filePath);
  const source = readFileSync(absolutePath, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const compiled = new Module(absolutePath);
  compiled.filename = absolutePath;
  compiled.paths = Module._nodeModulePaths(dirname(absolutePath));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.hasOwn(mocks, request)) return mocks[request];
    if (request.startsWith('@/lib/')) {
      const mapped = resolve('lib', request.slice('@/lib/'.length));
      try { return originalLoad.call(this, mapped, parent, isMain); } catch { /* fall through */ }
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    compiled._compile(output, absolutePath);
  } finally {
    Module._load = originalLoad;
  }
  return compiled.exports;
}

test('newline-separated chapter text keeps paragraph breaks without p/br/li tags', () => {
  const { formattedHtml, plainText } = processNovelContent('第一段文字。\n\n第二段文字。\n第三段文字。');
  assert.equal(plainText, '第一段文字。\n\n第二段文字。\n\n第三段文字。');
  assert.equal(formattedHtml, '<p>第一段文字。</p><p>第二段文字。</p><p>第三段文字。</p>');
});

test('newline-separated chapter HTML still escapes tags after paragraph splitting', () => {
  const { formattedHtml, plainText } = processNovelContent('ปลอดภัย\n&lt;img src=x onerror=alert(1)&gt;\nบรรทัดสาม');
  assert.equal(plainText, 'ปลอดภัย\n\n<img src=x onerror=alert(1)>\n\nบรรทัดสาม');
  assert.equal(formattedHtml.includes('<img'), false);
  assert.match(formattedHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('Readability-style single paragraph still splits on blank lines', () => {
  const wrapped = processNovelContent('<div><p>第一段文字。\n\n第二段文字。\n第三段文字。</p></div>');
  assert.equal(wrapped.plainText, '第一段文字。\n\n第二段文字。\n\n第三段文字。');
  assert.equal(wrapped.formattedHtml, '<p>第一段文字。</p><p>第二段文字。</p><p>第三段文字。</p>');
});

test('structured p/br/li chapters keep existing paragraph behavior', () => {
  const paragraphs = processNovelContent('<div>\n<p>หนึ่ง</p>\n<p>สอง<br>บรรทัด</p>\n</div>');
  assert.equal(paragraphs.plainText, 'หนึ่ง\n\nสอง\n\nบรรทัด');
  assert.equal(paragraphs.formattedHtml, '<p>หนึ่ง</p><p>สอง</p><p>บรรทัด</p>');

  const listed = processNovelContent('<ul><li>รายการหนึ่ง</li><li>รายการสอง</li></ul>');
  assert.equal(listed.plainText, 'รายการหนึ่ง\n\nรายการสอง');
});

test('findNavigationUrls ignores off-site next/prev links and ads', () => {
  const { document } = parseHTML(`
    <html><body>
      <a href="https://ads.example/promo">下一章</a>
      <a href="https://evil.test/phish" rel="next">next</a>
      <a href="/book/1/2.html">上一章</a>
      <a href="https://www.novel.test/book/1/4.html">下一章</a>
    </body></html>
  `);
  const nav = findNavigationUrls(document, 'https://novel.test/book/1/3.html');
  assert.equal(nav.prevUrl, 'https://novel.test/book/1/2.html');
  assert.equal(nav.nextUrl, 'https://www.novel.test/book/1/4.html');
});

test('findNavigationUrls still accepts same-site relative chapter links', () => {
  const { document } = parseHTML('<a href="prev.html">บทก่อน</a><a href="next.html">บทถัดไป</a>');
  const nav = findNavigationUrls(document, 'https://m.novel.test/read/10.html');
  assert.equal(nav.prevUrl, 'https://m.novel.test/read/prev.html');
  assert.equal(nav.nextUrl, 'https://m.novel.test/read/next.html');
});

test('novel-memory prompts join with real newlines instead of literal backslash-n', () => {
  const chapterInput = formatNovelMemoryChapterInput([
    { order: 0, title: 'เริ่มต้น', sourceText: 'บรรทัดหนึ่ง\nบรรทัดสอง' },
    { order: 1, title: 'ต่อมา', sourceText: 'เนื้อหาตอนสอง' },
  ]);
  const prompt = formatNovelMemoryUserPrompt('- [character] หลิน: ตัวเอก', chapterInput);
  const extracted = joinNovelMemoryLines(['- [character] หลิน: ตัวเอก', '- [location] เมือง: เมืองหลวง']);

  assert.equal(chapterInput.includes('\\n'), false);
  assert.equal(prompt.includes('\\n'), false);
  assert.equal(extracted.includes('\\n'), false);
  assert.match(chapterInput, /\[ตอนที่ 1: เริ่มต้น\]\nบรรทัดหนึ่ง\nบรรทัดสอง\n\n\[ตอนที่ 2: ต่อมา\]/);
  assert.match(prompt, /Existing memory to update:\n- \[character\] หลิน: ตัวเอก\n\nNew chapter sources:\n/);
  assert.equal(extracted, '- [character] หลิน: ตัวเอก\n- [location] เมือง: เมืองหลวง');

  const aiSource = readFileSync(resolve('lib/ai.ts'), 'utf8');
  const memorySource = readFileSync(resolve('lib/novelMemory.ts'), 'utf8');
  assert.equal(aiSource.includes(".join('\\\\n"), false);
  assert.equal(memorySource.includes(".join('\\\\n"), false);
  assert.equal(aiSource.includes(']\\n${'), false);
});

test('cached original text is loaded even when reader HTML already exists', () => {
  assert.equal(shouldLoadOriginalChapterText(true, 'supabase', 'user/p/c/original.txt'), true);
  assert.equal(shouldLoadOriginalChapterText(false, 'supabase', 'user/p/c/original.txt'), false);
  assert.equal(shouldLoadOriginalChapterText(true, null, null), false);
});

test('missing original.txt is rebuilt from cached paragraph HTML', () => {
  const readerHtml = '<p>first paragraph</p><p>second<br>line</p>';
  const rebuilt = resolveCachedOriginalText('', readerHtml);
  assert.equal(rebuilt, 'first paragraph\n\nsecond\nline');
  assert.equal(resolveCachedOriginalText('kept\n\nparagraphs', readerHtml), 'kept\n\nparagraphs');
  assert.equal(
    restoreCachedReaderContent('<p>flattened</p>', rebuilt),
    '<p>first paragraph</p><p>second<br>line</p>',
  );
  assert.equal(extractCopyText(readerHtml, 'flattened'), rebuilt);
});

test('glossary detection flags stay aligned with glossaryMode', () => {
  assert.deepEqual(resolveGlossaryDetection(undefined, 'auto'), { characters: true, terms: true });
  assert.equal(glossaryModeFromDetection({ characters: false, terms: true }), 'auto');
  assert.equal(glossaryModeFromDetection({ characters: false, terms: false }, 'auto'), 'manual');
  assert.equal(isGlossaryAutoDetectEnabled({ glossaryMode: 'auto' }), true);
  assert.equal(isGlossaryAutoDetectEnabled({ glossaryDetection: { characters: false, terms: false }, glossaryMode: 'auto' }), false);
  assert.deepEqual(glossaryMetadataFromDetectedPair({ type: 'character', gender: 'female' }), { gender: 'female', notes: '' });
  assert.deepEqual(glossaryMetadataFromDetectedPair({ type: 'term', category: 'sect' }), { category: 'sect', notes: '' });
});

test('cloud getChapterContent downloads original.txt when reader cache exists', async () => {
  const downloads = [];
  const chapterRow = {
    id: 'chapter-1',
    project_id: 'project-1',
    source_url: 'https://novel.test/1',
    title: 'ตอนที่ 1',
    chapter_order: 0,
    status: 'fetched',
    original_storage_provider: 'supabase',
    original_storage_path: 'user/project-1/chapter-1/original.txt',
    reader_storage_path: 'user/project-1/chapter-1/reader.txt',
    translated_storage_provider: null,
    translated_storage_path: null,
    error_message: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
  const files = {
    'user/project-1/chapter-1/original.txt': 'ย่อหน้าแรก\n\nย่อหน้าที่สอง',
    'user/project-1/chapter-1/reader.txt': '<p>ย่อหน้าแรก</p><p>ย่อหน้าที่สอง</p>',
  };
  const { supabaseStore } = compileTsModule('lib/cloudStorage.ts', {
    '@/lib/supabase': {
      getSupabase: () => ({
        auth: { getUser: async () => ({ data: { user: { id: 'user' } }, error: null }) },
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: chapterRow, error: null }),
              }),
            }),
          }),
        }),
        storage: {
          from: () => ({
            download: async (path) => {
              downloads.push(path);
              const value = files[path];
              if (!value) return { data: null, error: { message: 'not found' } };
              return { data: { text: async () => value }, error: null };
            },
          }),
        },
      }),
    },
    '@/lib/novelMemory': { importNovelMemoryBundle: async () => undefined },
    '@/lib/readerIntegrity.mjs': require('../lib/readerIntegrity.mjs'),
    '@/lib/glossaryDetection.mjs': require('../lib/glossaryDetection.mjs'),
  });

  const chapter = await supabaseStore.getChapterContent('project-1', 'chapter-1', {
    includeOriginalText: true,
    includeTranslatedText: false,
  });
  assert.equal(downloads.includes('user/project-1/chapter-1/original.txt'), true);
  assert.equal(chapter.originalText, 'ย่อหน้าแรก\n\nย่อหน้าที่สอง');
  assert.equal(chapter.readerContent, '<p>ย่อหน้าแรก</p><p>ย่อหน้าที่สอง</p>');
});

test('project and reader sources keep Phase 2 fetch and navigation fixes', () => {
  const projectSource = readFileSync(resolve('app/project/[id]/ProjectClient.tsx'), 'utf8');
  const readerSource = readFileSync(resolve('app/read/page.tsx'), 'utf8');
  assert.equal(projectSource.includes('fastOnly'), false);
  assert.match(projectSource, /prefetchWithNativeBrowser/);
  assert.match(projectSource, /translatedText: ''/);
  assert.match(projectSource, /chapterId/);
  assert.match(projectSource, /isGlossaryAutoDetectEnabled/);
  assert.match(projectSource, /glossaryMetadataFromDetectedPair/);
  assert.match(readerSource, /fetchParsedChapterFromSource\(targetUrl, activeProjectId\)/);
  assert.equal((readerSource.match(/fetchParsedChapterFromSource\(targetUrl, activeProjectId\)/g) ?? []).length >= 2, true);
});
