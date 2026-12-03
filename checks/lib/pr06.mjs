import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, computeSpecRev, loadSpecs } from './meta.mjs';

export function runPr06(rev, caseName, buildId) {
  const manifestPath = path.join(ROOT_DIR, 'handoff', 'manifest.json');
  const checklistPath = path.join(ROOT_DIR, 'handoff', 'acceptance-checklist.json');

  if (!fs.existsSync(manifestPath) || !fs.existsSync(checklistPath)) {
    return {
      rule: 'PR-06',
      rev,
      build: buildId,
      entry: 'handoff/manifest.json',
      case: caseName,
      exit: 3,
      observed: { error: 'missing_handoff_artifacts' },
      evidence: 'handoff/manifest.json or acceptance-checklist.json missing',
    };
  }

  let manifest;
  let checklist;
  let iaRoutes;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    checklist = JSON.parse(fs.readFileSync(checklistPath, 'utf8'));
    ({ iaRoutes } = loadSpecs());
  } catch (err) {
    return {
      rule: 'PR-06',
      rev,
      build: buildId,
      entry: 'handoff/manifest.json',
      case: caseName,
      exit: 3,
      observed: { error: 'parse_failure', message: String(err) },
      evidence: manifestPath,
    };
  }

  const currentSpecRev = computeSpecRev();
  const totalDeclared = iaRoutes.pages.reduce((acc, p) => acc + p.interactions.length, 0);

  const mismatches = [];
  if (manifest.build_id !== buildId) mismatches.push('manifest.build_id');
  if (checklist.build_id !== buildId) mismatches.push('checklist.build_id');
  if (manifest.spec_rev !== currentSpecRev) mismatches.push('manifest.spec_rev');
  if (checklist.spec_rev !== currentSpecRev) mismatches.push('checklist.spec_rev');
  if (checklist.total_declared_interactions !== totalDeclared) {
    mismatches.push('checklist.total_declared_interactions');
  }

  const exit = mismatches.length > 0 ? 1 : 0;
  return {
    rule: 'PR-06',
    rev,
    build: buildId,
    entry: 'handoff/manifest.json',
    case: caseName,
    exit,
    observed: {
      expected_build_id: buildId,
      manifest_build_id: manifest.build_id,
      expected_spec_rev: currentSpecRev,
      manifest_spec_rev: manifest.spec_rev,
      expected_declared_interactions: totalDeclared,
      checklist_declared_interactions: checklist.total_declared_interactions,
      mismatches,
    },
    evidence: 'handoff/manifest.json + handoff/acceptance-checklist.json vs specs/',
  };
}
