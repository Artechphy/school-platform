import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  getCumulativePages,
  launchChrome,
  loadSpecs,
  startDistServer,
} from './meta.mjs';

export async function runPr07(rev, caseName, buildId) {
  const distDir = path.join(ROOT_DIR, 'app', 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    return {
      rule: 'PR-07',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'missing_dist_build' },
      evidence: distDir,
    };
  }

  const { iaRoutes, designTokens } = loadSpecs();
  let targetSlice = 'ALL';
  const manifestPath = path.join(ROOT_DIR, 'handoff', 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (m.target_slice) targetSlice = m.target_slice;
    } catch {
      targetSlice = 'ALL';
    }
  }
  const targetPages = getCumulativePages(iaRoutes, targetSlice);
  const viewports = [
    { name: 'compact', ...designTokens.breakpoints.compact.capture_viewport },
    { name: 'medium', ...designTokens.breakpoints.medium.capture_viewport },
    { name: 'expanded', ...designTokens.breakpoints.expanded.capture_viewport },
  ];

  const server = await startDistServer(distDir);
  let browser;
  const failures = [];
  const checks = [];

  try {
    browser = await launchChrome();
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));

      for (const specPage of targetPages) {
        const route = specPage.sample_route ?? specPage.route;
        await page.goto(`${server.baseUrl}${route}?capture=1`, { waitUntil: 'networkidle' });

        const metrics = await page.evaluate(
          ({ expectedVpName, expectedWidth, end, minTouchH }) => {
            const docEl = document.documentElement;
            const overflowX = docEl.scrollWidth > docEl.clientWidth;
            const root = document.querySelector('[data-capture-root]');
            const rootRect = root ? root.getBoundingClientRect() : null;
            const demoShellCount = document.querySelectorAll('[data-demo-harness]').length;

            let shellOk = true;
            if (end === 'mobile') {
              const bottom = document.querySelector('[data-shell-nav="mobile-bottom"]');
              const rail = document.querySelector('[data-shell-nav="tablet-rail"]');
              const top = document.querySelector('[data-shell-nav="desktop-top"]');
              const isVisible = (el) => Boolean(el && window.getComputedStyle(el).display !== 'none');
              if (expectedVpName === 'compact') shellOk = isVisible(bottom) && !isVisible(rail) && !isVisible(top);
              if (expectedVpName === 'medium') shellOk = !isVisible(bottom) && isVisible(rail) && !isVisible(top);
              if (expectedVpName === 'expanded') shellOk = !isVisible(bottom) && !isVisible(rail) && isVisible(top);
            } else if (end === 'admin') {
              const sidebar = document.querySelector('[data-admin-sidebar]');
              const drawerTrigger = document.querySelector('[data-admin-drawer-trigger]');
              const thead = document.querySelector('table thead');
              const isVisible = (el) => Boolean(el && window.getComputedStyle(el).display !== 'none');
              if (expectedVpName === 'expanded') {
                shellOk = isVisible(sidebar) && !isVisible(drawerTrigger) && isVisible(thead);
              } else if (expectedVpName === 'compact') {
                shellOk = !isVisible(sidebar) && isVisible(drawerTrigger) && !isVisible(thead);
              } else {
                shellOk = !isVisible(sidebar) && isVisible(drawerTrigger);
              }
            }

            let primaryBtnOk = true;
            if (expectedVpName === 'compact') {
              for (const btn of document.querySelectorAll('[data-primary-action="true"]')) {
                const r = btn.getBoundingClientRect();
                if (r.height < minTouchH) primaryBtnOk = false;
              }
            }

            return {
              scrollWidth: docEl.scrollWidth,
              clientWidth: docEl.clientWidth,
              overflowX,
              rootWidth: rootRect ? Math.round(rootRect.width) : 0,
              expectedWidth,
              demoShellCount,
              shellOk,
              primaryBtnOk,
            };
          },
          {
            expectedVpName: vp.name,
            expectedWidth: vp.width,
            end: specPage.end,
            minTouchH: designTokens.touch_targets.compact_action_min_height_px,
          },
        );

        checks.push({ page_id: specPage.page_id, viewport: vp.name, ...metrics });

        if (metrics.overflowX) {
          failures.push(`overflow:${specPage.page_id}@${vp.name}(${metrics.scrollWidth}>${metrics.clientWidth})`);
        }
        if (metrics.rootWidth !== vp.width) {
          failures.push(`root_width_mismatch:${specPage.page_id}@${vp.name}(${metrics.rootWidth}!=${vp.width})`);
        }
        if (metrics.demoShellCount > 0) {
          failures.push(`demo_shell_leaked:${specPage.page_id}@${vp.name}`);
        }
        if (!metrics.shellOk) {
          failures.push(`shell_switch_failed:${specPage.page_id}@${vp.name}`);
        }
        if (!metrics.primaryBtnOk) {
          failures.push(`compact_button_too_small:${specPage.page_id}@${vp.name}`);
        }
      }

      if (pageErrors.length > 0) {
        failures.push(`pageerror@${vp.name}:${pageErrors.join(';')}`);
      }
      await context.close();
    }

    return {
      rule: 'PR-07',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: failures.length > 0 ? 2 : 0,
      observed: {
        checked_matrix_count: checks.length,
        failures,
      },
      evidence: 'Playwright 390x844 / 768x1024 / 1440x900 DOM layout metrics',
    };
  } catch (err) {
    return {
      rule: 'PR-07',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'browser_execution_failed', message: String(err) },
      evidence: 'Playwright Chrome execution',
    };
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}
