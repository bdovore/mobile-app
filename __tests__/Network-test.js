/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import {
  acquireSlot,
  getNetworkState,
  MaxConcurrentRequests,
  PauseDelays,
  Priority,
  reportNetworkError,
  reportServerReached,
  resetNetworkPause,
  resumeRequests,
  schedule,
} from '../api/Network';

const flush = () =>
  new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));

// Request whose end is decided by the test
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
};

afterEach(async () => {
  jest.useRealTimers();
  resetNetworkPause();
  await flush();
  expect(getNetworkState()).toEqual({running: 0, waiting: 0, paused: false});
});

it('runs at most MaxConcurrentRequests requests at once', async () => {
  expect(MaxConcurrentRequests).toBe(4);
  const requests = Array.from({length: 6}, deferred);
  const started = [];
  const results = requests.map((request, i) =>
    schedule(() => {
      started.push(i);
      return request.promise;
    }),
  );
  await flush();
  expect(started).toEqual([0, 1, 2, 3]);
  expect(getNetworkState()).toMatchObject({running: 4, waiting: 2});

  requests[2].resolve('c');
  await flush();
  expect(started).toEqual([0, 1, 2, 3, 4]);

  // A failed request frees its slot too
  const failed = expect(results[0]).rejects.toThrow('Erreur');
  requests[0].reject(new Error('Erreur'));
  await flush();
  expect(started).toEqual([0, 1, 2, 3, 4, 5]);

  [1, 3, 4, 5].forEach(i => requests[i].resolve(i));
  await expect(results[2]).resolves.toBe('c');
  await failed;
  await expect(results[5]).resolves.toBe(5);
});

it('runs the interactive requests before the background ones', async () => {
  const blocking = Array.from({length: 4}, deferred);
  blocking.forEach(request => schedule(() => request.promise));
  const started = [];
  const later = (name, priority) =>
    schedule(
      () => {
        started.push(name);
        return Promise.resolve();
      },
      {priority},
    );
  const done = [
    later('page 2', Priority.background),
    later('page 3', Priority.background),
    later('écran', Priority.interactive),
  ];
  await flush();
  expect(started).toEqual([]);

  blocking.forEach(request => request.resolve());
  await Promise.all(done);
  expect(started).toEqual(['écran', 'page 2', 'page 3']);
});

it('removes a waiting request from the queue when it is aborted', async () => {
  const blocking = Array.from({length: 4}, deferred);
  blocking.forEach(request => schedule(() => request.promise));
  const controller = new AbortController();
  const task = jest.fn(() => Promise.resolve());
  const aborted = schedule(task, {signal: controller.signal});
  await flush();
  expect(getNetworkState().waiting).toBe(1);

  controller.abort();
  await expect(aborted).rejects.toMatchObject({name: 'AbortError'});
  expect(getNetworkState().waiting).toBe(0);

  blocking.forEach(request => request.resolve());
  await flush();
  expect(task).not.toHaveBeenCalled();

  // Already aborted: not queued
  await expect(acquireSlot({signal: controller.signal})).rejects.toMatchObject({
    name: 'AbortError',
  });
});

it('frees a slot only once', async () => {
  const release = await acquireSlot();
  expect(getNetworkState().running).toBe(1);
  release();
  release();
  expect(getNetworkState().running).toBe(0);
});

describe('pause after a network error', () => {
  const started = [];
  const request = name =>
    schedule(() => {
      started.push(name);
      return Promise.resolve();
    });

  beforeEach(() => {
    started.length = 0;
    jest.useFakeTimers();
  });

  it('keeps the requests waiting until the end of the pause', async () => {
    reportNetworkError();
    expect(getNetworkState().paused).toBe(true);
    const done = [request('a'), request('b')];
    await flush();
    expect(started).toEqual([]);

    jest.advanceTimersByTime(PauseDelays[0]);
    await Promise.all(done);
    expect(started).toEqual(['a', 'b']);
    expect(getNetworkState().paused).toBe(false);
  });

  it('pauses longer after errors in a row, up to the longest delay', async () => {
    const pauseLength = async () => {
      reportNetworkError();
      let length = 0;
      while (getNetworkState().paused) {
        jest.advanceTimersByTime(500);
        length += 500;
      }
      return length;
    };
    expect(await pauseLength()).toBe(1000);
    expect(await pauseLength()).toBe(2000);
    expect(await pauseLength()).toBe(4000);
    expect(await pauseLength()).toBe(8000);
    expect(await pauseLength()).toBe(8000);
    // Once the server is reached, the shortest delay again
    reportServerReached();
    expect(await pauseLength()).toBe(1000);
  });

  it('sends the waiting requests at once when the connection is back', async () => {
    reportNetworkError();
    reportNetworkError(); // Already paused: no longer pause
    const done = request('a');
    await flush();
    expect(started).toEqual([]);
    resumeRequests();
    await done;
    expect(started).toEqual(['a']);
  });

  it('lets the requests already sent finish', async () => {
    let finish;
    const running = schedule(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    await flush();
    reportNetworkError();
    finish('ok');
    await expect(running).resolves.toBe('ok');
    expect(getNetworkState().running).toBe(0);
  });
});
