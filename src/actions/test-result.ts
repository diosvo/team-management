'use server';

import { getTranslations } from 'next-intl/server';

import { Action, AuditSubject, AuditVerb, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';

import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteTestResultById,
  insertTestResult,
  selectDates,
  selectExistingTestResults,
  selectTestResultByDate,
  testResultKey,
  updateTestResultById,
  updateTestResults,
} from '@/db/test-result';
import type { InsertTestResult } from '@/drizzle/schema';
import { TestResultTable } from '@/drizzle/schema';
import {
  CreateTestResultsSchema,
  type CreateTestResultsSchemaValues,
  UpdateTestResultSchema,
  type UpdateTestResultSchemaValues,
} from '@/schemas/periodic-testing';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const periodicTesting = withResource(Resource.PERIODIC_TESTING);

const AUDIT = {
  resource: AuditSubject.TEST_RESULT,
  table: TestResultTable,
  column: TestResultTable.result_id,
};

export const canCreateTestResult = periodicTesting(
  ['create'],
  async function canUpsert() {
    return true;
  },
  false, // reads only
);

export const getTestDates = withAuth(selectDates);

export const getTestResult = withAuth(async (_: unknown, date: string) => {
  if (!date) {
    return { headers: [], players: [] };
  }

  return await selectTestResultByDate(date);
});

export const createTestResult = periodicTesting(
  ['create'],
  async function create(user, values: CreateTestResultsSchemaValues) {
    const parsed = CreateTestResultsSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const results = parsed.data;

    const t = await getTranslations('actions.testResult');
    const toCreate: Array<InsertTestResult> = [];
    const toUpdate: Array<InsertTestResult> = [];

    try {
      const existings = await selectExistingTestResults(results);

      results.forEach((result) => {
        const result_id = existings.get(testResultKey(result));

        if (result_id) {
          toUpdate.push({ ...result, result_id });
        } else {
          toCreate.push(result);
        }
      });

      // Perform batch operations
      if (toCreate.length > 0) await insertTestResult(toCreate);
      if (toUpdate.length > 0) await updateTestResults(toUpdate);

      await recordAudit(user, {
        resource: AuditSubject.TEST_RESULT,
        action: AuditVerb.SAVE,
        changes: toChanges(null, { created: toCreate, updated: toUpdate }),
      });

      revalidate.testResults();

      return ResponseFactory.success(
        t('saved', { created: toCreate.length, updated: toUpdate.length }),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const updateTestResult = periodicTesting(
  ['edit'],
  async function updateById(user, values: UpdateTestResultSchemaValues) {
    const parsed = UpdateTestResultSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const result = parsed.data;

    const t = await getTranslations('actions.testResult');
    try {
      await audited(
        user,
        {
          ...AUDIT,
          action: Action.EDIT,
          id: result.result_id,
          values: result,
        },
        () => updateTestResultById(result),
      );

      revalidate.testResults();

      return ResponseFactory.success(t('updated'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeTestResult = periodicTesting(
  ['delete'],
  async function deleteById(user, result_id: string) {
    const t = await getTranslations('actions.testResult');
    try {
      await audited(user, { ...AUDIT, id: result_id }, () =>
        deleteTestResultById(result_id),
      );

      revalidate.testResults();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
