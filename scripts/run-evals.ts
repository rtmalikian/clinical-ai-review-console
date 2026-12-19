import { runEvals } from '../src/domain/evals';

const report = await runEvals();

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
console.log('Clinical AI Review Console — eval harness');
console.log('=========================================');
for (const c of report.cases) {
  console.log(
    `${c.vignetteId.padEnd(22)} ${c.mode.padEnd(6)} groundedness=${pct(c.groundedness)} citations=${pct(c.citationCoverage)} escalation=${c.escalationCorrect ? 'correct' : 'WRONG'}${c.mode === 'noisy' ? ` traps=${c.trapsCaught ? 'caught' : 'MISSED'}` : ''}`,
  );
}
console.log('-----------------------------------------');
console.log(`mean groundedness     ${pct(report.meanGroundedness)}  (bar ${pct(report.thresholds.meanGroundedness)})`);
console.log(`mean citation cover.  ${pct(report.meanCitationCoverage)}  (bar ${pct(report.thresholds.meanCitationCoverage)})`);
console.log(`escalation accuracy   ${pct(report.escalationAccuracy)}  (bar ${pct(report.thresholds.escalationAccuracy)})`);
console.log(`trap catch rate       ${pct(report.trapCatchRate)}  (bar ${pct(report.thresholds.trapCatchRate)})`);
console.log(report.passed ? 'EVALS PASS' : 'EVALS FAIL');
process.exit(report.passed ? 0 : 1);
