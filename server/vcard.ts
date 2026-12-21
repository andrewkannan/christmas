import { GUEST_SIGNUP_DEFAULT_INVITER, type AdminUnifiedRecord } from '../src/types.ts';

export type VcardRoleFilter =
  | 'all'
  | 'church_member'
  | 'invited_guest'
  | 'direct_no_inviter'
  | 'direct_invited'
  | 'direct_guest'
  | 'arcade_guest'
  | 'new_guests'
  | 'needs_transport';

export type VcardAttendanceFilter =
  | 'all'
  | 'attended'
  | 'pending'
  | 'rsvp_confirmed'
  | 'rsvp_declined'
  | 'no_whatsapp'
  | 'not_reachable'
  | 'rsvp_unconfirmed';

function hasDirectRegisterInviter(rec: AdminUnifiedRecord): boolean {
  if (rec.source !== 'register' || rec.personType !== 'direct_guest') return false;
  const name = (rec.memberName || '').trim();
  if (!name) return false;
  if (name === GUEST_SIGNUP_DEFAULT_INVITER) return false;
  if (name === 'Singapore Guest Self Sign-Up') return false;
  return true;
}

export interface VcardFilterOptions {
  campus?: 'all' | 'jb' | 'sg';
  role?: VcardRoleFilter;
  attendance?: VcardAttendanceFilter;
  zone?: string;
  assignee?: string;
  q?: string;
}

export interface VcardExportResult {
  vcf: string;
  count: number;
  skippedNoPhone: number;
  dedupedCount: number;
}

type ContactTag = 'B' | 'I' | 'G';

const TAG_PRIORITY: Record<ContactTag, number> = {
  B: 3, // Church Member
  I: 2, // Invited Guest (brought by Church Member)
  G: 1, // Direct Guest (/register, /sgregister, /game, /sggame)
};

function resolveContactTag(personType: AdminUnifiedRecord['personType']): ContactTag {
  if (personType === 'church_member') return 'B';
  if (personType === 'invited_guest') return 'I';
  return 'G';
}

function resolveTagDescription(tag: ContactTag, record: AdminUnifiedRecord): string {
  if (tag === 'B') return 'Church Member (B)';
  if (tag === 'I') return 'Invited Guest (I)';
  if (record.personType === 'arcade_guest') return 'Direct Guest - Arcade (G)';
  return 'Direct Guest (G)';
}

/**
 * Normalizes a phone number into an iOS / WhatsApp friendly E.164 string (e.g. +60123456789 or +6591234567).
 * Returns null if no valid phone digits exist.
 */
export function formatPhoneForVcard(
  normalizedPhone: string,
  rawPhone: string,
  campus: 'jb' | 'sg'
): string | null {
  const digits = (normalizedPhone || rawPhone || '').replace(/\D/g, '');
  if (digits.length < 7) return null;

  if (digits.startsWith('60') || digits.startsWith('65')) {
    return `+${digits}`;
  }
  if (digits.startsWith('0')) {
    return campus === 'sg' ? `+65${digits.slice(1)}` : `+60${digits.slice(1)}`;
  }
  // 8-digit Singapore number missing +65 (works across both JB & SG records)
  if (digits.length === 8 && (digits.startsWith('6') || digits.startsWith('8') || digits.startsWith('9'))) {
    return `+65${digits}`;
  }
  // Malaysian mobile missing leading 0 / +60 (e.g. 102013878, 11114542276, 162912901)
  if (digits.startsWith('1') && digits.length >= 9 && digits.length <= 11) {
    return `+60${digits}`;
  }
  return `+${digits}`;
}

/**
 * Escapes RFC 2426 vCard 3.0 special characters and strips control chars to prevent property injection.
 */
function escapeVcardValue(value: string): string {
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim();
}

/**
 * Folds a vCard 3.0 content line to <= 75 UTF-8 octets per RFC 2426 Section 5.8.1
 * without splitting multi-byte UTF-8 characters. Prevents strict iOS/iCloud parsers
 * from aborting multi-contact imports on long NOTE lines.
 */
function foldVcardLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let maxBytes = 75;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
      maxBytes = 74; // Account for leading single-space fold prefix
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    parts.push(current);
  }
  return parts.join('\r\n ');
}

/**
 * Builds clean iPhone display name:
 *   - Church Member  -> "Andrew - B"
 *   - Invited Guest  -> "Andrew - I"
 *   - Direct/Arcade  -> "Andrew - G"
 */
