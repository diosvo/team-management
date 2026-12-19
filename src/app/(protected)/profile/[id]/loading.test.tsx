import { renderWithUI } from '@/test/utilities';

import Loading from './loading';

describe('Loading', () => {
  test('mirrors the header, tab bar and two cards', () => {
    const { container } = renderWithUI(<Loading />);

    expect(container.querySelectorAll('.chakra-skeleton')).toHaveLength(6);
  });
});
