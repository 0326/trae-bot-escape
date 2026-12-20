import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameQuality, mobileRenderer } from '../web/game/quality.js';

test('PC and touch laptops keep full quality, phones and tablets adapt', () => {
  assert.equal(mobileRenderer({userAgent: 'Windows NT', maxTouchPoints: 10}, true), false);
  assert.equal(mobileRenderer({userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0}, false), false);
  assert.equal(mobileRenderer({userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5}, false), true);
  assert.equal(mobileRenderer({userAgent: 'Android'}, false), true);
  assert.equal(mobileRenderer({userAgent: 'iPhone'}, false), true);
});

test('only sustained frame pressure downgrades; recovery is gradual', () => {
  const q = new FrameQuality();
  const feed = (frames, ms) => {
    const transitions = [];
    for (let i = 0; i < frames; i++) {
      const next = q.sample(ms);
      if (next) transitions.push(next.scale);
    }
    return transitions;
  };
  assert.deepEqual(feed(250, 8), []);
  q.sample(500);
  assert.deepEqual(feed(200, 16), []);
  q.reset();
  assert.deepEqual(feed(25, 40), []);
  q.reset();
  assert.deepEqual(feed(100, 40), [0.84, 0.68]);
  assert.deepEqual(feed(500, 20), []);
  assert.deepEqual(feed(63 * 7, 16), []);
  assert.deepEqual(feed(63 * 9, 16), [0.84, 1]);
});
