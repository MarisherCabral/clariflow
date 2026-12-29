import { Attempts } from './attempts';

describe('sign-in limit', () => {
  it('blocks after five failures and unblocks after 15 minutes', () => {
    const attempts = new Attempts();
    for (let i = 0; i < 4; i++) attempts.fail('a', 0);
    expect(attempts.blocked('a', 1)).toBe(false);
    attempts.fail('a', 0);
    expect(attempts.blocked('a', 1)).toBe(true);
    expect(attempts.blocked('a', 15 * 60_000)).toBe(false);
  });
});
