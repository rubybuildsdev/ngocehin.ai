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

test('LEVEL_TEST_MODES menyediakan 3 durasi resmi (5, 15, 30 menit)', () => {
  assert.equal(
    LEVEL_TEST_MODES.map((m) => m.durationMin).join(','),
    '5,15,30'
  );
  assert.equal(LEVEL_TEST_MODES[0].questionCount, 8);
  assert.equal(LEVEL_TEST_MODES[1].questionCount, 18);
  assert.equal(LEVEL_TEST_MODES[2].questionCount, 28);
  assert.equal(LEVEL_TEST_MODES[2].includesSpeaking, true);
});

test('getFallbackLevelTest menghasilkan jumlah soal sesuai durasi dan speakingPrompt khusus 30 menit', () => {
  const t5 = getFallbackLevelTest(5);
  const t15 = getFallbackLevelTest(15);
  const t30 = getFallbackLevelTest(30);

  assert.equal(t5.questions.length, 8);
  assert.equal(t5.speakingPrompt, undefined);
  assert.equal(t15.questions.length, 18);
  assert.equal(t15.speakingPrompt, undefined);
  assert.equal(t30.questions.length, 28);
  assert.ok(t30.speakingPrompt?.prompt);
});

test('scoreLevelTest memetakan skor ke CEFR A1-C1 secara akurat termasuk bobot speaking', () => {
  const { questions } = getFallbackLevelTest(5);

  const allWrong = scoreLevelTest(questions, {});
  assert.equal(allWrong.level, 'A1');
  assert.equal(allWrong.scorePct, 0);

  const allCorrectAnswers = Object.fromEntries(questions.map((q) => [q.id, q.correctIndex]));
  const allRight = scoreLevelTest(questions, allCorrectAnswers);
  assert.equal(allRight.level, 'C1');
  assert.equal(allRight.scorePct, 100);
  assert.equal(allRight.correctCount, 8);

  const withLowSpeaking = scoreLevelTest(questions, allCorrectAnswers, 20);
  assert.equal(withLowSpeaking.scorePct, 84);
  assert.equal(withLowSpeaking.level, 'C1');

  assert.equal(mapScoreToCefr(20), 'A1');
  assert.equal(mapScoreToCefr(35), 'A2');
  assert.equal(mapScoreToCefr(55), 'B1');
  assert.equal(mapScoreToCefr(75), 'B2');
  assert.equal(mapScoreToCefr(90), 'C1');
});
