import { type Role, ROLES, SEED } from './accounts';

const STAFF: Array<Role> = ['admin', 'coach'];
const LEADERS: Array<Role> = [...STAFF, 'captain'];
const MEMBERS: Array<Role> = [...LEADERS, 'player'];

type Action = { name: string; roles: Array<Role> };
type PageLink = {
  name: string;
  to: string;
  /** Who follows the link in the tests; admin by default */
  as?: Role;
};

export type SitePage = {
  path: string;
  title: string;
  roles: Array<Role>;
  /** Sidebar label, for the pages listed there */
  nav?: string;
  /** Who sees the sidebar label, when fewer than can open the page */
  navRoles?: Array<Role>;
  /** Should open for this role but doesn't yet */
  brokenFor?: Role;
  actions?: Array<Action>;
  links?: Array<PageLink>;
};

/** In sidebar order: who opens each page, what they can do there and where it leads. */
export const PAGES: Array<SitePage> = [
  {
    path: '/dashboard',
    title: 'Dashboard',
    nav: 'Dashboard',
    roles: ROLES,
    actions: [
      { name: 'Mark Attendance', roles: ['admin'] },
      { name: 'Submit Leave', roles: ['captain', 'player'] },
    ],
    links: [
      { name: 'View Schedule', to: '/training' },
      { name: 'Match Results', to: '/matches' },
      { name: 'View Matches', to: '/matches' },
      {
        name: 'My Stats',
        to: `/performance/${SEED.player.id}`,
        as: 'player',
      },
    ],
  },
  {
    path: '/reports',
    title: 'Reports',
    nav: 'Reports',
    roles: MEMBERS,
    actions: [
      { name: 'New Schedule', roles: ['admin', 'captain'] },
      { name: 'Run now', roles: ['admin', 'captain'] },
    ],
  },
  {
    path: '/roster',
    title: 'Roster',
    nav: 'Roster',
    roles: ROLES,
    actions: [{ name: 'Jersey form', roles: ['admin', 'captain'] }],
  },
  {
    path: '/attendance',
    title: 'Attendance',
    nav: 'Attendance',
    roles: MEMBERS,
    actions: [
      { name: 'Mark Attendance', roles: STAFF },
      { name: 'Submit Leave Request', roles: ['captain', 'player'] },
    ],
  },
  {
    path: '/registration',
    title: 'Tournament Registration',
    nav: 'Registration',
    roles: MEMBERS,
  },
  {
    path: '/team-rule',
    title: 'Rule',
    nav: 'Team Rule',
    roles: MEMBERS,
    actions: [{ name: 'Edit', roles: LEADERS }],
  },
  {
    path: '/achievements',
    title: 'Achievements',
    nav: 'Achievements',
    roles: ROLES,
    actions: [
      { name: 'Record', roles: STAFF },
      { name: 'Edit achievement', roles: STAFF },
      { name: 'Delete achievement', roles: ['admin'] },
    ],
  },
  {
    path: '/training',
    title: 'Training Sessions',
    nav: 'Training',
    roles: MEMBERS,
    actions: [{ name: 'New Session', roles: STAFF }],
  },
  {
    path: '/training/templates',
    title: 'Session Templates',
    nav: 'Templates',
    roles: MEMBERS,
    navRoles: STAFF,
    actions: [{ name: 'Add', roles: STAFF }],
  },
  {
    path: '/matches',
    title: 'Matches',
    nav: 'Matches',
    roles: ROLES,
    actions: [{ name: 'Add', roles: LEADERS }],
    links: [{ name: 'Box Score', to: '/matches/stats' }],
  },
  {
    path: '/matches/stats',
    title: 'Box Score',
    roles: LEADERS,
  },
  {
    path: '/periodic-testing',
    title: 'Periodic Testing',
    nav: 'Periodic Testing',
    roles: MEMBERS,
    links: [{ name: 'Add Result', to: '/periodic-testing/add-result' }],
  },
  {
    path: '/periodic-testing/add-result',
    title: 'Add Test Result',
    roles: LEADERS,
  },
  {
    path: '/periodic-testing/progression',
    title: 'Performance Progression',
    nav: 'Progression',
    roles: MEMBERS,
    links: [{ name: 'Results', to: '/periodic-testing' }],
  },
  {
    path: '/periodic-testing/test-types',
    title: 'Test Types',
    nav: 'Test Types',
    roles: LEADERS,
    actions: [{ name: 'Add', roles: LEADERS }],
  },
  {
    path: '/assets',
    title: 'Assets',
    nav: 'Assets',
    roles: STAFF,
    actions: [{ name: 'Add', roles: STAFF }],
  },
  {
    path: '/documents',
    title: 'Documents',
    nav: 'Documents',
    roles: MEMBERS,
    actions: [{ name: 'Add', roles: STAFF }],
  },
  {
    path: '/teams',
    title: 'Teams',
    nav: 'Teams',
    roles: ROLES,
    actions: [{ name: 'Add', roles: ['admin'] }],
  },
  {
    path: '/leagues',
    title: 'Leagues',
    nav: 'Leagues',
    roles: ROLES,
    actions: [{ name: 'Add', roles: ['admin'] }],
  },
  {
    path: '/locations',
    title: 'Locations',
    nav: 'Locations',
    roles: ROLES,
    actions: [{ name: 'Add', roles: ['admin'] }],
  },
  {
    path: '/emails',
    title: 'Email Preview',
    nav: 'Emails',
    roles: ['admin'],
  },
  {
    path: '/accounts',
    title: 'Accounts',
    nav: 'Accounts',
    roles: ['admin'],
    actions: [{ name: 'Add', roles: ['admin'] }],
  },
  {
    path: '/audit-logs',
    title: 'Audit Logs',
    nav: 'Audit Logs',
    roles: ['admin', 'captain'],
    // `proxy.ts` checks the role alone, so captains end up on /forbidden
    brokenFor: 'captain',
  },
];
