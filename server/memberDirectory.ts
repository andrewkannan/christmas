import { normalizePhoneForWhatsApp, stripInvisibleChars } from './phone.ts';

export interface ParsedDirectoryEntry {
  normalizedPhone: string;
  name: string;
  defaultSeats: number;
  shared: boolean;
}

export interface ParsedDirectoryCsvResult {
  totalRowsRead: number;
  locationFilteredOut: number;
  invalidRowsSkipped: number;
  duplicatesRemoved: number;
  sharedPhonesFlagged: number;
  entries: ParsedDirectoryEntry[];
}

/** RFC-4180 aware CSV line splitter supporting quoted fields and escaped quotes. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function normalizeHeader(h: string): string {
  return stripInvisibleChars(h).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function cleanDisplayName(raw: string): string {
  return stripInvisibleChars(raw).trim().replace(/\s+/g, ' ').slice(0, 80);
}

/**
 * Parses a past-event CSV (either full Excel export with Queue No/Name/Email/Phone/Location/Status
 * or a simplified 2-column Name,Phone CSV):
 * - Discards Email, Queue No, Total Amount, and all other non-essential PII columns.
 * - Filters strictly to `locationFilter` (default: 'JOHOR_BAHRU') whenever a Location column is present.
 * - Cleans invisible Unicode chars, normalizes Malaysian/SG/intl phones, and removes duplicate phones.
 * - Flags bulk shared coordinator phones (>2 distinct names on one phone) so public lookup skips them.
 */
export function parseMemberDirectoryCsv(
  csvText: string,
  options: { locationFilter?: string; defaultCountryCode?: string } = {}
): ParsedDirectoryCsvResult {
  const locationFilter = (options.locationFilter ?? 'JOHOR_BAHRU').trim().toUpperCase();
  const defaultCc = options.defaultCountryCode || '60';

  const rawLines = stripInvisibleChars(csvText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      totalRowsRead: 0,
      locationFilteredOut: 0,
      invalidRowsSkipped: 0,
      duplicatesRemoved: 0,
      sharedPhonesFlagged: 0,
      entries: [],
    };
  }

  const firstCols = splitCsvLine(rawLines[0]);
  const normalizedHeaders = firstCols.map(normalizeHeader);

  let nameIdx = normalizedHeaders.findIndex((h) => h === 'name' || h === 'fullname' || h === 'membername');
  let phoneIdx = normalizedHeaders.findIndex(
    (h) => h === 'phone' || h === 'phonenumber' || h === 'mobile' || h === 'whatsapp' || h === 'contact'
  );
  const locationIdx = normalizedHeaders.findIndex((h) => h === 'location' || h === 'branch' || h === 'zone');
  const statusIdx = normalizedHeaders.findIndex((h) => h === 'status');
  let seatsIdx = normalizedHeaders.findIndex(
    (h) =>
      h === 'adulttickets' ||
      h === 'tickets' ||
      h === 'seats' ||
      h === 'members' ||
      h === 'pax' ||
      h === 'quantity' ||
      h === 'count'
  );

  const hasHeader = nameIdx !== -1 && phoneIdx !== -1;
  if (!hasHeader) {
    // Support headerless 2- or 3-column Name,Phone[,Seats] paste
    nameIdx = 0;
    phoneIdx = 1;
    seatsIdx = firstCols.length >= 3 ? 2 : -1;
  }

  const dataLines = hasHeader ? rawLines.slice(1) : rawLines;
  let locationFilteredOut = 0;
  let invalidRowsSkipped = 0;

  interface RawCandidate {
    name: string;
    normalizedPhone: string;
    defaultSeats: number;
    secured: boolean;
  }

  const byPhone = new Map<string, RawCandidate[]>();

  for (const line of dataLines) {
    const cols = splitCsvLine(line);
    if (locationIdx !== -1 && locationFilter) {
      const loc = (cols[locationIdx] || '').trim().toUpperCase().replace(/\s+/g, '_');
      if (loc && loc !== locationFilter) {
        locationFilteredOut += 1;
        continue;
      }
    }

    const name = cleanDisplayName(cols[nameIdx] || '');
    const rawPhone = cols[phoneIdx] || '';
    const phoneCheck = normalizePhoneForWhatsApp(rawPhone, defaultCc);
    if (name.length < 2 || !phoneCheck.valid) {
      invalidRowsSkipped += 1;
      continue;
    }

    const rawSeats = seatsIdx !== -1 ? Number.parseInt(stripInvisibleChars(cols[seatsIdx] || '').trim(), 10) : 1;
    const defaultSeats = Number.isFinite(rawSeats) && rawSeats >= 1 ? Math.min(20, rawSeats) : 1;

    const status = statusIdx !== -1 ? (cols[statusIdx] || '').trim().toUpperCase() : '';
    const secured = status !== 'TICKET_CANCELLED';

    const list = byPhone.get(phoneCheck.normalizedPhone) ?? [];
    list.push({ name, normalizedPhone: phoneCheck.normalizedPhone, defaultSeats, secured });
    byPhone.set(phoneCheck.normalizedPhone, list);
  }

  let duplicatesRemoved = 0;
  let sharedPhonesFlagged = 0;
  const entries: ParsedDirectoryEntry[] = [];

  for (const [normalizedPhone, group] of byPhone.entries()) {
    if (group.length > 1) {
      duplicatesRemoved += group.length - 1;
    }
    const distinctLowerNames = new Set(group.map((g) => g.name.toLowerCase()));
    // Bulk coordinator / church office number shared across 3+ distinct people
    const isBulkShared = distinctLowerNames.size > 2;
    if (isBulkShared) {
      sharedPhonesFlagged += 1;
    }
    const sorted = [...group].sort((a, b) => Number(b.secured) - Number(a.secured));
    const chosen = sorted[0];
    entries.push({
      normalizedPhone,
      name: chosen.name,
      defaultSeats: chosen.defaultSeats,
      shared: isBulkShared,
    });
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  return {
    totalRowsRead: dataLines.length,
    locationFilteredOut,
    invalidRowsSkipped,
    duplicatesRemoved,
    sharedPhonesFlagged,
    entries,
  };
}
