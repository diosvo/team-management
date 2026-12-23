import { Action, Resource, UserRole } from '@/utils/enum';

const ALL_ACTIONS = Object.values(Action);

export type Permission = `${Resource}:${Action}`;
export type RoleConfig = Partial<Record<Resource, Array<Action>>>;

export const ROLE_CONFIG: Record<UserRole, RoleConfig> = {
  [UserRole.SUPER_ADMIN]: Object.fromEntries(
    Object.values(Resource).map((resource) => [resource, ALL_ACTIONS]),
  ),
  [UserRole.COACH]: {
    achievements: ['view', 'create', 'edit'],
    dashboard: ['view'],
    reports: ['view'],
    'team-rule': ['view', 'edit'],
    // Not `create`: the jersey order stays with admins and captains
    roster: ['view', 'edit'],
    training: ['view', 'create', 'edit'],
    attendance: ['view', 'create', 'edit'],
    registration: ['view', 'create', 'edit'],
    matches: ['view', 'create', 'edit'],
    'periodic-testing': [...ALL_ACTIONS],
    assets: ['view', 'create', 'edit'],
    documents: ['view', 'create', 'edit'],
    leagues: ['view'],
    locations: ['view'],
    teams: ['view'],
    profile: ['view', 'edit'],
  },
  [UserRole.PLAYER]: {
    achievements: ['view'],
    dashboard: ['view'],
    reports: ['view'],
    'team-rule': ['view'],
    roster: ['view'],
    training: ['view'],
    attendance: ['view', 'create'],
    documents: ['view'],
    leagues: ['view'],
    locations: ['view'],
    matches: ['view'],
    performance: ['view'],
    'periodic-testing': ['view'],
    profile: ['view', 'edit'],
    registration: ['view'],
    teams: ['view'],
  },
  [UserRole.GUEST]: {
    achievements: ['view'],
    dashboard: ['view'],
    roster: ['view'],
    matches: ['view'],
    leagues: ['view'],
    locations: ['view'],
    teams: ['view'],
  },
};

export const CAPTAIN_PERMISSIONS: RoleConfig = {
  'team-rule': ['edit'],
  // `create` saves the jersey order sheet; members are managed on Accounts
  roster: ['create', 'edit'],
  matches: ['create', 'edit'],
  registration: ['create', 'edit'],
  'periodic-testing': [...ALL_ACTIONS],
  // Captains manage report schedules (create/edit/disable) alongside admins.
  reports: [...ALL_ACTIONS],
};

export type Ability = {
  can: (perm: Permission) => boolean;
  canAll: (perms: Array<Permission>) => boolean;
  canAny: (perms: Array<Permission>) => boolean;
};

export function can(
  role: UserRole,
  resource: Resource,
  action: Action,
  isCaptain?: boolean,
) {
  if (ROLE_CONFIG[role]?.[resource]?.includes(action)) return true;
  if (role === UserRole.PLAYER && isCaptain) {
    return CAPTAIN_PERMISSIONS[resource]?.includes(action) ?? false;
  }
  return false;
}

/** Whether both members are on the same team; `false` when either has none. */
export function isSameTeam(
  a: { team_id: Nullable<string> },
  b: { team_id: Nullable<string> },
) {
  return !!a.team_id && a.team_id === b.team_id;
}

export function hasPermissions(role: UserRole) {
  return {
    isAdmin: role === UserRole.SUPER_ADMIN,
    isPlayer: role === UserRole.PLAYER,
    isCoach: role === UserRole.COACH,
    isGuest: role === UserRole.GUEST,
  };
}

/**
 * Creates an ability for a role.
 *
 * @example
 * ```js
 *   const ability = defineAbility(UserRole.COACH);
 *   ability.can('roster:view'); // true
 *   ability.canAny(['roster:edit', 'matches:create']); // true
 * ```
 */
export function defineAbility(role: UserRole, isCaptain?: boolean): Ability {
  const _can = (perm: Permission) => {
    const [resource, action] = perm.split(':') as [Resource, Action];
    return can(role, resource, action, isCaptain);
  };

  return {
    can: _can,
    canAll: (actions: Array<Permission>) => actions.every(_can),
    canAny: (actions: Array<Permission>) => actions.some(_can),
  };
}
