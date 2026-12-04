import { getTemplates } from '@/actions/session-template';
import { MOCK_TEMPLATE } from '@/test/mocks/session-template';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import SessionTemplatesPage, { generateMetadata } from './page';

vi.mock('@/actions/session-template', () => ({ getTemplates: vi.fn() }));

vi.mock('./_components/TemplatesHeader', () => ({
  default: () => <div data-testid="header" />,
}));
vi.mock('./_components/TemplatesTable', () => ({
  default: ({ data }: { data: Array<unknown> }) => (
    <div data-testid="table">{data.length}</div>
  ),
}));

describe('SessionTemplatesPage', () => {
  setupTestLifecycle();

  test('exposes page metadata', async () => {
    expect((await generateMetadata()).title).toBe('Session Templates');
  });

  test('lists the team templates', async () => {
    vi.mocked(getTemplates).mockResolvedValue([MOCK_TEMPLATE]);

    renderWithUI(await SessionTemplatesPage());

    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('table')).toHaveTextContent('1');
  });
});
