'use server';

import { getTranslations } from 'next-intl/server';

import { DRIVE_ID_PATTERN, parseDriveUrl } from '@/utils/drive';
import { Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';
import { listDriveFolder } from '@/lib/drive';

import {
  deleteDocument,
  insertDocument,
  selectDocuments,
  updateDocument,
} from '@/db/document';
import { getDbErrorMessage } from '@/db/pg-error';
import { DocumentTable } from '@/drizzle/schema';
import {
  UpsertDocumentSchema,
  type UpsertDocumentSchemaValues,
} from '@/schemas/document';

import { withResource } from './auth';
import { revalidate } from './cache';

const documents = withResource(Resource.DOCUMENTS);

const AUDIT = {
  resource: Resource.DOCUMENTS,
  table: DocumentTable,
  column: DocumentTable.document_id,
};

export const getDocuments = documents(
  'view',
  async ({ team_id }) => await selectDocuments(team_id),
);

export const getAlbumItems = documents('view', async (_, folder_id: string) =>
  // Only ids that pass the Drive id shape reach the query string.
  DRIVE_ID_PATTERN.test(folder_id) ? await listDriveFolder(folder_id) : null,
);

export const upsertDocument = documents(
  ['create', 'edit'],
  async function upsert(
    user,
    document_id: string,
    document: UpsertDocumentSchemaValues,
  ) {
    const t = await getTranslations('actions.document');

    // Enforce the Drive-link rule for direct POST requests too.
    const parsed = UpsertDocumentSchema.safeParse(document);
    if (!parsed.success) return ResponseFactory.error(t('invalid'));

    const link = parseDriveUrl(parsed.data.url)!;
    const newData = {
      ...parsed.data,
      drive_id: link.id,
      team_id: user.team_id,
    };

    try {
      await audited(user, { ...AUDIT, id: document_id, values: newData }, () =>
        document_id
          ? updateDocument(user.team_id, document_id, newData)
          : insertDocument(newData),
      );

      revalidate.documents();

      return ResponseFactory.success(t(document_id ? 'updated' : 'added'));
    } catch (error) {
      const { message, constraint } = getDbErrorMessage(error);
      return ResponseFactory.error(
        constraint === 'team_document_drive_id' ? t('duplicate') : message,
      );
    }
  },
);

export const removeDocument = documents(
  ['delete'],
  async function remove(user, document_id: string) {
    const t = await getTranslations('actions.document');
    try {
      await audited(user, { ...AUDIT, id: document_id }, () =>
        deleteDocument(user.team_id, document_id),
      );

      revalidate.documents();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);
