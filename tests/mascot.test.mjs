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
const shopPath = path.join(rootDir, 'src/lib/shop.ts');

async function loadTsModule(filePath) {
  const { default: ts } = await import('typescript');
  const require = createRequire(import.meta.url);
  const source = fs.readFileSync(filePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filePath,
  });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    require,
    __filename: filePath,
    __dirname: path.dirname(filePath),
    process,
    console,
  });
  return mod.exports;
}

const { resolveMascotExpression, computeSpeechMorph } = await loadTsModule(mascotPath);
const { getPersonaMascotStyle, refundRemovedSkinsFromState } = await loadTsModule(shopPath);

test('resolveMascotExpression tidak memunculkan efek saat idle dan memicu efek saat speaking/tap/panic/preview', () => {
  const idleBaik = resolveMascotExpression({ state: 'idle', persona: 'baik' });
  assert.equal(idleBaik.showEffect, false);
  assert.equal(idleBaik.eyeShape, 'pill');
  assert.equal(idleBaik.mouthVariant, 'smile');

  const tappedBaik = resolveMascotExpression({
    state: 'idle',
    persona: 'baik',
    tapReaction: true,
  });
  assert.equal(tappedBaik.showEffect, true);
  assert.equal(tappedBaik.eyeShape, 'happyArc');
  assert.equal(tappedBaik.mouthVariant, 'bigSmile');

  const idleMarah = resolveMascotExpression({ state: 'idle', persona: 'marah' });
  assert.equal(idleMarah.showEffect, false);
  assert.equal(idleMarah.flameIntensity, 0);
  assert.equal(idleMarah.eyeShape, 'angrySlant');

  const speakMarah = resolveMascotExpression({ state: 'speaking', persona: 'marah' });
  assert.equal(speakMarah.showEffect, true);
  assert.equal(speakMarah.flameIntensity, 2);
  assert.equal(speakMarah.mouthVariant, 'speakAngry');

  const previewSarkas = resolveMascotExpression({
    state: 'idle',
    persona: 'sarkas',
    previewBurst: true,
  });
  assert.equal(previewSarkas.showEffect, true);
  assert.equal(previewSarkas.eyeShape, 'smugHalf');
  assert.equal(previewSarkas.mouthVariant, 'smirk');
});

test('getPersonaMascotStyle memetakan Baik=Biru, Netral=Hijau, Sarkas=Ungu, Marah=Merah', () => {
  assert.equal(getPersonaMascotStyle('baik').borderHex, '#38BDF8');
  assert.equal(getPersonaMascotStyle('netral').borderHex, '#10B981');
  assert.equal(getPersonaMascotStyle('sarkas').borderHex, '#8B5CF6');
  assert.equal(getPersonaMascotStyle('marah').borderHex, '#EF4444');
});

test('refundRemovedSkinsFromState mengembalikan XP skin yang dihapus dari Shop', () => {
  const { next, refundedXp } = refundRemovedSkinsFromState({
    spentXp: 250,
    unlockedIds: ['skin-sky', 'skin-emerald', 'skin-violet', 'acc-crown'],
    equippedSkin: 'skin-violet',
    equippedAccessory: 'acc-crown',
    equippedBorder: 'border-none',
  });
  assert.equal(refundedXp, 200);
  assert.equal(next.spentXp, 50);
  assert.equal(next.equippedSkin, 'skin-sky');
  assert.equal(next.unlockedIds.includes('acc-crown'), true);
  assert.equal(next.unlockedIds.includes('skin-emerald'), false);
});

test('computeSpeechMorph menghitung skala lip-sync dengan batas aman', () => {
  const quiet = computeSpeechMorph(0, false);
  const loud = computeSpeechMorph(0.5, false);
  assert.ok(loud.mouthScaleY > quiet.mouthScaleY);
  assert.ok(loud.ringScale > quiet.ringScale);
});
