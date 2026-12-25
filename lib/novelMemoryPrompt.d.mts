export function joinNovelMemoryLines(lines: string[]): string;
export function formatNovelMemoryChapterInput(chapters: Array<{ order: number; title: string; sourceText: string }>): string;
export function formatNovelMemoryUserPrompt(existingMemory: string, chapterInput: string): string;