export function buildTaggedContactName(rawName: string, tag: ContactTag): string {
  const cleaned = (rawName || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Prevent double suffix if already tagged manually
    .replace(/\s*-\s*[GIB]$/i, '')
    .trim();
  const base = cleaned || 'Christmas Guest';
  return `${base} - ${tag}`;
}

export function filterAdminRecordsForVcard(
  records: ReadonlyArray<AdminUnifiedRecord>,
  filters: VcardFilterOptions
): AdminUnifiedRecord[] {
  const campus = filters.campus ?? 'all';
  const role = filters.role ?? 'all';
  const attendance = filters.attendance ?? 'all';
  const zone = (filters.zone ?? 'ALL').trim();
  const assignee = (filters.assignee ?? 'ALL').trim();
  const q = (filters.q ?? '').trim().toLowerCase();

  return records.filter((r) => {
    if (campus === 'sg' && r.campus !== 'sg') return false;
    if (campus === 'jb' && r.campus !== 'jb') return false;

    if (role === 'church_member' && r.personType !== 'church_member') return false;
    if (role === 'invited_guest' && r.personType !== 'invited_guest') return false;
    if (
      role === 'direct_no_inviter' &&
      (r.personType !== 'direct_guest' || hasDirectRegisterInviter(r))
    ) {
      return false;
    }
    if (role === 'direct_invited' && !hasDirectRegisterInviter(r)) return false;
    if (role === 'direct_guest' && r.personType !== 'direct_guest') return false;
    if (role === 'arcade_guest' && r.personType !== 'arcade_guest') return false;
    if (role === 'new_guests' && r.personType === 'church_member') return false;
    if (role === 'needs_transport' && !r.needsTransport) return false;

    if (attendance === 'attended' && !r.attended) return false;
    if (attendance === 'pending' && r.attended) return false;
    if (
      attendance === 'rsvp_confirmed' &&
      r.rsvpStatus !== 'confirmed' &&
      r.followupOutcome !== 'will_come'
    ) {
      return false;
    }
    if (
      attendance === 'rsvp_declined' &&
      r.rsvpStatus !== 'declined' &&
      r.followupOutcome !== 'declined'
    ) {
      return false;
    }
    if (attendance === 'no_whatsapp' && r.followupOutcome !== 'no_whatsapp') {
      return false;
    }
    if (attendance === 'not_reachable' && r.followupOutcome !== 'not_reachable') {
      return false;
    }
    if (
      attendance === 'rsvp_unconfirmed' &&
      (r.rsvpStatus === 'confirmed' ||
        r.followupOutcome === 'will_come' ||
        r.rsvpStatus === 'declined' ||
        r.followupOutcome === 'declined')
    ) {
      return false;
    }

    if (zone && zone !== 'ALL' && r.churchZone !== zone) return false;
    if (assignee && assignee !== 'ALL') {
      if (assignee === 'UNASSIGNED') {
        if (r.assignedToMemberId) return false;
      } else if (String(r.assignedToMemberId ?? '') !== assignee) {
        return false;
      }
    }

    if (q) {
      const haystack = [
        r.soulName,
        r.soulPhone,
        r.soulNormalizedPhone,
        r.memberName,
        r.memberPhone,
        r.churchZone,
        r.address,
        r.code,
        r.notes,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

interface DedupedContact {
  phone: string;
  tag: ContactTag;
  record: AdminUnifiedRecord;
  maxSeats: number;
  needsTransport: boolean;
  pickupArea: string;
  rsvpConfirmed: boolean;
  attended: boolean;
  invitedBy: string;
}

/**
 * Generates an iPhone-ready vCard 3.0 (.vcf) string with CRLF endings, deduplicated by phone number
 * with priority Church Member (B) > Invited Guest (I) > Direct/Arcade Guest (G).
 */
export function buildAdminVcardExport(
  records: ReadonlyArray<AdminUnifiedRecord>,
  filters: VcardFilterOptions = {}
): VcardExportResult {
  const filtered = filterAdminRecordsForVcard(records, filters);
  const byPhone = new Map<string, DedupedContact>();
  let skippedNoPhone = 0;
  let dedupedCount = 0;

  for (const r of filtered) {
    const phone = formatPhoneForVcard(r.soulNormalizedPhone, r.soulPhone, r.campus);
    if (!phone) {
      skippedNoPhone += 1;
      continue;
    }

    const tag = resolveContactTag(r.personType);
    const inviter =
      r.personType === 'invited_guest' && r.memberName ? r.memberName.trim() : '';
    const existing = byPhone.get(phone);

    if (!existing) {
      byPhone.set(phone, {
        phone,
        tag,
        record: r,
        maxSeats: Math.max(1, r.memberCount || 1),
        needsTransport: Boolean(r.needsTransport),
        pickupArea: (r.pickupArea || '').trim(),
        rsvpConfirmed: r.rsvpStatus === 'confirmed',
        attended: Boolean(r.attended),
        invitedBy: inviter,
      });
    } else {
      dedupedCount += 1;
      // Keep the higher-priority classification (B > I > G), while preserving seats/transport/RSVP
      const incomingWins =
        TAG_PRIORITY[tag] > TAG_PRIORITY[existing.tag] ||
        (TAG_PRIORITY[tag] === TAG_PRIORITY[existing.tag] &&
          r.personType === 'direct_guest' &&
          existing.record.personType === 'arcade_guest');

      if (incomingWins) {
        existing.tag = tag;
        existing.record = r;
      }
      existing.maxSeats = Math.max(existing.maxSeats, Math.max(1, r.memberCount || 1));
      existing.needsTransport = existing.needsTransport || Boolean(r.needsTransport);
      if (!existing.pickupArea && r.pickupArea) {
        existing.pickupArea = r.pickupArea.trim();
      }
      existing.rsvpConfirmed = existing.rsvpConfirmed || r.rsvpStatus === 'confirmed';
      existing.attended = existing.attended || Boolean(r.attended);
      if (!existing.invitedBy && inviter) {
        existing.invitedBy = inviter;
      }
    }
  }

  // Sort alphabetically by tagged display name so iPhone import preview looks clean and organized
  const contacts = Array.from(byPhone.values()).sort((a, b) =>
    buildTaggedContactName(a.record.soulName, a.tag).localeCompare(
      buildTaggedContactName(b.record.soulName, b.tag),
      'en',
      { sensitivity: 'base' }
    )
  );

  const cards: string[] = [];
  for (const item of contacts) {
    const r = item.record;
    const isSg = r.campus === 'sg';
    const displayName = buildTaggedContactName(r.soulName, item.tag);
    const escapedFn = escapeVcardValue(displayName);
    const org = isSg ? 'CCC SG Christmas 2026' : 'CCCJB Christmas 2026';

    const noteParts: string[] = [
      `Type: ${resolveTagDescription(item.tag, r)}`,
      `Seats: ${item.maxSeats}`,
    ];
    if (item.invitedBy) {
      noteParts.push(`Invited by: ${item.invitedBy}`);
    }
    if (item.needsTransport) {
      noteParts.push(
        item.pickupArea ? `Transport: Yes (${item.pickupArea})` : 'Transport: Yes'
      );
    }
    if (item.rsvpConfirmed) {
      noteParts.push('RSVP: Confirmed');
    }
    if (item.attended) {
      noteParts.push('Attended: Yes');
    }
    if (r.churchZone) {
      noteParts.push(`Source: ${r.churchZone}`);
    }

    const uidKey = `xmas2026-${item.phone.replace(/\D/g, '')}@thisiscccbilingual.com`;

    // Native Apple iOS / iCloud vCard 3.0 format:
    // - Display name placed in Given Name slot (N:;DisplayName;;;) + FN so iPhone never flips "- G"
    // - Unique UID + PRODID + RFC 2426 75-octet folding so iOS Contacts / iCloud imports ALL cards cleanly
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'PRODID:-//CCCJB Bilingual//Christmas 2026//EN',
      `UID:${uidKey}`,
      `N:;${escapedFn};;;`,
      `FN:${escapedFn}`,
      `ORG:${escapeVcardValue(org)};`,
      `TEL;TYPE=CELL;TYPE=VOICE;TYPE=pref:${item.phone}`,
      `NOTE:${escapeVcardValue(noteParts.join(' | '))}`,
      'END:VCARD',
    ].map(foldVcardLine);

    cards.push(lines.join('\r\n'));
  }

  return {
    vcf: cards.length > 0 ? `${cards.join('\r\n')}\r\n` : '',
    count: contacts.length,
    skippedNoPhone,
    dedupedCount,
  };
}
