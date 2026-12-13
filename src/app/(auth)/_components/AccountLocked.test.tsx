import AccountLocked from './AccountLocked';

describe('AccountLocked', () => {
  const props = {
    name: 'Player',
    minutes: 15,
    url: 'https://example.com/forgot-password',
  };

  test('greets the owner and states the lock duration', () => {
    const html = AccountLocked(props);

    expect(html).toContain('Hi <strong>Player</strong>');
    expect(html).toContain('locked it for 15 minutes');
  });

  test('links to the forgot-password page', () => {
    expect(AccountLocked(props)).toContain(`href="${props.url}"`);
  });

  test('escapes the name', () => {
    const html = AccountLocked({ ...props, name: '<b>x</b>' });

    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<b>x</b>');
  });
});
