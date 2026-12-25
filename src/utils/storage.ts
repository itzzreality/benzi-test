import { ACTIVE_OWNER_ACCOUNTS, createSeedDatabase, DEFAULT_COVER_THEMES } from '../data/seed';
import type { BenzilDB, ThemeMode, UserAccount } from '../types/lms';

const DB_STORAGE_KEY = 'benzil_lms_db_v3';
const SESSION_STORAGE_KEY = 'benzil_lms_session_v3';
const THEME_STORAGE_KEY = 'benzil_theme_v1';

export function loadDatabase(): BenzilDB {
  try {
    // Drop legacy seed stores containing old accounts or ready-made batches
    window.localStorage.removeItem('benzil_lms_db_v1');
    window.localStorage.removeItem('benzil_lms_session_v1');
    window.localStorage.removeItem('benzil_lms_db_v2');
    window.localStorage.removeItem('benzil_lms_session_v2');

    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<BenzilDB>;
    if (
      !parsed ||
      parsed.version !== 3 ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.batches) ||
      !Array.isArray(parsed.folders) ||
      !Array.isArray(parsed.recordings) ||
      !Array.isArray(parsed.notes) ||
      !Array.isArray(parsed.exams) ||
      !Array.isArray(parsed.submissions)
    ) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }

    const coverThemes =
      Array.isArray(parsed.coverThemes) && parsed.coverThemes.length > 0
        ? parsed.coverThemes
        : DEFAULT_COVER_THEMES.map((t) => ({ ...t }));

    const users = [...parsed.users];
    let backfilledOwner = false;
    const now = new Date().toISOString();
    for (const owner of ACTIVE_OWNER_ACCOUNTS) {
      const exists = users.some(
        (u) => u.role === 'owner' && u.email.toLowerCase() === owner.email.toLowerCase(),
      );
      if (!exists) {
        users.push({
          id: owner.id,
          role: 'owner',
          fullName: owner.fullName,
          email: owner.email,
          phone: owner.phone,
          createdAt: now,
          permittedBatchIds: [],
        });
        backfilledOwner = true;
      }
    }

    const hydrated: BenzilDB = {
      ...(parsed as BenzilDB),
      users,
      coverThemes,
    };
    if (backfilledOwner) {
      saveDatabase(hydrated);
    }
    return hydrated;
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: BenzilDB): void {
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetDatabase(): BenzilDB {
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}

export function loadSessionUserId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function getAccessibleBatches(user: UserAccount, db: BenzilDB) {
  if (user.role === 'owner' || user.role === 'admin') {
    return db.batches;
  }
  const allowed = new Set(user.permittedBatchIds);
  return db.batches.filter((batch) => allowed.has(batch.id));
}
