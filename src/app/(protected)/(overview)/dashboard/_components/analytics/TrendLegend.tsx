import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { HStack } from '@chakra-ui/react';

import { ATTENDANCE_TARGET_RATE } from '@/utils/constants';

type TrendLegendProps = {
  colors: Record<'rate' | 'absent' | 'target' | 'background', string>;
};

function Mark({ width, children }: { width: number; children: ReactNode }) {
  return (
    <svg width={width} height={10} viewBox={`0 0 ${width} 10`}>
      {children}
    </svg>
  );
}

export default function TrendLegend({ colors }: TrendLegendProps) {
  const t = useTranslations('dashboard.attendanceTrend');

  const items = [
    {
      label: t('rate'),
      mark: (
        <Mark width={18}>
          <path d="M0 5H18" stroke={colors.rate} strokeWidth={2} />
          <circle cx={9} cy={5} r={3} fill={colors.rate} />
        </Mark>
      ),
    },
    {
      label: t('absences'),
      mark: (
        <Mark width={10}>
          <rect
            width={10}
            height={10}
            rx={2}
            fill={colors.absent}
            fillOpacity={0.8}
          />
        </Mark>
      ),
    },
    {
      label: t('target', { rate: ATTENDANCE_TARGET_RATE }),
      mark: (
        <Mark width={18}>
          <path
            d="M0 5H18"
            stroke={colors.target}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        </Mark>
      ),
    },
    {
      label: t('belowTarget'),
      mark: (
        <Mark width={10}>
          <circle
            cx={5}
            cy={5}
            r={3.5}
            fill={colors.background}
            stroke={colors.rate}
            strokeWidth={1.5}
          />
        </Mark>
      ),
    },
  ];

  return (
    <HStack
      as="ul"
      listStyleType="none"
      flexWrap="wrap"
      justifyContent="center"
      columnGap={4}
      marginTop={2}
    >
      {items.map(({ label, mark }) => (
        <HStack as="li" key={label} textStyle="caption" color="fg.muted">
          {mark}
          {label}
        </HStack>
      ))}
    </HStack>
  );
}
