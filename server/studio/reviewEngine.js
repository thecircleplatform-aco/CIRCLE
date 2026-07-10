/**
 * AI Review Engine — generates submission report scores (sandbox heuristic, Phase 1).
 */
function generateReviewReport(snapshot) {
  const files = snapshot?.files || [];
  const collections = snapshot?.database?.collections || [];
  const modules = snapshot?.modules || [];
  const screens = snapshot?.screens || [];
  const workflows = snapshot?.workflows || [];

  const fileCount = files.length;
  const hasSecrets = files.some((f) => /sk-[a-z0-9]{20,}|api[_-]?key|private key/i.test(String(f.content || '')));

  const security = hasSecrets ? 42 : Math.min(98, 72 + Math.min(fileCount, 8));
  const performance = Math.min(95, 70 + screens.length * 4 + modules.length * 3);
  const quality = Math.min(92, 65 + workflows.length * 5 + collections.length * 2);
  const maintainability = Math.min(90, 68 + modules.length * 4);

  const possibleBugs = [];
  if (collections.some((c) => !c.fields?.length)) {
    possibleBugs.push('Empty collection without fields');
  }
  if (workflows.some((w) => !(w.steps || []).length)) {
    possibleBugs.push('Workflow defined without steps');
  }
  if (fileCount === 0 && !collections.length) {
    possibleBugs.push('Empty snapshot');
  }

  const duplicates = [];
  const names = collections.map((c) => c.name?.toLowerCase());
  if (new Set(names).size < names.length) duplicates.push('Duplicate collection names');

  const suggestions = [];
  if (!workflows.length) suggestions.push('Add at least one workflow for app logic');
  if (!screens.length) suggestions.push('Define screens for live preview mapping');
  if (modules.length < 2) suggestions.push('Consider splitting features into focused modules');

  return {
    securityScore: security,
    performanceScore: performance,
    codeQualityScore: quality,
    maintainabilityScore: maintainability,
    possibleBugs,
    duplicateFeatures: duplicates,
    improvementSuggestions: suggestions,
    summary: `Reviewed ${fileCount} files, ${collections.length} collections, ${modules.length} modules, ${screens.length} screens, ${workflows.length} workflows.`,
    generatedAt: Date.now(),
  };
}

module.exports = { generateReviewReport };
