export function joinNovelMemoryLines(lines) {
  return (Array.isArray(lines) ? lines : []).join('\n');
}

export function formatNovelMemoryChapterInput(chapters) {
  return (Array.isArray(chapters) ? chapters : []).map((chapter) =>
    `[ตอนที่ ${Number(chapter.order) + 1}: ${chapter.title}]\n${String(chapter.sourceText ?? '').slice(0, 18000)}`
  ).join('\n\n');
}

export function formatNovelMemoryUserPrompt(existingMemory, chapterInput) {
  return (existingMemory ? 'Existing memory to update:\n' + existingMemory + '\n\n' : '')
    + 'New chapter sources:\n'
    + String(chapterInput ?? '');
}
