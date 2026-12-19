import type { ColorPalette } from '@chakra-ui/react';
import { isFuture, isPast } from 'date-fns';
import { unescape } from 'es-toolkit/string';

import { ALL } from './constants';
import {
  AccountStatus,
  AssetCondition,
  AttendanceStatus,
  AuditStatus,
  DocumentType,
  EmailStatus,
  LeagueStatus,
  MatchResult,
  ReportStatus,
  SessionStatus,
  SessionType,
  TestTypeUnit,
  UserState,
} from './enum';

const COLOR_MAP: Partial<Record<ColorPalette, Array<string>>> = {
  blue: [
    AccountStatus.INVITED,
    DocumentType.ALBUM,
    EmailStatus.SENT,
    SessionType.TRAINING,
  ],
  cyan: [SessionType.FITNESS],
  gray: [
    AccountStatus.NO_EMAIL,
    AssetCondition.OBSOLETE,
    DocumentType.FILE,
    EmailStatus.CANCELED,
    EmailStatus.QUEUED,
    EmailStatus.SUPPRESSED,
    MatchResult.DRAW,
    ReportStatus.EXPIRED,
    SessionStatus.COMPLETED,
    UserState.UNKNOWN,
  ],
  green: [
    AccountStatus.ACTIVATED,
    AssetCondition.GOOD,
    AuditStatus.SUCCESS,
    AttendanceStatus.ON_TIME,
    EmailStatus.CLICKED,
    EmailStatus.DELIVERED,
    EmailStatus.OPENED,
    LeagueStatus.ONGOING,
    MatchResult.WIN,
    ReportStatus.SUCCESS,
    SessionStatus.ACTIVE,
    UserState.ACTIVE,
  ],
  orange: [
    AccountStatus.LINK_EXPIRED,
    AssetCondition.FAIR,
    AttendanceStatus.LATE,
    AuditStatus.RATE_LIMITED,
    DocumentType.TACTIC,
    EmailStatus.DELIVERY_DELAYED,
    EmailStatus.SCHEDULED,
    LeagueStatus.UPCOMING,
    ReportStatus.PENDING,
    UserState.TEMPORARILY_ABSENT,
    SessionStatus.SCHEDULED,
  ],
  pink: [SessionType.MATCH_PREP],
  purple: [DocumentType.VIDEO, SessionStatus.DRAFT],
  red: [
    AssetCondition.POOR,
    AttendanceStatus.ABSENT,
    AuditStatus.FORBIDDEN,
    EmailStatus.BOUNCED,
    EmailStatus.COMPLAINED,
    EmailStatus.FAILED,
    LeagueStatus.ENDED,
    MatchResult.LOSS,
    ReportStatus.FAILED,
    SessionStatus.CANCELLED,
    UserState.INACTIVE,
  ],
  teal: [SessionType.RECOVERY],
};

const COLOR_LOOKUP = new Map<string, ColorPalette>(
  Object.entries(COLOR_MAP).flatMap(([color, values]) =>
    values!.map((value) => [value, color as ColorPalette]),
  ),
);

export function getColor(value: Nullish<string>): ColorPalette {
  if (value === ALL.value) return 'blue';
  if (value == null) return 'gray';
  return COLOR_LOOKUP.get(value) ?? 'black';
}

/**
 * Whether a lower score is better, based on the unit.
 * Timed tests (seconds) improve downward.
 */
export function isLowerBetter(unit: string): boolean {
  return unit === TestTypeUnit.SECONDS;
}

export function colorRank(rate: number): ColorPalette {
  if (rate >= 80) return 'green';
  if (rate >= 50) return 'orange';
  return 'red';
}

export function deriveDateStatus(
  start_date: string,
  end_date: string,
): LeagueStatus {
  if (isFuture(start_date)) return LeagueStatus.UPCOMING;
  if (isPast(end_date)) return LeagueStatus.ENDED;
  return LeagueStatus.ONGOING;
}

export function plainTextLength(html: string): number {
  return unescape(html.replace(/<[^>]*>/g, '').replaceAll('&nbsp;', ' '))
    .length;
}

/** Outcome from the home team's side of the score. */
export const matchResult = (home: number, away: number): MatchResult =>
  home > away
    ? MatchResult.WIN
    : home < away
      ? MatchResult.LOSS
      : MatchResult.DRAW;
