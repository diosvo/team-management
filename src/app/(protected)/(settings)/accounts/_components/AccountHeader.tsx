'use client';

import { HStack } from '@chakra-ui/react';

import type { Account } from '@/db/account';

import AccountGuide from './AccountGuide';
import AddMembers from './AddMembers';

/** The one place to invite members (Roster is read-only); actions only, no title. */
export default function AccountHeader({
  accounts,
}: {
  accounts: Array<Account>;
}) {
  return (
    <HStack justifyContent="flex-end">
      <AccountGuide />
      <AddMembers members={accounts} />
    </HStack>
  );
}
