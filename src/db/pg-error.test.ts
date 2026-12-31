vi.unmock('@/db/pg-error');
vi.unmock('drizzle-orm');

import { DrizzleError, DrizzleQueryError } from 'drizzle-orm';
import { isUndefined } from 'es-toolkit';
import { DatabaseError } from 'pg';

import { getDbErrorMessage, isUniqueViolation, PgErrorCode } from './pg-error';

type Options = Partial<{
  constraint: string;
  column: string;
  message: string;
}>;

const createDatabaseError = (
  code: string | undefined,
  options: Options = {},
): DatabaseError => {
  const err = new DatabaseError(
    options.message ?? 'Database error',
    100,
    'error',
  );
  err.code = code;
  if (!isUndefined(options.constraint)) err.constraint = options.constraint;
  if (!isUndefined(options.column)) err.column = options.column;
  return err;
};

const createQueryError = (
  code: string | undefined,
  options: Options = {},
): DrizzleQueryError =>
  new DrizzleQueryError('SELECT 1', [], createDatabaseError(code, options));

describe('PgErrorCode', () => {
  test.each([
    // Integrity constraint violations — drive the PostgresErrorHandlers map
    ['UNIQUE_VIOLATION', PgErrorCode.UNIQUE_VIOLATION, '23505'],
    ['FOREIGN_KEY_VIOLATION', PgErrorCode.FOREIGN_KEY_VIOLATION, '23503'],
    ['RESTRICT_VIOLATION', PgErrorCode.RESTRICT_VIOLATION, '23001'],
    ['CHECK_VIOLATION', PgErrorCode.CHECK_VIOLATION, '23514'],
    ['NOT_NULL_VIOLATION', PgErrorCode.NOT_NULL_VIOLATION, '23502'],
    // Schema/syntax errors
    ['UNDEFINED_COLUMN', PgErrorCode.UNDEFINED_COLUMN, '42703'],
    ['UNDEFINED_TABLE', PgErrorCode.UNDEFINED_TABLE, '42P01'],
    ['SYNTAX_ERROR', PgErrorCode.SYNTAX_ERROR, '42601'],
    // Transaction & connection errors
    [
      'INVALID_TRANSACTION_STATE',
      PgErrorCode.INVALID_TRANSACTION_STATE,
      '25000',
    ],
    ['SERIALIZATION_FAILURE', PgErrorCode.SERIALIZATION_FAILURE, '40001'],
    ['CONNECTION_FAILURE', PgErrorCode.CONNECTION_FAILURE, '08006'],
    // A few others for breadth
    ['SUCCESSFUL_COMPLETION', PgErrorCode.SUCCESSFUL_COMPLETION, '00000'],
    ['DEADLOCK_DETECTED', PgErrorCode.DEADLOCK_DETECTED, '40P01'],
    ['OUT_OF_MEMORY', PgErrorCode.OUT_OF_MEMORY, '53200'],
  ])('%s → %s', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });
});

