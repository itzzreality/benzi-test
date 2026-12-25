import type { BenzilDB, CoverThemeOption } from '../types/lms';

export const AUTH_PANEL_IMAGE = '/src/assets/images/benzil_auth_panel_1798142361724.jpg';
export const PHYSICS_COVER_IMAGE = '/src/assets/images/batch_physics_cover_1798142362057.jpg';
export const BIOLOGY_COVER_IMAGE = '/src/assets/images/batch_biology_cover_1798142360389.jpg';
export const MATH_COVER_IMAGE = '/src/assets/images/batch_math_cover_1798142363449.jpg';
export const BENZIL_LOGO_LIGHT = '/logo-light.png';
export const BENZIL_LOGO_DARK = '/logo-dark.png';
export const BENZIL_ICON_IMAGE = '/icon.svg';

export const DEFAULT_COVER_THEMES: CoverThemeOption[] = [
  { id: 'theme_physics', label: 'Optics & Physics', url: PHYSICS_COVER_IMAGE, isCustom: false },
  { id: 'theme_biology', label: 'Biology & Lab', url: BIOLOGY_COVER_IMAGE, isCustom: false },
  { id: 'theme_math', label: 'Mathematics & Drafting', url: MATH_COVER_IMAGE, isCustom: false },
];

export const BATCH_COVER_OPTIONS = DEFAULT_COVER_THEMES;

export const ACTIVE_OWNER_ACCOUNTS = [
  {
    id: 'user_owner_1',
    fullName: 'ownerbenzil',
    email: 'kpshabeeb87@gmail.com',
    phone: '9495327421',
  },
  {
    id: 'user_owner_2',
    fullName: 'izan ahamed kp',
    email: 'ahamed123.izan@gmail.com',
    phone: '9445057003',
  },
];

export function createSeedDatabase(): BenzilDB {
  const now = new Date().toISOString();
  return {
    version: 3,
    users: ACTIVE_OWNER_ACCOUNTS.map((owner) => ({
      id: owner.id,
      role: 'owner' as const,
      fullName: owner.fullName,
      email: owner.email,
      phone: owner.phone,
      createdAt: now,
      permittedBatchIds: [],
    })),
    batches: [],
    folders: [],
    recordings: [],
    notes: [],
    exams: [],
    submissions: [],
    coverThemes: DEFAULT_COVER_THEMES.map((t) => ({ ...t })),
  };
}
