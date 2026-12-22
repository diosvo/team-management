import { revalidate } from '@/actions/cache';
import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteTestResultById,
  insertTestResult,
  selectDates,
  selectExistingTestResults,
  selectTestResultByDate,
  updateTestResultById,
  updateTestResults,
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
  insertTestResult: vi.fn(),
  updateTestResultById: vi.fn(),
  updateTestResults: vi.fn(),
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
    const resultInput = {
      ...MOCK_TEST_RESULT_INPUT,
      type_id: '11111111-1111-4111-8111-111111111111',
      date: MOCK_TEST_RESULT_DATE,
    };
    const newResult = {
      ...resultInput,
      type_id: '22222222-2222-4222-8222-222222222222',
    };

    test('refuses invalid values without saving', async () => {
      const result = await createTestResult([{ ...resultInput, result: '-1' }]);

      expect(selectExistingTestResults).not.toHaveBeenCalled();
      expect(insertTestResult).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('creates new results when none exist', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());
      vi.mocked(insertTestResult).mockResolvedValue({
        ...mockResult,
        command: 'INSERT',
      });

      const result = await createTestResult([resultInput]);

      expect(selectExistingTestResults).toHaveBeenCalledWith([resultInput]);
      expect(insertTestResult).toHaveBeenCalledWith([resultInput]);
      expect(updateTestResults).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: '1 created, 0 updated',
      });
    });

    test('updates existing results when they already exist', async () => {
      vi.mocked(selectExistingTestResults).mockResolvedValue(
        new Map([[keyOf(resultInput), MOCK_TEST_RESULT.result_id]]),
      );
      vi.mocked(updateTestResults).mockResolvedValue([
        { ...mockResult, command: 'UPDATE' },
      ]);

      const result = await createTestResult([resultInput]);

      expect(selectExistingTestResults).toHaveBeenCalledWith([resultInput]);
      expect(updateTestResults).toHaveBeenCalledWith([
        { ...resultInput, result_id: MOCK_TEST_RESULT.result_id },
      ]);
      expect(insertTestResult).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: '0 created, 1 updated',
      });
    });

    test('handles mixed create and update in batch', async () => {
      // only the first result exists; the second one is new
      vi.mocked(selectExistingTestResults).mockResolvedValue(
        new Map([[keyOf(resultInput), MOCK_TEST_RESULT.result_id]]),
      );
      vi.mocked(updateTestResults).mockResolvedValue([
        { ...mockResult, command: 'UPDATE' },
      ]);
      vi.mocked(insertTestResult).mockResolvedValue({
        ...mockResult,
        command: 'INSERT',
      });

      const result = await createTestResult([resultInput, newResult]);

      expect(insertTestResult).toHaveBeenCalledWith([newResult]);
      expect(updateTestResults).toHaveBeenCalledWith([
        { ...resultInput, result_id: MOCK_TEST_RESULT.result_id },
      ]);
      expect(result).toEqual({
        success: true,
        message: '1 created, 1 updated',
      });
    });

    test('returns error response when batch operation fails', async () => {
      const errorMessage = 'Insert failed';
      vi.mocked(selectExistingTestResults).mockResolvedValue(new Map());
      vi.mocked(insertTestResult).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await createTestResult([resultInput]);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });
  });

  describe('updateTestResultById', () => {
    const updateData = {
      result_id: '33333333-3333-4333-8333-333333333333',
      result: '5.000',
    };

    test('refuses invalid values without saving', async () => {
      const result = await updateTestResult({ ...updateData, result: '' });

      expect(updateTestResultById).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('changes the score only', async () => {
      await updateTestResult({ ...MOCK_TEST_RESULT, ...updateData });

      expect(updateTestResultById).toHaveBeenCalledWith(updateData);
    });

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
