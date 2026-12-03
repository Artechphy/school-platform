import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TOKENS_JSON_PATH = path.join(ROOT_DIR, 'specs', 'design-tokens.json');
const OUTPUT_CSS_PATH = path.join(ROOT_DIR, 'app', 'src', 'styles', 'tokens.css');

const tokens = JSON.parse(fs.readFileSync(TOKENS_JSON_PATH, 'utf8'));

function toKebab(str) {
  return str.replace(/_/g, '-');
}

const lines = [
  '/* AUTO-GENERATED from specs/design-tokens.json — DO NOT EDIT */',
  '@layer tokens {',
  '  :root {',
];

for (const [key, val] of Object.entries(tokens.colors)) {
  lines.push(`    --color-${toKebab(key)}: ${val};`);
}

lines.push(`    --font-sans: ${tokens.typography.font_family_sans};`);
lines.push(`    --font-mono: ${tokens.typography.font_family_mono};`);

for (const [name, spec] of Object.entries(tokens.typography.scale)) {
  lines.push(`    --text-${name}-size: ${spec.size}px;`);
  lines.push(`    --text-${name}-fluid: ${spec.fluid};`);
  lines.push(`    --text-${name}-lh: ${spec.lineHeight};`);
  lines.push(`    --text-${name}-weight: ${spec.weight};`);
}

lines.push(`    --space-unit: ${tokens.spacing.unit}px;`);
for (const [name, val] of Object.entries(tokens.spacing)) {
  if (name === 'unit') continue;
  lines.push(`    --space-${toKebab(name)}: ${val}px;`);
}

for (const [name, val] of Object.entries(tokens.radii)) {
  lines.push(`    --radius-${toKebab(name)}: ${val}px;`);
}

for (const [name, val] of Object.entries(tokens.shadows)) {
  lines.push(`    --shadow-${toKebab(name)}: ${val};`);
}

lines.push(`    --touch-min-size: ${tokens.touch_targets.min_size_px}px;`);
lines.push(`    --touch-compact-action: ${tokens.touch_targets.compact_action_min_height_px}px;`);

lines.push(`    --layout-front-max-inline: ${tokens.layout.front_max_content_inline_size}px;`);
lines.push(`    --layout-front-nav-rail: ${tokens.layout.front_nav_rail_width}px;`);
lines.push(`    --layout-card-grid-min: ${tokens.layout.card_grid_min_track}px;`);

for (const [k, v] of Object.entries(tokens.layout.mobile)) {
  lines.push(`    --layout-mobile-${toKebab(k)}: ${v}px;`);
}

for (const [k, v] of Object.entries(tokens.layout.admin)) {
  lines.push(`    --layout-admin-${toKebab(k)}: ${v}px;`);
}

lines.push('  }');
lines.push('}');
lines.push('');

fs.mkdirSync(path.dirname(OUTPUT_CSS_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_CSS_PATH, lines.join('\n'), 'utf8');
console.log(`Synced tokens.css from specs/design-tokens.json`);
