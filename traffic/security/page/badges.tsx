import { Badge, type BadgeProps, Span } from '@chakra-ui/react';

import { LEVELS, SITES, toCountryName, toFlag } from './format';
import type { Site, SuspectIp } from './types';

/** First letter of the site, or its name with `full`. */
export const SiteBadge = ({ site, full }: { site: Site; full?: boolean }) => {
  const { label, color } = SITES[site];
  return (
    <Badge variant="outline" colorPalette={color} title={label}>
      {full ? label : label.charAt(0)}
    </Badge>
  );
};

/** First letter of the risk level, and the score. */
export const LevelBadge = ({
  row: { level, score },
  ...props
}: { row: SuspectIp } & BadgeProps) => {
  const { label, color } = LEVELS[level];
  return (
    <Badge
      variant="surface"
      colorPalette={color}
      title={`${label} risk: ${score} of 100 points`}
      {...props}
    >
      {label.charAt(0)} · {score}
    </Badge>
  );
};

/** By first digit, same colors as the traffic pages. */
const STATUS_COLOR: Record<string, string> = {
  2: 'green',
  3: 'purple',
  4: 'orange',
  5: 'red',
};

/** @example <StatusBadge status={404} /> or status="4xx" */
export const StatusBadge = ({ status }: { status: number | string }) => (
  <Badge
    variant="outline"
    colorPalette={STATUS_COLOR[String(status).charAt(0)] ?? 'gray'}
  >
    {status}
  </Badge>
);

/** Flag with the country name on hover. */
export const Flag = ({ code }: { code: string }) => (
  <Span
    role="img"
    fontSize="lg"
    aria-label={toCountryName(code)}
    title={toCountryName(code)}
  >
    {toFlag(code)}
  </Span>
);

/** A reason; a status count such as `404: 271` gets a badge. */
export const Reason = ({ text }: { text: string }) => {
  const [, status, count] = /^(\d{3}): (\d+)$/.exec(text) ?? [];
  if (!status) return text;
  return (
    <>
      <StatusBadge status={status} /> {count}
    </>
  );
};

/** Reasons on one line, separated by dots. */
export const Reasons = ({ reasons }: { reasons: Array<string> }) =>
  reasons.map((reason, index) => (
    <span key={reason}>
      {index > 0 && ' · '}
      <Reason text={reason} />
    </span>
  ));
