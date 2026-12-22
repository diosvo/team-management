import { revalidate } from '@/actions/cache';
import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteTestResultById,
  selectDates,
  selectExistingTestResults,
  selectTestResultByDate,
  updateTestResultById,
  upsertTestResults,
} from '@/db/test-result';
import type { InsertTestResult } from '@/drizzle/schema';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
} from '@/test/mocks/auth';
import {
  MOCK_TEST_RESULT,
  MOCK_TEST_RESULT_DATE,
  MOCK_TEST_RESULT_INPUT,
  MOCK_TEST_RESULT_RESPONSE,
} from '@/test/mocks/periodic-testing';

import {
  canCreateTestResult,
  createTestResult,
  getTestDates,
  getTestResult,
  removeTestResult,
  updateTestResult,
} from './test-result';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/test-result', () => ({
  selectDates: vi.fn(),
  selectExistingTestResults: vi.fn(),
  selectTestResultByDate: vi.fn(),
  testResultKey: (result: InsertTestResult) =>
    `${result.date ?? ''}|${result.player_id}|${result.type_id}`,
  updateTestResultById: vi.fn(),
  upsertTestResults: vi.fn(),
  deleteTestResultById: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    testResults: vi.fn(),
  },
}));

describe('permissions', () => {
  test('scopes to the periodic-testing resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('periodic-testing');
  });

  test('createTestResult requires create action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['create'],
      expect.objectContaining({ name: 'create' }),
    );
  });

  test('updateTestResultById requires edit action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['edit'],
      expect.objectContaining({ name: 'updateById' }),
    );
  });

  test('deleteTestResultById requires delete action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['delete'],
      expect.objectContaining({ name: 'deleteById' }),
    );
  });
});

