import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const dir = new URL('../public/senate-hearing/', import.meta.url);
const files = readdirSync(dir);
const runtime = files.find(name => name.startsWith('runtime.'));
const { playLine, holdSpeech, cancelSpeech, useTranscript, finalSilenceMs, warmLine, takeLine } = await import(new URL(runtime, dir));

test('both language bundles load the same runtime and reference current fingerprints', () => {
  const html = readFileSync(new URL('index.html', dir), 'utf8');
  for (const prefix of ['game.en.', 'game.zh.', 'menu.', 'runtime.']) {
    const name = files.find(file => file.startsWith(prefix));
    const data = readFileSync(new URL(name, dir));
    assert.equal(name.split('.').at(-2), createHash('sha256').update(data).digest('hex').slice(0,10));
    if (prefix !== 'runtime.') assert.ok(html.includes(name));
    if (prefix.startsWith('game.')) assert.ok(data.includes(runtime));
  }
});

function clip() {
  return {
    currentTime: 0,
    paused: true,
    async play() { this.paused = false; this.onplaying(); },
    pause() { this.paused = true; },
  };
}

test('recess preserves position and signals speech start just once', async () => {
  const media = clip();
  let starts = 0;
  const result = playLine(media, () => starts++);
  media.currentTime = 1.25;
  holdSpeech(true);
  assert.ok(media.paused);
  holdSpeech(false);
  assert.equal(media.paused, false);
  assert.equal(media.currentTime, 1.25);
  assert.equal(starts, 1);
  media.onended();
  assert.ok((await result).ok);
});

test('a voice response arriving during recess waits and can be cancelled', async () => {
  holdSpeech(true);
  const media = clip();
  const result = playLine(media);
  assert.ok(media.paused);
  cancelSpeech();
  holdSpeech(false);
  assert.equal((await result).ok, false);
  assert.ok(media.paused);
});

test('live words follow by 200 ms and cannot leak into the next turn', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const shown = [];
  const [, show] = useTranscript({
    useState: () => ['', text => shown.push(text)],
    useRef: current => ({current}),
    useEffect: () => {},
  });
  show('first');
  t.mock.timers.tick(100);
  show('first second');
  t.mock.timers.tick(99);
  assert.deepEqual(shown, []);
  t.mock.timers.tick(1);
  assert.deepEqual(shown, ['first']);
  show('');
  t.mock.timers.tick(500);
  assert.deepEqual(shown, ['first', '']);
});

test('complete sentences send sooner while unfinished thoughts keep their grace period', () => {
  assert.equal(finalSilenceMs('That is correct.', 3, false), 1150);
  assert.equal(finalSilenceMs('Yes.', 1, false), 1550);
  assert.equal(finalSilenceMs('I was going to', 4, false), 2100);
  assert.equal(finalSilenceMs('I think…', 2, false), 2600);
  assert.equal(finalSilenceMs('Yes', 1, true), 1050);
});

test('preparing a line twice reuses one download and failed media is replaced', () => {
  const original = globalThis.Audio;
  const downloads = [];
  globalThis.Audio = class {
    constructor(url) { this.url = url; downloads.push(this); }
  };
  try {
    warmLine('one');
    warmLine('one');
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].preload, 'auto');
    assert.equal(takeLine('one'), downloads[0]);
    warmLine('two');
    downloads[1].error = {};
    assert.notEqual(takeLine('two'), downloads[1]);
  } finally {
    if (original) globalThis.Audio = original;
    else delete globalThis.Audio;
  }
});
