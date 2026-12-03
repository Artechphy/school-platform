import iaRoutesJson from '../../../specs/ia-routes.json';
import designTokensJson from '../../../specs/design-tokens.json';
import flowsJson from '../../../specs/flows.json';

export interface InteractionSpec {
  id: string;
  label: string;
}

export interface PageSpec {
  page_id: string;
  end: 'mobile' | 'admin' | 'spec';
  module_id: string;
  slice: string;
  route: string;
  sample_route?: string;
  title: string;
  capture_states: string[];
  interactions: InteractionSpec[];
}

export interface ModuleSpec {
  id: string;
  name: string;
  end: 'mobile' | 'admin' | 'spec';
  req_ref: string;
}

export interface IaRoutesSpec {
  schema_version: string;
  design_ref: string;
  project: string;
  coverage_threshold: number;
  viewports: Record<'mobile' | 'admin' | 'spec', { width: number; height: number }>;
  modules: ModuleSpec[];
  pages: PageSpec[];
}

export const iaRoutes = iaRoutesJson as IaRoutesSpec;
export const designTokens = designTokensJson;
export const flows = flowsJson;

export function getPageSpec(pageId: string): PageSpec {
  const found = iaRoutes.pages.find((p) => p.page_id === pageId);
  if (!found) {
    throw new Error(`SSOT Fail-Fast: unknown page_id "${pageId}" in specs/ia-routes.json`);
  }
  return found;
}

export function getRouteByPageId(pageId: string): string {
  const spec = getPageSpec(pageId);
  return spec.sample_route ?? spec.route;
}

export function getPagesByEnd(end: 'mobile' | 'admin' | 'spec'): PageSpec[] {
  return iaRoutes.pages.filter((p) => p.end === end);
}

export function applyDesignTokens(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(designTokens.colors)) {
    root.setProperty(`--color-${k.replace(/_/g, '-')}`, v);
  }
  root.setProperty('--font-sans', designTokens.typography.font_family_sans);
  root.setProperty('--font-mono', designTokens.typography.font_family_mono);
}
