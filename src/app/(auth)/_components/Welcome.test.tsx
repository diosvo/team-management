import { MOCK_USER } from '@/test/mocks/user';

import Welcome from './Welcome';

describe('Welcome', () => {
  const mockProps = {
    name: MOCK_USER.name,
    url: 'https://example.com/reset-password?token=abc123',
  };

  test('returns a string', () => {
    const result = Welcome(mockProps);

    expect(typeof result).toBe('string');
  });

  test('includes the user name in the greeting', () => {
    const result = Welcome(mockProps);

    expect(result).toContain(`Hi <strong>${mockProps.name}</strong>`);
  });

  test('includes the reset password URL in the button', () => {
    const result = Welcome(mockProps);

    expect(result).toContain(`href="${mockProps.url}"`);
  });

  test('includes the call-to-action button text', () => {
    const result = Welcome(mockProps);

    expect(result).toContain('Create password');
  });

  test.each([
    'Welcome to Saigon Rovers',
    "You've been added to Saigon Rovers Basketball Club.",
    'See upcoming trainings and matches',
    'Keep track of attendance and test results',
    'Find club documents, photos and videos',
    'Create a password to get started.',
  ])('introduces the club: %s', (text) => {
    expect(Welcome(mockProps)).toContain(text);
  });

  test('includes the link expiry notice', () => {
    const result = Welcome(mockProps);

    expect(result).toContain('This link will be valid for 1 hour.');
  });

  test('wraps content with EmailLayout structure', () => {
    const result = Welcome(mockProps);

    // Should contain EmailLayout wrapper elements
    expect(result).toContain('max-width: 560px');
    expect(result).toContain('Saigon Rovers Basketball Club');
  });

  test('renders button with correct styles', () => {
    const result = Welcome(mockProps);

    expect(result).toContain('background-color: #8c271e');
    expect(result).toContain('color: white');
  });

  test('handles special characters in name', () => {
    const result = Welcome({
      name: "O'Connor & Smith",
      url: mockProps.url,
    });

    expect(result).toContain("O'Connor & Smith");
  });

  test('handles URLs with query parameters', () => {
    const urlWithParams =
      'https://example.com/reset?token=xyz&userId=123&expires=2024-12-31';
    const result = Welcome({
      name: mockProps.name,
      url: urlWithParams,
    });

    expect(result).toContain(`href="${urlWithParams}"`);
  });
});
