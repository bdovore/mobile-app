/* Tests of the offline login rule: offline, only the last account used can be
 * accessed (a typo in the pseudo must not reset the local database).
 */

import { isOfflineLoginAllowed } from '../api/LoginHelpers';

describe('offline login', () => {
  it('allows the last account used', () => {
    expect(isOfflineLoginAllowed('jean', 'secret', 'jean', 'secret')).toBe(true);
  });

  it('refuses another pseudo, including a different case', () => {
    expect(isOfflineLoginAllowed('paul', 'secret', 'jean', 'secret')).toBe(false);
    expect(isOfflineLoginAllowed('Jean', 'secret', 'jean', 'secret')).toBe(false);
  });

  it('refuses a wrong password', () => {
    expect(isOfflineLoginAllowed('jean', 'secrte', 'jean', 'secret')).toBe(false);
  });

  it('allows any account when none was used before', () => {
    expect(isOfflineLoginAllowed('jean', 'secret', null, null)).toBe(true);
    expect(isOfflineLoginAllowed('jean', 'secret', '', '')).toBe(true);
  });

  it('allows the last account when no password was saved', () => {
    expect(isOfflineLoginAllowed('jean', 'whatever', 'jean', null)).toBe(true);
  });
});
