/* Tests of the stable callback calling the latest version of a function.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {useLatestCallback} from '../hooks/useLatestCallback';

let stable;
function Screen({value}) {
  stable = useLatestCallback(() => value);
  return null;
}

it('keeps the same function and calls the latest version', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let tree;
  act(() => {
    tree = renderer.create(<Screen value={1} />);
  });
  const first = stable;
  expect(first()).toBe(1);

  act(() => tree.update(<Screen value={2} />));
  expect(stable).toBe(first);
  expect(first()).toBe(2);
  act(() => tree.unmount());
});
