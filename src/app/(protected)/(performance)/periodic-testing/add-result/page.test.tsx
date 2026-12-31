import { canCreateTestResult } from '@/actions/test-result';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import AddTestResultPage, { generateMetadata } from './page';

vi.mock('@/actions/test-result', () => ({
  canCreateTestResult: vi.fn(),
  getTestDates: vi.fn().mockResolvedValue([]),
}));

// The interactive client is covered by its own test; render a marker here.
vi.mock('./_components/AddTestResultPageClient', () => ({
  default: () => <div data-testid="client" />,
}));

describe('AddTestResultPage', () => {
  const mockCanCreate = vi.mocked(canCreateTestResult);

  const setup = async () => renderWithUI(await AddTestResultPage());

  setupTestLifecycle();

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe('Upsert Result');
    expect(metadata.description).toBe('Add or update periodic test results.');
  });

  test('renders the title and the client when creation is allowed', async () => {
    mockCanCreate.mockResolvedValue(true);

    await setup();

    expect(screen.getByText('Upsert Result')).toBeInTheDocument();
    expect(screen.getByTestId('client')).toBeInTheDocument();
  });

  test('forbids access when creation is not allowed', async () => {
    mockCanCreate.mockResolvedValue(false);

    // `forbidden()` is mocked in the test setup to throw.
    await expect(AddTestResultPage()).rejects.toThrow('FORBIDDEN');
  });
});
