import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  getCumulativePages,
  launchChrome,
  loadSpecs,
  startDistServer,
} from './meta.mjs';

export async function runPr05(rev, caseName, buildId) {
  const checklistPath = path.join(ROOT_DIR, 'handoff', 'acceptance-checklist.json');
  const distDir = path.join(ROOT_DIR, 'app', 'dist');

  if (!fs.existsSync(checklistPath) || !fs.existsSync(path.join(distDir, 'index.html'))) {
    return {
      rule: 'PR-05',
      rev,
      build: buildId,
      entry: 'handoff/acceptance-checklist.json',
      case: caseName,
      exit: 3,
      observed: { error: 'missing_checklist_or_dist' },
      evidence: 'handoff/acceptance-checklist.json or app/dist missing',
    };
  }

  let checklist;
  let iaRoutes;
  try {
    checklist = JSON.parse(fs.readFileSync(checklistPath, 'utf8'));
    ({ iaRoutes } = loadSpecs());
  } catch (err) {
    return {
      rule: 'PR-05',
      rev,
      build: buildId,
      entry: 'handoff/acceptance-checklist.json',
      case: caseName,
      exit: 3,
      observed: { error: 'parse_failure', message: String(err) },
      evidence: checklistPath,
    };
  }

  const declaredTotal = iaRoutes.pages.reduce((acc, p) => acc + p.interactions.length, 0);
  const threshold = iaRoutes.coverage_threshold ?? 0.9;
  const severeIssues = [];
  const minorIssues = [];

  if (checklist.total_declared_interactions !== declaredTotal) {
    severeIssues.push(
      `denominator_mismatch:checklist=${checklist.total_declared_interactions}!=specs=${declaredTotal}`,
    );
  }
  if (typeof checklist.overall_coverage !== 'number' || checklist.overall_coverage < threshold) {
    severeIssues.push(
      `coverage_below_threshold:${checklist.overall_coverage}<${threshold}`,
    );
  }

  const targetSlice = checklist.target_slice || 'ALL';
  const targetPages = getCumulativePages(iaRoutes, targetSlice);
  const server = await startDistServer(distDir);
  let browser;
  const routeChecks = [];

  try {
    browser = await launchChrome();
    for (const specPage of targetPages) {
      const vp = iaRoutes.viewports[specPage.end];
      const context = await browser.newContext({ viewport: vp });
      const page = await context.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const httpErrors = [];

      page.on('pageerror', (err) => pageErrors.push(String(err)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          httpErrors.push(`${res.status()}:${res.url()}`);
        }
      });

      const route = specPage.sample_route ?? specPage.route;
      await page.goto(`${server.baseUrl}${route}?capture=1`, { waitUntil: 'networkidle' });

      const domState = await page.evaluate(() => {
        const hasRoot = Boolean(document.querySelector('[data-capture-root]'));
        const isDeferred = Boolean(document.querySelector('[data-deferred-page]'));
        const bodyLen = (document.body.innerText || '').trim().length;
        return { hasRoot, isDeferred, bodyLen, pathname: window.location.pathname };
      });

      routeChecks.push({
        page_id: specPage.page_id,
        route,
        landed: domState.pathname,
        hasRoot: domState.hasRoot,
        isDeferred: domState.isDeferred,
        pageErrors: pageErrors.length,
        consoleErrors: consoleErrors.length,
        httpErrors: httpErrors.length,
      });

      if (!domState.hasRoot || domState.bodyLen === 0) {
        severeIssues.push(`empty_or_missing_root:${specPage.page_id}`);
      }
      if (domState.isDeferred) {
        severeIssues.push(`deferred_placeholder_in_slice:${specPage.page_id}`);
      }
      if (pageErrors.length > 0) {
        severeIssues.push(`pageerror:${specPage.page_id}:${pageErrors[0]}`);
      }
      if (consoleErrors.length > 0) {
        severeIssues.push(`console_error:${specPage.page_id}:${consoleErrors[0]}`);
      }
      if (httpErrors.length > 0) {
        severeIssues.push(`http_error:${specPage.page_id}:${httpErrors[0]}`);
      }

      await context.close();
    }

    const exit = severeIssues.length > 0 ? 2 : minorIssues.length > 0 ? 1 : 0;
    return {
      rule: 'PR-05',
      rev,
      build: buildId,
      entry: 'handoff/acceptance-checklist.json + app/dist',
      case: caseName,
      exit,
      observed: {
        target_slice: targetSlice,
        checked_routes: routeChecks.length,
        declared_total: declaredTotal,
        verified_count: checklist.verified_interactions_count,
        overall_coverage: checklist.overall_coverage,
        threshold,
        severe_issues: severeIssues,
        minor_issues: minorIssues,
      },
      evidence: `Checked ${routeChecks.length} routes in browser + coverage ${checklist.verified_interactions_count}/${declaredTotal} (${checklist.overall_coverage})`,
    };
  } catch (err) {
    return {
      rule: 'PR-05',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'browser_execution_failed', message: String(err) },
      evidence: 'Playwright execution error in PR-05',
    };
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}
