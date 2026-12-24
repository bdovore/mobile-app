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

// Queue of the requests to the server: at most MaxConcurrentRequests at once,
// the interactive ones (screen shown, change asked by the user) before the
// background ones (next pages of a list, collection sync...).
// Without it, a burst of requests (e.g. adding all the albums of a serie) was
// queued by the system, while their timeout was already running: the last
// ones could time out before being sent.
// After a network error, the queue is paused: the waiting requests (and the
// retries of the failed ones) are sent together once the network is probably
// back, after a delay growing with the errors in a row, or at once when the
// system tells the connection is back (resumeRequests).

export const MaxConcurrentRequests = 4;

export const Priority = Object.freeze({interactive: 0, background: 1});

// Delays of the pause after network errors in a row
export const PauseDelays = [1000, 2000, 4000, 8000];

let running = 0;
let paused = false;
let pauseTimer = null;
let errorsInRow = 0;
// Waiting requests, by priority: [{grant, cancel}]
const waiting = [[], []];

const abortError = () => {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
};

const next = () => {
  while (!paused && running < MaxConcurrentRequests) {
    const queue = waiting.find(requests => requests.length > 0);
    if (!queue) {
      return;
    }
    queue.shift().grant();
  }
};

// Waits for a free slot: resolves to the function to call once the request is
// done (it may be called several times). Rejected with an AbortError if
// 'signal' is aborted meanwhile.
export function acquireSlot({priority = Priority.interactive, signal} = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const queue = waiting[priority] ?? waiting[Priority.interactive];
    const request = {
      grant: () => {
        signal?.removeEventListener('abort', request.cancel);
        running++;
        let released = false;
        resolve(() => {
          if (!released) {
            released = true;
            running--;
            next();
          }
        });
      },
      cancel: () => {
        const index = queue.indexOf(request);
        if (index >= 0) {
          queue.splice(index, 1);
          reject(abortError());
        }
      },
    };
    signal?.addEventListener('abort', request.cancel);
    queue.push(request);
    next();
  });
}

// Runs 'task' (returning a promise) once a slot is free, and frees it when
// the promise is settled
export async function schedule(task, options) {
  const release = await acquireSlot(options);
  try {
    return await task();
  } finally {
    release();
  }
}

// A request could not reach the server: the queue is paused
export function reportNetworkError() {
  if (paused) {
    return;
  }
  paused = true;
  const delay = PauseDelays[Math.min(errorsInRow, PauseDelays.length - 1)];
  errorsInRow++;
  pauseTimer = setTimeout(resumeRequests, delay);
}

// A request reached the server: the next error pauses the queue again for
// the shortest delay
export function reportServerReached() {
  errorsInRow = 0;
}

// The network is probably back: the waiting requests are sent
export function resumeRequests() {
  clearTimeout(pauseTimer);
  pauseTimer = null;
  if (paused) {
    paused = false;
    next();
  }
}

// State of the queue, for the tests
export function getNetworkState() {
  return {
    running,
    waiting: waiting.reduce((total, requests) => total + requests.length, 0),
    paused,
  };
}

// Back to the initial state, for the tests
export function resetNetworkPause() {
  resumeRequests();
  errorsInRow = 0;
}
