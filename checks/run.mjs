import { computeBuildId } from './lib/meta.mjs';
import { runPr01 } from './lib/pr01.mjs';
import { runPr02 } from './lib/pr02.mjs';
import { runPr03 } from './lib/pr03.mjs';
import { runPr04 } from './lib/pr04.mjs';
import { runPr05 } from './lib/pr05.mjs';
import { runPr06 } from './lib/pr06.mjs';
import { runPr07 } from './lib/pr07.mjs';

async function main() {
  const [ruleArg = '', caseName = 'default'] = process.argv.slice(2);
  const [rule, revStr = '1'] = ruleArg.split('@');
  const rev = Number.parseInt(revStr, 10) || 1;
  const buildId = computeBuildId();

  let result;
  if (rule === 'PR-01') {
    result = runPr01(rev, caseName, buildId);
  } else if (rule === 'PR-02') {
    result = await runPr02(rev, caseName, buildId);
  } else if (rule === 'PR-03') {
    result = await runPr03(rev, caseName, buildId);
  } else if (rule === 'PR-04') {
    result = await runPr04(rev, caseName, buildId);
  } else if (rule === 'PR-05') {
    result = await runPr05(rev, caseName, buildId);
  } else if (rule === 'PR-06') {
    result = runPr06(rev, caseName, buildId);
  } else if (rule === 'PR-07') {
    result = await runPr07(rev, caseName, buildId);
  } else {
    result = {
      rule: rule || 'UNKNOWN',
      rev,
      build: buildId,
      entry: 'checks/run.mjs',
      case: caseName,
      exit: 3,
      observed: { error: 'unknown_rule' },
      evidence: `Unsupported rule argument: ${ruleArg}`,
    };
  }

  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(result.exit);
}

main().catch((err) => {
  const fallback = {
    rule: 'UNKNOWN',
    rev: 1,
    build: 'unknown',
    entry: 'checks/run.mjs',
    case: 'runtime-error',
    exit: 3,
    observed: { error: String(err) },
    evidence: 'unhandled exception in checks/run.mjs',
  };
  process.stdout.write(`${JSON.stringify(fallback)}\n`);
  process.exit(3);
});
