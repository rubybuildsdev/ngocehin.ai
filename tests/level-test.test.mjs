import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const levelTestPath = path.join(rootDir, 'src/lib/level-test.ts');

async function loadLevelTestModule() {
  const { default: ts } = await import('typescript');
  const require = createRequire(import.meta.url);
  const source = fs.readFileSync(levelTestPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: levelTestPath,
  });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    require,
    __filename: levelTestPath,
    __dirname: path.dirname(levelTestPath),
    process,
    console,
  });
  return mod.exports;
}

const { LEVEL_TEST_MODES, getFallbackLevelTest, scoreLevelTest, mapScoreToCefr } =
  await loadLevelTestModule();

test('LEVEL_TEST_MODES menyediakan 3 durasi dengan Speaking di semua durasi dan Sertifikat di 30 menit', () => {
  assert.equal(
    LEVEL_TEST_MODES.map((m) => m.durationMin).join(','),
    '5,15,30'
  );
  assert.equal(LEVEL_TEST_MODES[0].questionCount, 7);
  assert.equal(LEVEL_TEST_MODES[0].maxLevel, 'B2');
  assert.equal(LEVEL_TEST_MODES[0].includesSpeaking, true);
  assert.equal(LEVEL_TEST_MODES[0].hasCertificate, false);

  assert.equal(LEVEL_TEST_MODES[1].questionCount, 16);
  assert.equal(LEVEL_TEST_MODES[1].maxLevel, 'C1');
  assert.equal(LEVEL_TEST_MODES[1].includesSpeaking, true);

  assert.equal(LEVEL_TEST_MODES[2].questionCount, 26);
  assert.equal(LEVEL_TEST_MODES[2].maxLevel, 'C1');
  assert.equal(LEVEL_TEST_MODES[2].hasCertificate, true);
});

test('getFallbackLevelTest menyertakan soal listening dan speakingPrompt di semua durasi', () => {
  for (const dur of [5, 15, 30]) {
    const pack = getFallbackLevelTest(dur);
    assert.ok(pack.questions.some((q) => q.kind === 'listening'));
    assert.ok(pack.speakingPrompt?.prompt);
  }
});

test('scoreLevelTest menggabungkan ketepatan 60% + 4 subskor Speaking 40% dan menerapkan cap B2 dengan uncappedLevel C1 untuk 5 menit', () => {
  const { questions } = getFallbackLevelTest(5);
  const allCorrectAnswers = Object.fromEntries(questions.map((q) => [q.id, q.correctIndex]));

  const highSpeaking = { fluency: 8.5, lexical: 8.5, grammar: 8.5, coherence: 8.5 };
  const res5 = scoreLevelTest({
    questions,
    answers: allCorrectAnswers,
    subscores: highSpeaking,
    duration: 5,
  });
  assert.equal(res5.uncappedLevel, 'C1');
  assert.equal(res5.level, 'B2');
  assert.equal(res5.cappedByDuration, true);

  const res15 = scoreLevelTest({
    questions: getFallbackLevelTest(15).questions,
    answers: Object.fromEntries(
      getFallbackLevelTest(15).questions.map((q) => [q.id, q.correctIndex])
    ),
    subscores: highSpeaking,
    duration: 15,
  });
  assert.equal(res15.level, 'C1');
  assert.equal(res15.cappedByDuration, false);

  const allWrong = scoreLevelTest({
    questions,
    answers: {},
    subscores: { fluency: 1, lexical: 1, grammar: 1, coherence: 1 },
    duration: 5,
  });
  assert.equal(allWrong.level, 'A1');

  assert.equal(mapScoreToCefr(20), 'A1');
  assert.equal(mapScoreToCefr(35), 'A2');
  assert.equal(mapScoreToCefr(55), 'B1');
  assert.equal(mapScoreToCefr(75), 'B2');
  assert.equal(mapScoreToCefr(90), 'C1');
});
