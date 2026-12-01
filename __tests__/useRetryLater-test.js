/* Tests of the delayed retry of a screen fetch (useRetryLater).
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {useRetryLater} from '../hooks/useRetryLater';

let retry;
function Screen({callback}) {
  retry = useRetryLater(callback, 2000);
  return null;
}

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const render = (callback) => {
  let tree;
  act(() => {
    tree = renderer.create(<Screen callback={callback} />);
  });
  return tree;
};

it('calls the latest callback once, and can be planned again after it ran', () => {
  const first = jest.fn();
  const latest = jest.fn();
  const tree = render(first);

  retry();
  retry();   // ignored: a call is already planned
  act(() => tree.update(<Screen callback={latest} />));
  jest.advanceTimersByTime(2000);
  expect(first).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledTimes(1);

  // Planned again once the previous call ran
  retry();
  jest.advanceTimersByTime(2000);
  expect(latest).toHaveBeenCalledTimes(2);
});

it('cancels the planned call when the screen is unmounted', () => {
  const callback = jest.fn();
  const tree = render(callback);

  retry();
  act(() => tree.unmount());
  jest.advanceTimersByTime(2000);
  expect(callback).not.toHaveBeenCalled();
});
