/** Values of the `tab` URL param. */
export const DASHBOARD_TABS = ['overview', 'analytics'] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

/** How many events the Coming Up card lists. */
export const COMING_UP_LIMIT = 5;
