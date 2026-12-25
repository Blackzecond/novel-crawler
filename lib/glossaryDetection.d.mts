export interface GlossaryDetectionFlags { characters: boolean; terms: boolean }
export function resolveGlossaryDetection(glossaryDetection: Partial<GlossaryDetectionFlags> | null | undefined, glossaryMode?: string | null): GlossaryDetectionFlags;
export function glossaryModeFromDetection(glossaryDetection: Partial<GlossaryDetectionFlags> | null | undefined, glossaryMode?: string | null): 'manual' | 'auto';
export function isGlossaryAutoDetectEnabled(project: { glossaryDetection?: Partial<GlossaryDetectionFlags> | null; glossaryMode?: string | null } | null | undefined): boolean;
export function glossaryMetadataFromDetectedPair(pair: { type?: string; gender?: string; category?: string; notes?: string } | null | undefined): { gender?: string; category?: string; notes: string };
