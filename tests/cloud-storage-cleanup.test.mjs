import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import ts from 'typescript';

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

function chapterRow(overrides = {}) {
  return {
    id: 'chapter-1',
    project_id: 'project-1',
    source_url: 'https://novel.test/1',
    title: 'ตอนที่ 1',
    chapter_order: 0,
    status: 'translated',
    original_storage_provider: 'supabase',
    original_storage_path: 'user/project-1/chapter-1/original.txt',
    reader_storage_path: 'user/project-1/chapter-1/reader.txt',
    translated_storage_provider: 'supabase',
    translated_storage_path: 'user/project-1/chapter-1/translated.txt',
    error_message: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createSupabaseMock({ chapters, catalog, removedPaths }) {
  const projectRow = {
    id: 'project-1',
    title: 'เรื่องทดสอบ',
    source_url: 'https://novel.test',
    cover_url: null,
    host: 'novel.test',
    translation_profile: 'general',
    glossary_mode: 'manual',
    glossary_metadata: {},
    glossary_detection: { characters: false, terms: false },
    last_read_chapter_id: null,
    chapter_catalog: catalog,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const makeQuery = (table) => {
    const state = { table, filters: {}, action: 'select', payload: null };
    const execute = async () => {
      if (state.table === 'novel_chapters' && state.action === 'select') {
        const ids = state.filters.in?.id;
        const rows = ids ? chapters.filter((row) => ids.includes(row.id)) : chapters;
        return { data: rows, error: null };
      }
      if (state.table === 'novel_projects' && state.action === 'select') {
        return { data: state.filters.single ? projectRow : [projectRow], error: null };
      }
      if (state.table === 'glossary_entries' || state.table === 'glossary_replacements') {
        return { data: [], error: null };
      }
      return { data: null, error: null };
    };
    const query = {
      select() { return query; },
      update(payload) { state.action = 'update'; state.payload = payload; return query; },
      delete() { state.action = 'delete'; return query; },
      eq(column, value) { state.filters[column] = value; return query; },
      in(column, values) { state.filters.in = { ...(state.filters.in ?? {}), [column]: values }; return query; },
      order() { return query; },
      range() { return execute(); },
      maybeSingle() { return execute(); },
      single() { state.filters.single = true; return execute(); },
      then(resolve, reject) { return execute().then(resolve, reject); },
    };
    return query;
  };

  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user' } }, error: null }) },
    from: (table) => makeQuery(table),
    storage: {
      from: () => ({
        remove: async (paths) => {
          removedPaths.push(...paths);
          return { data: paths, error: null };
        },
      }),
    },
  };
}

function loadStore(supabase) {
  return compileTsModule('lib/cloudStorage.ts', {
    '@/lib/supabase': { getSupabase: () => supabase },
    '@/lib/novelMemory': { importNovelMemoryBundle: async () => undefined },
    '@/lib/readerIntegrity.mjs': require('../lib/readerIntegrity.mjs'),
    '@/lib/glossaryDetection.mjs': require('../lib/glossaryDetection.mjs'),
  }).supabaseStore;
}

test('deleteChapters removes original, reader, translated, and pre-proofread Storage objects', async () => {
  const removedPaths = [];
  const chapters = [chapterRow()];
  const store = loadStore(createSupabaseMock({
    chapters,
    catalog: [{ url: 'https://novel.test/1', title: 'ตอนที่ 1', order: 0 }],
    removedPaths,
  }));

  await store.deleteChapters('project-1', ['chapter-1']);

  assert.deepEqual(removedPaths.sort(), [
    'user/project-1/chapter-1/original.txt',
    'user/project-1/chapter-1/pre-proofread.txt',
    'user/project-1/chapter-1/reader.txt',
    'user/project-1/chapter-1/translated.txt',
  ]);
});

test('deleteProject removes pre-proofread Storage objects for every chapter', async () => {
  const removedPaths = [];
  const chapters = [
    chapterRow(),
    chapterRow({
      id: 'chapter-2',
      source_url: 'https://novel.test/2',
      original_storage_path: 'user/project-1/chapter-2/original.txt',
      reader_storage_path: 'user/project-1/chapter-2/reader.txt',
      translated_storage_path: 'user/project-1/chapter-2/translated.txt',
    }),
  ];
  const store = loadStore(createSupabaseMock({
    chapters,
    catalog: [
      { url: 'https://novel.test/1', title: 'ตอนที่ 1', order: 0 },
      { url: 'https://novel.test/2', title: 'ตอนที่ 2', order: 1 },
    ],
    removedPaths,
  }));

  await store.deleteProject('project-1');

  assert.equal(removedPaths.includes('user/project-1/chapter-1/pre-proofread.txt'), true);
  assert.equal(removedPaths.includes('user/project-1/chapter-2/pre-proofread.txt'), true);
  assert.equal(removedPaths.includes('user/project-1/chapter-1/original.txt'), true);
  assert.equal(removedPaths.includes('user/project-1/chapter-2/translated.txt'), true);
});
