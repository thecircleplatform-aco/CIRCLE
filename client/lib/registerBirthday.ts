/** Birthday helpers for signup (age gate 13–120). */

const MIN_BIRTH_YEAR = 1900;

export function maxSignupBirthYear(now = new Date()): number {
  return now.getFullYear() - 13;
}

export function minSignupBirthYear(now = new Date()): number {
  return now.getFullYear() - 120;
}

export function birthdayToIso(month: number, day: number, year: number): string | null {
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  if (!Number.isInteger(year) || year < MIN_BIRTH_YEAR) return null;

  const now = new Date();
  if (year > now.getFullYear()) return null;

  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function parseBirthdayIso(iso?: string): { month: number; day: number; year: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map((x) => parseInt(x, 10));
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (y < MIN_BIRTH_YEAR) return null;

  const now = new Date();
  if (y > now.getFullYear()) return null;

  const normalized = birthdayToIso(m, d, y);
  if (!normalized) return null;

  return { month: m, day: d, year: y };
}

/** Age from ISO date using literal year — avoids JS Date 0–99 → 1900+ remapping. */
export function ageFromBirthday(iso: string, now = new Date()): number | undefined {
  const parts = parseBirthdayIso(iso);
  if (!parts) return undefined;

  let age = now.getFullYear() - parts.year;
  const monthDelta = now.getMonth() + 1 - parts.month;
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < parts.day)) age -= 1;
  return age;
}

export function isValidSignupBirthday(iso?: string, now = new Date()): boolean {
  if (!iso) return false;
  const age = ageFromBirthday(iso, now);
  return age != null && age >= 13 && age <= 120;
}

export function formatBirthdayDisplay(iso?: string): string {
  const parts = parseBirthdayIso(iso);
  if (!parts) return '';
  const d = new Date(parts.year, parts.month - 1, parts.day);
  return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

export function signupBirthdayError(iso?: string, now = new Date()): string | null {
  if (!iso) return 'Choose your full birthday';
  const parts = parseBirthdayIso(iso);
  if (!parts) {
    const raw = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (raw) {
      const y = parseInt(raw[1], 10);
      const { minYear, maxYear } = signupBirthdayBounds(now);
      if (y < minYear || y > maxYear) {
        return `Birth year must be between ${minYear} and ${maxYear}`;
      }
    }
    return 'Enter a real date — unrealistic years are not accepted';
  }
  const age = ageFromBirthday(iso, now);
  if (age == null) return 'Enter a valid birthday';
  if (age < 13) return 'You must be at least 13 years old';
  if (age > 120) return 'Please enter a realistic birth year';
  return null;
}

export function signupBirthdayBounds(now = new Date()) {
  return {
    minYear: minSignupBirthYear(now),
    maxYear: maxSignupBirthYear(now),
    minDate: new Date(now.getFullYear() - 120, now.getMonth(), now.getDate()),
    maxDate: new Date(now.getFullYear() - 13, now.getMonth(), now.getDate()),
  };
}

export function isSelectableSignupDay(
  year: number,
  month: number,
  day: number,
  now = new Date()
): boolean {
  const iso = birthdayToIso(month, day, year);
  if (!iso) return false;
  return isValidSignupBirthday(iso, now);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function weekdayOfFirstDay(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

export function clampCalendarView(year: number, month: number, now = new Date()) {
  const { minYear, maxYear } = signupBirthdayBounds(now);
  let y = year;
  let m = month;
  if (y < minYear) {
    y = minYear;
    m = 1;
  }
  if (y > maxYear) {
    y = maxYear;
    m = 12;
  }
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  if (m > 12) {
    m = 1;
    y += 1;
  }
  if (y < minYear) {
    y = minYear;
    m = 1;
  }
  if (y > maxYear) {
    y = maxYear;
    m = 12;
  }
  return { year: y, month: m };
}
