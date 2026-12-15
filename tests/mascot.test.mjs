import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const mascotPath = path.join(rootDir, 'src/lib/mascot.ts');

async function loadMascotModule() {
  const { default: ts } = await import('typescript');
  const require = createRequire(import.meta.url);
  const source = fs.readFileSync(mascotPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: mascotPath,
  });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    require,
    __filename: mascotPath,
    __dirname: path.dirname(mascotPath),
    process,
    console,
  });
  return mod.exports;
}

const { resolveMascotExpression, computeSpeechMorph } = await loadMascotModule();

test('resolveMascotExpression menghasilkan ekspresi hangat untuk persona baik dan happyArc saat tap', () => {
  const idleExpr = resolveMascotExpression({ state: 'idle', persona: 'baik' });
  assert.equal(idleExpr.mood, 'friendly');
  assert.equal(idleExpr.isFiery, false);
  assert.equal(idleExpr.showBlush, true);
  assert.equal(idleExpr.eyebrowMode, 'gentle');
  assert.equal(idleExpr.eyeShape, 'pill');
  assert.equal(idleExpr.mouthVariant, 'smile');
  assert.equal(idleExpr.flameIntensity, 0);

  const tappedExpr = resolveMascotExpression({
    state: 'idle',
    persona: 'baik',
    tapReaction: true,
  });
  assert.equal(tappedExpr.eyeShape, 'happyArc');
  assert.equal(tappedExpr.eyebrowMode, 'raised');
  assert.equal(tappedExpr.mouthVariant, 'bigSmile');
});

test('resolveMascotExpression mengaktifkan mode berapi untuk persona marah dan state panic', () => {
  const marahIdle = resolveMascotExpression({ state: 'idle', persona: 'marah' });
  assert.equal(marahIdle.mood, 'angry');
  assert.equal(marahIdle.isFiery, true);
  assert.equal(marahIdle.showBlush, false);
  assert.equal(marahIdle.eyebrowMode, 'angry');
  assert.equal(marahIdle.eyeShape, 'squint');
  assert.equal(marahIdle.mouthVariant, 'angryFrown');
  assert.equal(marahIdle.flameIntensity, 1);

  const marahSpeak = resolveMascotExpression({ state: 'speaking', persona: 'marah' });
  assert.equal(marahSpeak.isAngrySpeech, true);
  assert.equal(marahSpeak.mouthVariant, 'speakAngry');
  assert.equal(marahSpeak.flameIntensity, 2);

  const panicBaik = resolveMascotExpression({ state: 'panic', persona: 'baik' });
  assert.equal(panicBaik.mood, 'panic');
  assert.equal(panicBaik.isFiery, true);
  assert.equal(panicBaik.eyebrowMode, 'angry');
  assert.equal(panicBaik.eyeShape, 'wide');
  assert.equal(panicBaik.mouthVariant, 'speakAngry');
  assert.equal(panicBaik.flameIntensity, 2);
});

test('resolveMascotExpression memberi ekspresi smug/side-eye untuk sarkas dan fokus tenang untuk netral', () => {
  const sarkas = resolveMascotExpression({ state: 'idle', persona: 'sarkas' });
  assert.equal(sarkas.mood, 'smug');
  assert.equal(sarkas.eyebrowMode, 'smug');
  assert.equal(sarkas.eyeShape, 'smugHalf');
  assert.equal(sarkas.mouthVariant, 'smirk');
  assert.ok(sarkas.defaultGaze.x > 0);

  const netral = resolveMascotExpression({ state: 'idle', persona: 'netral' });
  assert.equal(netral.mood, 'calm');
  assert.equal(netral.eyebrowMode, 'flat');
  assert.equal(netral.mouthVariant, 'neutralLine');
  assert.equal(netral.showBlush, false);
});

test('resolveMascotExpression merespons Push-to-Talk aktif dan state paused/connecting', () => {
  const ptt = resolveMascotExpression({
    state: 'listening',
    persona: 'baik',
    isPttActive: true,
  });
  assert.equal(ptt.eyebrowMode, 'raised');
  assert.equal(ptt.mouthVariant, 'bigSmile');

  const paused = resolveMascotExpression({ state: 'paused', persona: 'marah' });
  assert.equal(paused.eyeShape, 'closed');
  assert.equal(paused.eyebrowMode, 'none');
  assert.equal(paused.mouthVariant, 'sleepy');
  assert.equal(paused.showBlush, false);

  const connecting = resolveMascotExpression({ state: 'connecting', persona: 'baik' });
  assert.equal(connecting.mouthVariant, 'thinking');
  assert.ok(connecting.defaultGaze.y < 0);
});

test('computeSpeechMorph menghitung skala lip-sync dan menjaga batas aman untuk RMS ekstrem', () => {
  const quiet = computeSpeechMorph(0, false);
  const loud = computeSpeechMorph(0.5, false);
  const angryLoud = computeSpeechMorph(0.5, true);
  const invalid = computeSpeechMorph(Number.NaN, false);

  assert.ok(loud.mouthScaleY > quiet.mouthScaleY);
  assert.ok(loud.mouthScaleX > quiet.mouthScaleX);
  assert.ok(loud.ringScale > quiet.ringScale);
  assert.ok(angryLoud.mouthScaleX > loud.mouthScaleX);
  assert.equal(invalid.mouthScaleY, quiet.mouthScaleY);
});
