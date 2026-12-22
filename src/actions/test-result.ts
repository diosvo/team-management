'use server';

import { getTranslations } from 'next-intl/server';

import { Action, AuditSubject, AuditVerb, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';

import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteTestResultById,
  selectDates,
  selectExistingTestResults,
  selectTestResultByDate,
  testResultKey,
  updateTestResultById,
  upsertTestResults,
} from '@/db/test-result';
import type { InsertTestResult } from '@/drizzle/schema';
import { TestResultTable } from '@/drizzle/schema';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';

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
  async function create(user, results: Array<InsertTestResult>) {
    const t = await getTranslations('actions.testResult');
    const toCreate: Array<InsertTestResult> = [];
    const toUpdate: Array<InsertTestResult> = [];

    try {
      const existings = await selectExistingTestResults(results);

      // One row per cell: the last value wins if a cell was submitted twice
      const cells = new Map(
        results.map((result) => [testResultKey(result), result]),
      );

      cells.forEach(({ result_id: _, ...result }, key) => {
        // Only ids found in the database: a submitted one could name another row
        const result_id = existings.get(key);

        if (result_id) {
          toUpdate.push({ ...result, result_id });
        } else {
          toCreate.push(result);
        }
      });

      await upsertTestResults([...toCreate, ...toUpdate]);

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
  async function updateById(user, result: Partial<InsertTestResult>) {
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