describe('getDbErrorMessage', () => {
  describe('DrizzleQueryError with a DatabaseError cause', () => {
    describe('UNIQUE_VIOLATION (23505)', () => {
      const message = 'A duplicate entry was found for a unique field.';

      test('returns the constraint name when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.UNIQUE_VIOLATION, {
              constraint: 'users_email_unique',
            }),
          ),
        ).toEqual({ message, constraint: 'users_email_unique' });
      });

      test('returns null constraint when not set', () => {
        expect(
          getDbErrorMessage(createQueryError(PgErrorCode.UNIQUE_VIOLATION)),
        ).toEqual({
          message,
          constraint: null,
        });
      });
    });

    describe('FOREIGN_KEY_VIOLATION (23503)', () => {
      const message =
        'A foreign key constraint was violated. The referenced record may not exist.';

      test('returns the constraint name when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.FOREIGN_KEY_VIOLATION, {
              constraint: 'orders_user_id_fkey',
            }),
          ),
        ).toEqual({
          message,
          constraint: 'orders_user_id_fkey',
        });
      });

      test('returns null constraint when not set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.FOREIGN_KEY_VIOLATION),
          ),
        ).toEqual({
          message,
          constraint: null,
        });
      });
    });

    describe('RESTRICT_VIOLATION (23001)', () => {
      const message =
        'This record is still referenced by other records and cannot be modified.';

      test('returns the constraint name when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.RESTRICT_VIOLATION, {
              constraint: 'test_result_type_id_test_type_type_id_fk',
            }),
          ),
        ).toEqual({
          message,
          constraint: 'test_result_type_id_test_type_type_id_fk',
        });
      });

      test('returns null constraint when not set', () => {
        expect(
          getDbErrorMessage(createQueryError(PgErrorCode.RESTRICT_VIOLATION)),
        ).toEqual({
          message,
          constraint: null,
        });
      });
    });

    describe('CHECK_VIOLATION (23514)', () => {
      const message = 'A check constraint was violated.';

      test('returns the constraint name when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.CHECK_VIOLATION, {
              constraint: 'age_positive',
            }),
          ),
        ).toEqual({ message, constraint: 'age_positive' });
      });

      test('returns null constraint when not set', () => {
        expect(
          getDbErrorMessage(createQueryError(PgErrorCode.CHECK_VIOLATION)),
        ).toEqual({
          message,
          constraint: null,
        });
      });
    });

    describe('NOT_NULL_VIOLATION (23502)', () => {
      test('returns the column name as both message interpolation and constraint when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.NOT_NULL_VIOLATION, {
              column: 'email',
            }),
          ),
        ).toEqual({
          message:
            "A required field is missing. The column 'email' cannot be null.",
          constraint: 'email',
        });
      });

      test('returns null constraint when column is not set', () => {
        expect(
          getDbErrorMessage(createQueryError(PgErrorCode.NOT_NULL_VIOLATION)),
        ).toEqual({
          message:
            "A required field is missing. The column 'undefined' cannot be null.",
          constraint: null,
        });
      });
    });

    describe('UNDEFINED_COLUMN (42703)', () => {
      test('returns the column name as constraint when set', () => {
        expect(
          getDbErrorMessage(
            createQueryError(PgErrorCode.UNDEFINED_COLUMN, {
              column: 'invalid_col',
            }),
          ),
        ).toEqual({
          message: 'An undefined column was referenced in the query.',
          constraint: 'invalid_col',
        });
      });

      test('returns null constraint when column is not set', () => {
        expect(
          getDbErrorMessage(createQueryError(PgErrorCode.UNDEFINED_COLUMN)),
        ).toEqual({
          message: 'An undefined column was referenced in the query.',
          constraint: null,
        });
      });
    });

    test.each([
      [
        PgErrorCode.SYNTAX_ERROR,
        "There's a syntax error in the database query.",
      ],
      [
        PgErrorCode.INVALID_TRANSACTION_STATE,
        'Transaction failed: a data integrity issue occurred within a database transaction.',
      ],
      [
        PgErrorCode.CONNECTION_FAILURE,
        'Database connection failed. The database may be unavailable.',
      ],
      [
        PgErrorCode.UNDEFINED_TABLE,
        'A referenced table does not exist in the database.',
      ],
      [
        PgErrorCode.SERIALIZATION_FAILURE,
        'Transaction serialization failure. Please retry the transaction as it could not be completed due to concurrent modifications.',
      ],
      [
        PgErrorCode.DATATYPE_MISMATCH,
        'A column type mismatch was detected. Check that foreign key types match the referenced column.',
      ],
    ])(
      'code %s → correct static message (null constraint)',
      (code, message) => {
        expect(getDbErrorMessage(createQueryError(code))).toEqual({
          message,
          constraint: null,
        });
      },
    );

    test('uses the `default` handler when the error code is undefined', () => {
      expect(
        getDbErrorMessage(
          createQueryError(undefined, { message: 'unknown db error' }),
        ),
      ).toEqual({
        message: 'A database error occurred: unknown db error',
        constraint: null,
      });
    });

    test('falls back to an inline message for unhandled postgres error codes', () => {
      // INTEGRITY_CONSTRAINT_VIOLATION (23000) has no specific handler
      expect(
        getDbErrorMessage(
          createQueryError(PgErrorCode.INTEGRITY_CONSTRAINT_VIOLATION, {
            message: 'integrity constraint failed',
          }),
        ),
      ).toEqual({
        message: 'A database error occurred: integrity constraint failed',
        constraint: null,
      });
    });
  });

  describe('DrizzleError (non-query)', () => {
    test('returns the error message', () => {
      expect(
        getDbErrorMessage(
          new DrizzleError({ message: 'drizzle configuration error' }),
        ),
      ).toEqual({ message: 'drizzle configuration error', constraint: null });
    });

    test('returns a fallback message when the error message is empty', () => {
      expect(getDbErrorMessage(new DrizzleError({ message: '' }))).toEqual({
        message: 'An unexpected error occurred.',
        constraint: null,
      });
    });
  });

  describe('generic Error', () => {
    test('returns the error message', () => {
      expect(getDbErrorMessage(new Error('something went wrong'))).toEqual({
        message: 'something went wrong',
        constraint: null,
      });
    });

    test('returns a fallback message when the error message is empty', () => {
      expect(getDbErrorMessage(new Error(''))).toEqual({
        message: 'An unexpected error occurred.',
        constraint: null,
      });
    });
  });

  describe('unknown error type', () => {
    test.each([null, undefined, 42, 'string error', { code: 500 }])(
      'returns unknown error message for: %s',
      (error) => {
        expect(getDbErrorMessage(error)).toEqual({
          message: 'An unknown error occurred.',
          constraint: null,
        });
      },
    );
  });
});

describe('isUniqueViolation', () => {
  test('returns false when the error is not a DrizzleQueryError', () => {
    expect(isUniqueViolation(new Error('boom'))).toBe(false);
  });

  test('returns false when the cause is not a DatabaseError', () => {
    const error = new DrizzleQueryError(
      'SELECT 1',
      [],
      new DrizzleError({ message: 'not a db error' }),
    );

    expect(isUniqueViolation(error)).toBe(false);
  });

  test('returns false when the code is not a unique violation', () => {
    expect(
      isUniqueViolation(createQueryError(PgErrorCode.FOREIGN_KEY_VIOLATION)),
    ).toBe(false);
  });

  test('returns true for a unique violation with no constraint filter', () => {
    expect(
      isUniqueViolation(createQueryError(PgErrorCode.UNIQUE_VIOLATION)),
    ).toBe(true);
  });

  test('returns true when the constraint matches the given filter', () => {
    const error = createQueryError(PgErrorCode.UNIQUE_VIOLATION, {
      constraint: 'reports_schedule_id_run_idx',
    });

    expect(isUniqueViolation(error, 'reports_schedule_id_run_idx')).toBe(true);
  });

  test('returns false when the constraint does not match the given filter', () => {
    const error = createQueryError(PgErrorCode.UNIQUE_VIOLATION, {
      constraint: 'other_constraint',
    });

    expect(isUniqueViolation(error, 'reports_schedule_id_run_idx')).toBe(false);
  });
});
