'use server';

import { getTranslations } from 'next-intl/server';

import { Action, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { recordAudit, toChanges } from '@/lib/audit';

import { revalidate } from '@/actions/cache';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectRule, updateRule } from '@/db/rule';

import { withAuth, withResource } from './auth';
import { invalidInput } from './input';

const teamRule = withResource(Resource.TEAM_RULE);

export const getRule = withAuth(
  async ({ team_id }) => await selectRule(team_id),
);

// The lazily created per-team rule uses `team-rule:edit` only.
export const upsertRule = teamRule(
  ['edit'],
  async function upsert(user, content: string) {
    if (typeof content !== 'string') return await invalidInput();

    const { team_id } = user;
    const t = await getTranslations('actions.rule');
    try {
      // Added vs updated: whether the team had any rules yet
      const existing = await selectRule(team_id);

      await updateRule(team_id, content);
      await recordAudit(user, {
        resource: Resource.TEAM_RULE,
        action: Action.EDIT,
        target_id: team_id,
        changes: toChanges(
          { rule_content: existing?.rule_content },
          { rule_content: content },
        ),
      });

      revalidate.rule();

      return ResponseFactory.success(
        t(existing?.rule_content ? 'updated' : 'added'),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