describe('Test Result Actions', () => {
  const mockResult = {
    rows: [],
    rowCount: 1,
    oid: 0,
    fields: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('canCreateTestResult', () => {
    test('returns true for an authorized user', async () => {
      await expect(canCreateTestResult()).resolves.toBe(true);
    });
  });

  describe('getTestDates', () => {
    test('returns list of dates', async () => {
      vi.mocked(selectDates).mockResolvedValue([MOCK_TEST_RESULT_DATE]);

      const result = await getTestDates();

      expect(selectDates).toHaveBeenCalled();
      expect(result).toEqual([MOCK_TEST_RESULT_DATE]);
    });

    test('returns empty array when no dates exist', async () => {
      vi.mocked(selectDates).mockResolvedValue([]);

      const result = await getTestDates();

      expect(result).toEqual([]);
    });

    test('propagates errors from getDates', async () => {
      const message = 'Database error';
      vi.mocked(selectDates).mockRejectedValue(new Error(message));

      await expect(getTestDates()).rejects.toThrow(message);
    });
  });

  describe('getTestResult', () => {
    test('returns test result for a given date', async () => {
      vi.mocked(selectTestResultByDate).mockResolvedValue(
        MOCK_TEST_RESULT_RESPONSE,
      );

      const result = await getTestResult(MOCK_TEST_RESULT_DATE);

      expect(selectTestResultByDate).toHaveBeenCalledWith(
        MOCK_TEST_RESULT_DATE,
      );
      expect(result).toEqual(MOCK_TEST_RESULT_RESPONSE);
    });

    test('returns empty response when date is empty string', async () => {
      const result = await getTestResult('');

      expect(selectTestResultByDate).not.toHaveBeenCalled();
      expect(result).toEqual({ headers: [], players: [] });
    });

    test('propagates errors from getTestResultByDate', async () => {
      const message = 'Database error';
      vi.mocked(selectTestResultByDate).mockRejectedValue(new Error(message));

      await expect(getTestResult(MOCK_TEST_RESULT_DATE)).rejects.toThrow(
        message,
      );
    });
  });

  describe('createTestResult', () => {
    const keyOf = ({ date, player_id, type_id }: InsertTestResult) =>
      `${date ?? ''}|${player_id}|${type_id}`;
    const newResult: InsertTestResult = {
      ...MOCK_TEST_RESULT_INPUT,
      type_id: 'type-new',
    };

    test('creates new results when none exist', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());

      const result = await createTestResult([MOCK_TEST_RESULT_INPUT]);

      expect(selectExistingTestResults).toHaveBeenCalledWith([
        MOCK_TEST_RESULT_INPUT,
      ]);
      expect(upsertTestResults).toHaveBeenCalledWith([MOCK_TEST_RESULT_INPUT]);
      expect(result).toEqual({
        success: true,
        message: '1 created, 0 updated',
      });
    });

    test('updates existing results when they already exist', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(
        new Map([[keyOf(MOCK_TEST_RESULT_INPUT), MOCK_TEST_RESULT.result_id]]),
      );

      const result = await createTestResult([MOCK_TEST_RESULT_INPUT]);

      expect(selectExistingTestResults).toHaveBeenCalledWith([
        MOCK_TEST_RESULT_INPUT,
      ]);
      expect(upsertTestResults).toHaveBeenCalledWith([
        { ...MOCK_TEST_RESULT_INPUT, result_id: MOCK_TEST_RESULT.result_id },
      ]);
      expect(result).toEqual({
        success: true,
        message: '0 created, 1 updated',
      });
    });

    test('handles mixed create and update in batch', async () => {
      // only the first result exists; the second one is new
      vi.mocked(selectExistingTestResults).mockResolvedValue(
        new Map([[keyOf(MOCK_TEST_RESULT_INPUT), MOCK_TEST_RESULT.result_id]]),
      );

      const result = await createTestResult([
        MOCK_TEST_RESULT_INPUT,
        newResult,
      ]);

      // One call, so a failure can't leave half of them saved
      expect(upsertTestResults).toHaveBeenCalledTimes(1);
      expect(upsertTestResults).toHaveBeenCalledWith([
        newResult,
        { ...MOCK_TEST_RESULT_INPUT, result_id: MOCK_TEST_RESULT.result_id },
      ]);
      expect(result).toEqual({
        success: true,
        message: '1 created, 1 updated',
      });
    });

    test('keeps the last value when a cell is submitted twice', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());
      const corrected = { ...MOCK_TEST_RESULT_INPUT, result: '9.000' };

      await createTestResult([MOCK_TEST_RESULT_INPUT, corrected]);

      expect(upsertTestResults).toHaveBeenCalledWith([corrected]);
    });

    test('ignores a submitted id, which could name another row', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());

      await createTestResult([
        { ...MOCK_TEST_RESULT_INPUT, result_id: 'someone-elses-row' },
      ]);

      expect(upsertTestResults).toHaveBeenCalledWith([MOCK_TEST_RESULT_INPUT]);
    });

    test('returns error response when batch operation fails', async () => {
      const errorMessage = 'Insert failed';
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());
      vi.mocked(upsertTestResults).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await createTestResult([MOCK_TEST_RESULT_INPUT]);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });
  });

  describe('updateTestResultById', () => {
    const updateData: Partial<InsertTestResult> = {
      result_id: MOCK_TEST_RESULT.result_id,
      result: '5.000',
    };

    test('updates test result and revalidates cache', async () => {
      vi.mocked(updateTestResultById).mockResolvedValue({
        ...mockResult,
        command: 'UPDATE',
      });

      const result = await updateTestResult(updateData);

      expect(updateTestResultById).toHaveBeenCalledWith(updateData);
      expect(revalidate.testResults).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Test result updated successfully',
      });
    });

    test('returns error response when update fails', async () => {
      const errorMessage = 'Update failed';
      vi.mocked(updateTestResultById).mockRejectedValue(
        new Error(errorMessage),
      );
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await updateTestResult(updateData);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.testResults).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('handles database constraint errors', async () => {
      const pgError = 'Foreign key violation';
      vi.mocked(updateTestResultById).mockRejectedValue({ code: '23503' });
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: pgError,
        constraint: 'fk_test_result',
      });

      const result = await updateTestResult(updateData);

      expect(result).toEqual({
        success: false,
        message: pgError,
      });
    });
  });

  describe('deleteTestResultById', () => {
    test('deletes test result and revalidates cache', async () => {
      vi.mocked(deleteTestResultById).mockResolvedValue({
        ...mockResult,
        command: 'DELETE',
      });

      const result = await removeTestResult(MOCK_TEST_RESULT.result_id);

      expect(deleteTestResultById).toHaveBeenCalledWith(
        MOCK_TEST_RESULT.result_id,
      );
      expect(revalidate.testResults).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Test result deleted successfully',
      });
    });

    test('returns error response when delete fails', async () => {
      const errorMessage = 'Delete failed';
      vi.mocked(deleteTestResultById).mockRejectedValue(
        new Error(errorMessage),
      );
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await removeTestResult(MOCK_TEST_RESULT.result_id);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.testResults).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });
  });
});
