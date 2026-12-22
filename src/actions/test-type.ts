'use server';

import { getTranslations } from 'next-intl/server';

import { AuditSubject, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';

import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteTestType,
  insertTestType,
  selectTestTypeById,
  selectTestTypes,
  updateTestType,
} from '@/db/test-type';
import { TestTypeTable } from '@/drizzle/schema';
import {
  UpsertTestTypeSchema,
  type UpsertTestTypeSchemaValues,
} from '@/schemas/periodic-testing';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const periodicTesting = withResource(Resource.PERIODIC_TESTING);

const AUDIT = {
  resource: AuditSubject.TEST_TYPE,
  table: TestTypeTable,
  column: TestTypeTable.type_id,
};

export const getTestTypes = withAuth(async () => await selectTestTypes());

/** For the Test Types page: `forbidden()` for anyone who can't manage them. */
export const getManageableTestTypes = periodicTesting(
  ['create'],
  async function getManageable() {
    return await selectTestTypes();
  },
  false, // reads only
);

export const upsertTestType = periodicTesting(
  ['create', 'edit'],
  async function upsert(
    user,
    type_id: string,
    data: UpsertTestTypeSchemaValues,
  ) {
    const parsed = UpsertTestTypeSchema.safeParse(data);
    if (!parsed.success) return await invalidInput();

    const { team_id } = user;
    const t = await getTranslations('actions.testType');
    try {
      const existingTestType = await selectTestTypeById(type_id);

      const { direction, target, ...rest } = parsed.data;
      const values = {
        ...rest,
        higher_is_better: direction === 'higher',
        target: target === '' ? null : target,
      };

      await audited(
        user,
        { ...AUDIT, id: existingTestType?.type_id ?? null, values },
        () =>
          existingTestType
            ? updateTestType(existingTestType.type_id, values)
            : insertTestType({ ...values, team_id }),
      );

      revalidate.testTypes();

      return ResponseFactory.success(t('updated'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeTestType = periodicTesting(
  ['delete'],
  async function remove(user, type_id: string) {
    const t = await getTranslations('actions.testType');
    try {
      await audited(user, { ...AUDIT, id: type_id }, () =>
        deleteTestType(type_id),
      );

      revalidate.testTypes();

      return ResponseFactory.success(t('removed'));
    } catch (error) {
      const { message, constraint } = getDbErrorMessage(error);
      if (constraint === 'test_result_type_id_test_type_type_id_fk') {
        return ResponseFactory.error(t('inUse'));
      }
      return ResponseFactory.error(message);
    }
  },
);
