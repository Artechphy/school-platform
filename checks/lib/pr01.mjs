import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  getCumulativePages,
  isSafeRelativePosixPath,
  loadSpecs,
  readPngDimensions,
} from './meta.mjs';

export function runPr01(rev, caseName, buildId) {
  const manifestPath = path.join(ROOT_DIR, 'handoff', 'manifest.json');
  const checklistPath = path.join(ROOT_DIR, 'handoff', 'acceptance-checklist.json');

  if (!fs.existsSync(manifestPath) || !fs.existsSync(checklistPath)) {
    return {
      rule: 'PR-01',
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
  let iaRoutes;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    ({ iaRoutes } = loadSpecs());
  } catch (err) {
    return {
      rule: 'PR-01',
      rev,
      build: buildId,
      entry: 'handoff/manifest.json',
      case: caseName,
      exit: 3,
      observed: { error: 'parse_failure', message: String(err) },
      evidence: manifestPath,
    };
  }

  const targetSlice =
    caseName === 'manifest-integrity-full' ? 'ALL' : manifest.target_slice || 'ALL';
  const expectedPages = getCumulativePages(iaRoutes, targetSlice);

  const severeIssues = [];
  const minorIssues = [];

  for (const specPage of expectedPages) {
    for (const state of specPage.capture_states) {
      const entry = (manifest.pages || []).find(
        (p) => p.page_id === specPage.page_id && p.state === state,
      );
      if (!entry) {
        severeIssues.push(`missing_page_state:${specPage.page_id}__${state}`);
        continue;
      }

      if (!isSafeRelativePosixPath(entry.screenshot)) {
        severeIssues.push(`unsafe_screenshot_path:${entry.screenshot}`);
      } else {
        const absShot = path.join(ROOT_DIR, 'handoff', entry.screenshot);
        if (!fs.existsSync(absShot)) {
          severeIssues.push(`missing_screenshot_file:${entry.screenshot}`);
        } else {
          const dims = readPngDimensions(absShot);
          const expectedVp = iaRoutes.viewports[specPage.end];
          if (dims.width !== expectedVp.width || dims.height !== expectedVp.height) {
            severeIssues.push(
              `png_dim_mismatch:${entry.screenshot}=${dims.width}x${dims.height}!=expected:${expectedVp.width}x${expectedVp.height}`,
            );
          }
        }
      }

      if (!entry.capture_meta || entry.capture_meta.demo_shell_count !== 0) {
        severeIssues.push(`demo_shell_pollution:${specPage.page_id}__${state}`);
      }

      const vp = iaRoutes.viewports[specPage.end];
      for (const el of entry.elements || []) {
        if (!el.rect || el.rect.w <= 0 || el.rect.h <= 0) {
          severeIssues.push(`zero_box:${specPage.page_id}__${state}:${el.id}`);
        } else if (
          el.rect.x < 0 ||
          el.rect.y < 0 ||
          el.rect.x + el.rect.w > vp.width ||
          el.rect.y + el.rect.h > vp.height
        ) {
          severeIssues.push(
            `out_of_viewport:${specPage.page_id}__${state}:${el.id}=${JSON.stringify(el.rect)}`,
          );
        }

        if (el.asset_ref !== null && el.asset_ref !== undefined) {
          if (!isSafeRelativePosixPath(el.asset_ref)) {
            severeIssues.push(`unsafe_asset_ref:${el.asset_ref}`);
          } else if (!fs.existsSync(path.join(ROOT_DIR, 'handoff', el.asset_ref))) {
            severeIssues.push(`missing_asset_file:${el.asset_ref}`);
          }
        }

        if (!el.style || !el.style.bg || !el.style.color) {
          minorIssues.push(`missing_style:${specPage.page_id}__${state}:${el.id}`);
        }
      }
    }
  }

  const exit = severeIssues.length > 0 ? 2 : minorIssues.length > 0 ? 1 : 0;
  return {
    rule: 'PR-01',
    rev,
    build: buildId,
    entry: 'handoff/manifest.json',
    case: caseName,
    exit,
    observed: {
      target_slice: targetSlice,
      expected_states: expectedPages.reduce((acc, p) => acc + p.capture_states.length, 0),
      manifest_pages: (manifest.pages || []).length,
      severe_count: severeIssues.length,
      minor_count: minorIssues.length,
      severe_issues: severeIssues.slice(0, 10),
    },
    evidence: 'handoff/manifest.json + handoff/screenshots/',
  };
}
