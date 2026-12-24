import path from 'path';

// Seeded by `src/drizzle/sql/seed_data.sql`
export const SEED_PASSWORD = 'Rovers@2026';

export const SEED = {
  admin: { id: 'user-001', email: 'vtmn1212@gmail.com', name: 'Dios Vo' },
  coach: {
    id: 'user-002',
    email: 'hung.nguyen@example.com',
    name: 'Nguyễn Văn Hùng',
  },
  captain: {
    id: 'user-003',
    email: 'khang.tran@example.com',
    name: 'Trần Minh Khang',
  },
  player: {
    id: 'user-005',
    email: 'bao.pham@example.com',
    name: 'Phạm Quốc Bảo',
  },
  guest: {
    id: 'user-020',
    email: 'han.chau@example.com',
    name: 'Châu Ngọc Hân',
  },
} as const;

/** Members a spec may change without breaking another one */
export const SPARE = {
  passwordReset: {
    id: 'user-017',
    email: 'long.phan@example.com',
    name: 'Phan Quang Long',
  },
  profile: {
    id: 'user-016',
    email: 'vinh.truong@example.com',
    name: 'Trương Công Vinh',
  },
  account: {
    id: 'user-015',
    email: 'nhan.mai@example.com',
    name: 'Mai Trọng Nhân',
  },
} as const;

export type Role = keyof typeof SEED;
export const ROLES = Object.keys(SEED) as Array<Role>;

const authFile = (role: Role) =>
  path.join(__dirname, `../../playwright/.auth/${role}.json`);

export const STORAGE_STATE: Record<Role, string> = {
  admin: authFile('admin'),
  coach: authFile('coach'),
  captain: authFile('captain'),
  player: authFile('player'),
  guest: authFile('guest'),
};
