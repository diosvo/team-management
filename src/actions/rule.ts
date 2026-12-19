'use server';

import { getTranslations } from 'next-intl/server';

import { Action, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { recordAudit, toChanges } from '@/lib/audit';

import { revalidate } from '@/actions/cache';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectRule, updateRule } from '@/db/rule';

import { withAuth, withResource } from './auth';

const teamRule = withResource(Resource.TEAM_RULE);

export const getRule = withAuth(
  async ({ team_id }) => await selectRule(team_id),
);

// The rule is a per-team singleton that is created lazily, so maintaining it
// is one `edit` right; requiring `create` too would lock out Captains, who
// only hold `team-rule:edit`.
export const upsertRule = teamRule(
  ['edit'],
  async function upsert(user, content: string) {
    const { team_id } = user;
    const t = await getTranslations('actions.rule');
    try {
      // The row always exists, so the only thing "added" vs "updated"
      // distinguishes is whether the team had any rules written yet.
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
