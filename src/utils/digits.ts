import type { Gender } from '../types';

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/** Converts Arabic-Indic and Persian digits to Western ASCII digits. */
export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (char) => ARABIC_DIGITS_MAP[char] ?? char);
}

/** Keeps digits and optional leading + for clean phone/ID normalization. */
export function cleanIdInput(value: string): string {
  return normalizeDigits(value).replace(/[^\d]/g, '');
}

export function cleanPhoneInput(value: string): string {
  const normalized = normalizeDigits(value).trim();
  const hasPlus = normalized.startsWith('+');
  const digits = normalized.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface ParsedPersonDraft {
  name: string;
  nationalId: string;
  phone: string;
  group: string;
  gender: Gender;
}

function parseGenderToken(token: string): Gender | null {
  const clean = token.trim().toLowerCase();
  if (['ذكر', 'رجالي', 'رجل', 'شاب', 'ذ', 'm', 'male'].includes(clean)) return 'male';
  if (['أنثى', 'انثى', 'نسائي', 'امرأة', 'بنت', 'أ', 'ا', 'f', 'female'].includes(clean)) return 'female';
  return null;
}

function isHeaderRow(line: string): boolean {
  const normalized = line.trim();
  return (
    (normalized.includes('الاسم') && normalized.includes('الهوية')) ||
    (normalized.includes('الاسم') && normalized.includes('الجوال')) ||
    (normalized.toLowerCase().includes('name') && normalized.toLowerCase().includes('phone'))
  );
}

/**
 * Parses pasted text from Excel, CSV, or WhatsApp messages.
 * Supports tab, comma, Arabic comma, semicolon, pipe, or whitespace-separated fields.
 */
export function parseBulkPeopleText(rawText: string): ParsedPersonDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const results: ParsedPersonDraft[] = [];

  for (const line of lines) {
    if (isHeaderRow(line)) continue;

    // Strip leading numbering like "1. " or "1- " or "1) "
    const strippedLine = normalizeDigits(line).replace(/^\d+\s*[.)\-:]\s+/, '');

    let tokens: string[] = [];
    if (/\t|,|،|;|\|/.test(strippedLine)) {
      tokens = strippedLine
        .split(/\t|,|،|;|\|/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
    } else {
      // Fallback: extract numeric sequences (ID/phone) separated from Arabic/Latin name
      const numberMatches = strippedLine.match(/\+?\d[\d\-]{4,}/g) ?? [];
      let namePart = strippedLine;
      for (const m of numberMatches) {
        namePart = namePart.replace(m, ' ');
      }
      namePart = namePart.replace(/\s{2,}/g, ' ').trim();
      tokens = [namePart, ...numberMatches].filter((t) => t.length > 0);
    }

    if (tokens.length === 0) continue;

    let name = '';
    let nationalId = '';
    let phone = '';
    let group = '';
    let gender: Gender = 'unspecified';

    const remainingText: string[] = [];

    for (const token of tokens) {
      const compactDigits = normalizeDigits(token).replace(/[\s\-()]/g, '');
      const isMostlyNumber = /^\+?\d{6,15}$/.test(compactDigits);

      if (isMostlyNumber) {
        // Distinguish Saudi/Gulf mobile numbers (05..., 5..., 966..., +...) vs national/iqama IDs (1..., 2...)
        if (
          !phone &&
          (compactDigits.startsWith('05') ||
            compactDigits.startsWith('966') ||
            compactDigits.startsWith('+'))
        ) {
          phone = compactDigits;
        } else if (!nationalId) {
          nationalId = compactDigits;
        } else if (!phone) {
          phone = compactDigits;
        }
        continue;
      }

      const detectedGender = parseGenderToken(token);
      if (detectedGender && gender === 'unspecified') {
        gender = detectedGender;
        continue;
      }

      remainingText.push(token);
    }

    if (remainingText.length > 0) {
      name = remainingText[0].trim();
      if (remainingText.length > 1) {
        group = remainingText.slice(1).join(' ').trim();
      }
    }

    if (!name && (nationalId || phone)) {
      name = `شخص ${results.length + 1}`;
    }

    if (name) {
      results.push({ name, nationalId, phone, group, gender });
    }
  }

  return results;
}

export function getGenderLabel(gender: Gender): string {
  switch (gender) {
    case 'male':
      return 'ذكر';
    case 'female':
      return 'أنثى';
    default:
      return 'غير محدد';
  }
}

export function findDuplicateNationalIds(people: Array<{ nationalId: string }>): Set<string> {
  const counts = new Map<string, number>();
  for (const person of people) {
    const clean = cleanIdInput(person.nationalId);
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const [id, count] of counts.entries()) {
    if (count > 1) duplicates.add(id);
  }
  return duplicates;
}
