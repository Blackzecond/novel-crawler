export function resolveGlossaryDetection(glossaryDetection, glossaryMode) {
  if (glossaryDetection && typeof glossaryDetection === 'object') {
    return {
      characters: glossaryDetection.characters === true,
      terms: glossaryDetection.terms === true,
    };
  }
  const auto = glossaryMode === 'auto';
  return { characters: auto, terms: auto };
}

export function glossaryModeFromDetection(glossaryDetection, glossaryMode) {
  const detection = resolveGlossaryDetection(glossaryDetection, glossaryMode);
  return detection.characters || detection.terms ? 'auto' : 'manual';
}

export function isGlossaryAutoDetectEnabled(project) {
  const detection = resolveGlossaryDetection(project?.glossaryDetection, project?.glossaryMode);
  return detection.characters || detection.terms;
}

export function glossaryMetadataFromDetectedPair(pair) {
  if (pair?.type === 'character') {
    return { gender: pair.gender || 'unknown', notes: pair.notes || '' };
  }
  return { category: pair?.category || 'other', notes: pair?.notes || '' };
}
