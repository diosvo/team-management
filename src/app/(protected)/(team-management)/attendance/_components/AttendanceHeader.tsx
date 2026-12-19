'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@chakra-ui/react';
import { ClipboardCheck, DoorOpen } from 'lucide-react';

import PageHeader from '@/components/PageHeader';
import Visibility from '@/components/Visibility';
import usePermissions from '@/hooks/use-permissions';

import BulkAttendanceManager from './BulkAttendanceManager';
import SubmitLeaveRequest from './SubmitLeaveRequest';

export default function AttendanceHeader() {
  const t = useTranslations('attendance');
  const { can, isPlayer } = usePermissions();
  // Like the server: leave for others needs `attendance:edit`
  const canMark = can('attendance', 'edit');

  return (
    <PageHeader title={t('title')}>
      <Visibility isVisible={canMark}>
        <BulkAttendanceManager
          trigger={
            <Button colorPalette="green" variant="outline">
              <ClipboardCheck />
              {t('markAttendance')}
            </Button>
          }
        />
      </Visibility>
      <Visibility isVisible={isPlayer}>
        <SubmitLeaveRequest
          trigger={
            <Button>
              <DoorOpen />
              {t('submitLeaveRequest')}
            </Button>
          }
        />
      </Visibility>
    </PageHeader>
  );
}
