export type ReserveLang = 'en' | 'ta';

export interface ReserveCopy {
  brandSub: string;
  langSwitchAria: string;
  heroEyebrow: string;
  heroTitle: string;
  heroLead: string;
  dateLabel: string;
  eventSub: string;
  timeArriveBy: string;
  venueSubHero: string;
  formStepTag: string;
  formTitle: string;
  formSub: string;
  section1Legend: string;
  phoneLabel: string;
  phoneHint: string;
  nameLabel: string;
  autofillApplied: (name: string) => string;
  autofillReservedApplied: (name: string, guestCount: number) => string;
  autofillSuggestLabel: (name: string) => string;
  autofillReservedSuggestLabel: (name: string, guestCount: number) => string;
  autofillUseBtn: string;
  selfCheckTitle: string;
  selfCheckSub: string;
  familySeatsLabel: string;
  revivalSeatsPrompt: (seats: number) => string;
  reservedSeatsPrompt: (seats: number, guestCount: number) => string;
  revivalSeatsConfirmBtn: string;
  reservedSeatsConfirmBtn: string;
  revivalSeatsConfirmed: string;
  section2Legend: string;
  section2IntroWithSelf: string;
  section2IntroOnlyFriends: string;
  friendBadge: (idx: number) => string;
  friendSavedTag: string;
  friendNewBadge: (idx: number) => string;
  removeBtn: string;
  removeBtnAria: (idx: number) => string;
  friendNameLabel: string;
  friendNamePlaceholder: string;
  friendPhoneLabel: string;
  friendPhonePlaceholder: string;
  friendSeatsLabel: string;
  addFirstFriendBtn: string;
  addAnotherFriendBtn: string;
  summaryTotalLabel: string;
  summaryYourSeats: (seats: number) => string;
  summaryFriendsSeats: (count: number, seats: number) => string;
  submittingLabel: string;
  submitDefault: string;
  submitSelfAndFriends: (totalSeats: number, friendCount: number) => string;
  submitSelfOnly: (seats: number) => string;
  submitFriendsOnly: (seats: number, friendCount: number) => string;
  trustNote: string;
  seatsLabel: (n: number) => string;
  // Validation messages
  errMemberName: string;
  errMemberPhoneEmpty: string;
  errMemberPhoneInvalid: string;
  errNeedOneOrSelf: string;
  errFriendName: string;
  errFriendPhoneEmpty: string;
  errFriendPhoneInvalid: string;
  errSubmitFallback: string;
  // Confirmation screen
  doneStepTag: string;
  doneTitle: (name: string) => string;
  doneLeadWithFriends: (totalSeats: number) => string;
  doneLeadSelfOnly: (totalSeats: number) => string;
  rosterListAria: string;
  rosterSelfTag: (seats: number) => string;
  rosterFriendTag: (seats: number) => string;
  sendInviteBtn: string;
  googleMapsBtn: string;
  wazeBtn: string;
  googleCalBtn: string;
  icsBtn: string;
  icsError: string;
  moreFriendsPrompt: string;
  addMoreFriendsBtn: string;
  anotherMemberBtn: string;
  routeTitle: (building: string) => string;
  routeSub: string;
  qrReminderTitle: string;
  qrReminderBody: (dateLabel: string) => string;
  arrivalTipsAria: string;
  tipDriveBadge: string;
  tipDriveText: (building: string) => string;
  tipParkBadge: string;
  tipParkText: string;
  tipLiftBadge: string;
  tipLiftText: (floor: string, room: string, arriveBy: string) => string;
  // Accessibility helpers
  removeSelfSeatAria: string;
  addSelfSeatAria: string;
  selfSeatsInputAria: string;
  removeFriendSeatAria: (idx: number) => string;
  addFriendSeatAria: (idx: number) => string;
  friendSeatsInputAria: (idx: number) => string;
}

const enSeats = (n: number) => (n === 1 ? '1 seat' : `${n} seats`);
const taSeats = (n: number) => (n === 1 ? '1 இருக்கை' : `${n} இருக்கைகள்`);

export const RESERVE_COPY: Record<ReserveLang, ReserveCopy> = {
  en: {
    brandSub: 'CHURCH MEMBER RESERVATION',
    langSwitchAria: 'Choose form language',
    heroEyebrow: 'Church Members · Family & Friends',
    heroTitle: 'Reserve seats for you, family & friends',
    heroLead:
      'Save seats for yourself and your family members for our Christmas Celebration, and register the friends or invited guests you’re bringing along.',
    dateLabel: 'Thursday, 24 December 2026',
    eventSub: 'Christmas Celebration',
    timeArriveBy: 'Please arrive by 7:15 PM',
    venueSubHero: 'Auditorium 3 · Jalan Dato Abdullah Tahir, Johor Bahru',
    formStepTag: 'Church Member Reservation',
    formTitle: 'Reserve seats for family & friends',
    formSub:
      'Start with your WhatsApp number — we’ll autofill your existing reservation (including guests) or your REVIVAL CONFERENCE record so you can update details or add guests faster!',
    section1Legend: '1. Your Details & Family Members',
    phoneLabel: 'Your WhatsApp number',
    phoneHint: 'e.g. 012-345 6789 (or +65 8123 4567)',
    nameLabel: 'Your name',
    autofillApplied: (name) =>
      `Welcome back, ${name}! Filled in from your REVIVAL CONFERENCE record (edit anytime).`,
    autofillReservedApplied: (name, guestCount) =>
      guestCount > 0
        ? `Welcome back, ${name}! Loaded your saved family seats & ${guestCount} ${guestCount === 1 ? 'invited guest' : 'invited guests'} — edit details or add more guests below.`
        : `Welcome back, ${name}! Loaded your saved family reservation — update details or add invited guests below.`,
    autofillSuggestLabel: (name) => `REVIVAL CONFERENCE record found: ${name}`,
    autofillReservedSuggestLabel: (name, guestCount) =>
      guestCount > 0
        ? `Existing reservation found for ${name} (+${guestCount} ${guestCount === 1 ? 'guest' : 'guests'})`
        : `Existing reservation found for ${name}`,
    autofillUseBtn: 'Load my details',
    selfCheckTitle: 'Reserve seats for me & my family members',
    selfCheckSub:
      'Uncheck if you already booked your own seats and only want to add invited friends or guests.',
    familySeatsLabel: 'Seats for you & family members:',
    revivalSeatsPrompt: (seats) =>
      `From your REVIVAL CONFERENCE tickets, we pre-filled ${enSeats(seats)} for your family members. Please confirm if you’d like to add (+) or reduce (−), then continue to invited friends below.`,
    reservedSeatsPrompt: (seats, guestCount) =>
      guestCount > 0
        ? `You currently have ${enSeats(seats)} reserved for your family & ${guestCount} ${guestCount === 1 ? 'invited guest' : 'invited guests'} loaded below. Adjust (+ / −) or edit/add guests anytime.`
        : `You currently have ${enSeats(seats)} reserved for your family. Adjust with + / − if needed, or add invited friends below.`,
    revivalSeatsConfirmBtn: 'Confirm seats & add friends ↓',
    reservedSeatsConfirmBtn: 'Jump to invited guests ↓',
    revivalSeatsConfirmed: 'Family seats confirmed — add any friends you’re bringing below.',
    section2Legend: '2. Friends & Invited Guests You’re Bringing',
    section2IntroWithSelf:
      'Add each friend, colleague, or invited guest you’re bringing with their name and WhatsApp number. Leave blank if you’re only reserving for your own family right now.',
    section2IntroOnlyFriends:
      'Add each friend, colleague, or invited guest you’re bringing with their name and WhatsApp number.',
    friendBadge: (idx) => `Invited Friend / Guest #${idx}`,
    friendSavedTag: 'Already reserved · Editable',
    friendNewBadge: (idx) => `Add New Friend / Guest #${idx}`,
    removeBtn: 'Remove',
    removeBtnAria: (idx) => `Remove Invited Friend or Guest #${idx}`,
    friendNameLabel: 'Friend / Guest name',
    friendNamePlaceholder: 'e.g. Sarah Tan',
    friendPhoneLabel: 'WhatsApp number',
    friendPhonePlaceholder: 'e.g. 016-778 8899',
    friendSeatsLabel: 'Seats for this friend & their family:',
    addFirstFriendBtn: 'Add a friend or invited guest',
    addAnotherFriendBtn: 'Add another friend / guest',
    summaryTotalLabel: 'Total seats to reserve',
    summaryYourSeats: (seats) => `You & family members: ${enSeats(seats)}`,
    summaryFriendsSeats: (count, seats) => `Invited friends (${count}): ${enSeats(seats)}`,
    submittingLabel: 'Saving reservation…',
    submitDefault: 'Reserve seats',
    submitSelfAndFriends: (totalSeats, friendCount) =>
      `Reserve ${enSeats(totalSeats)} (Family + ${friendCount} ${friendCount === 1 ? 'friend' : 'friends'})`,
    submitSelfOnly: (seats) => (seats === 1 ? 'Reserve my seat' : `Reserve ${seats} family seats`),
    submitFriendsOnly: (seats, friendCount) =>
      `Reserve ${enSeats(seats)} for ${friendCount} ${friendCount === 1 ? 'friend' : 'friends'}`,
    trustNote: 'Saved directly to the CCCJB Bilingual Christmas welcome list.',
    seatsLabel: enSeats,
    errMemberName: 'Please enter your name (at least 2 characters).',
    errMemberPhoneEmpty: 'Please enter your WhatsApp number.',
    errMemberPhoneInvalid: 'Please enter a valid mobile number, for example 012-345 6789.',
    errNeedOneOrSelf:
      'Please add at least one friend or guest, or check “Reserve seats for me & my family members”.',
    errFriendName: 'Please enter their name (at least 2 characters).',
    errFriendPhoneEmpty: 'Please enter their WhatsApp / mobile number.',
    errFriendPhoneInvalid: 'Please enter a valid mobile number, e.g. 012-345 6789.',
    errSubmitFallback:
      'We couldn’t save your reservation right now. Please check your connection and try again.',
    doneStepTag: 'All set · Christmas Celebration',
    doneTitle: (name) => `Seats reserved, ${name}!`,
    doneLeadWithFriends: (totalSeats) =>
      `We’ve saved ${enSeats(totalSeats)} for our Christmas Celebration. Tap below to send a warm WhatsApp invitation straight to each friend you’re bringing!`,
    doneLeadSelfOnly: (totalSeats) =>
      `We’ve saved ${enSeats(totalSeats)} for you & your family members. See you at our Christmas Celebration!`,
    rosterListAria: 'Reserved seats list',
    rosterSelfTag: (seats) => `You & family · ${enSeats(seats)}`,
    rosterFriendTag: (seats) => `Invited friend · ${enSeats(seats)}`,
    sendInviteBtn: 'Send Invite',
    googleMapsBtn: 'Directions in Google Maps',
    wazeBtn: 'Open in Waze',
    googleCalBtn: 'Add to Google Calendar',
    icsBtn: 'Apple / Outlook calendar',
    icsError: 'Couldn’t create the calendar file on this device. Try “Google Calendar” instead.',
    moreFriendsPrompt: 'Need to update details or bring more friends?',
    addMoreFriendsBtn: 'Update reservation / add more friends',
    anotherMemberBtn: 'Reserve for another member',
    routeTitle: (building) => `Your way to ${building}`,
    routeSub:
      'Follow the quick guide below or tap each stop on the 3D map to preview driving in, parking after Level 3 (Level 4 & above), and taking the car park lift to Level 8, Auditorium 3.',
    qrReminderTitle: 'Need directions on the day of celebration?',
    qrReminderBody: (dateLabel) =>
      `Just scan the QR code again on ${dateLabel} — this page will open straight back to your saved seats, Google Maps / Waze links, and the 3D driving, parking & lift guide.`,
    arrivalTipsAria: 'Quick driving, parking and lift instructions',
    tipDriveBadge: 'Drive in',
    tipDriveText: (building) =>
      `Turn into the ${building} driveway right off Jalan Dato Abdullah Tahir (coming by Grab? Drop off at Main Lobby).`,
    tipParkBadge: 'Park L4+',
    tipParkText: 'Drive up the car park ramp past Level 3 and park on Level 4 or above.',
    tipLiftBadge: 'Lift → L8',
    tipLiftText: (floor, room, arriveBy) =>
      `Take the car park lift straight to ${floor} and follow our Christmas signs to ${room} (please arrive by ${arriveBy}).`,
    removeSelfSeatAria: 'Remove one family seat',
    addSelfSeatAria: 'Add one family seat',
    selfSeatsInputAria: 'Number of seats for you and family members',
    removeFriendSeatAria: (idx) => `Remove one seat for Invited Friend #${idx}`,
    addFriendSeatAria: (idx) => `Add one seat for Invited Friend #${idx}`,
    friendSeatsInputAria: (idx) => `Seats for Invited Friend #${idx}`,
  },

  ta: {
    brandSub: 'சபை உறுப்பினர் இருக்கை முன்பதிவு',
    langSwitchAria: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    heroEyebrow: 'சபை உறுப்பினர்கள் · குடும்பம் & நண்பர்கள்',
    heroTitle: 'உங்கள் குடும்பம் & நண்பர்களுக்கான கிறிஸ்துமஸ் இருக்கை முன்பதிவு',
    heroLead:
      'எங்கள் கிறிஸ்துமஸ் கொண்டாட்டத்தில் உங்களுக்கும் உங்கள் குடும்ப உறுப்பினர்களுக்கும் இருக்கைகளை முன்பதிவு செய்து, நீங்கள் அழைத்து வரும் நண்பர்கள் மற்றும் விருந்தினர்களின் விவரங்களையும் சேர்க்கவும்.',
    dateLabel: 'வியாழன், 24 டிசம்பர் 2026',
    eventSub: 'கிறிஸ்துமஸ் கொண்டாட்டம்',
    timeArriveBy: 'இரவு 7:15 மணிக்குள் வருகை தரவும்',
    venueSubHero: 'Auditorium 3 · Jalan Dato Abdullah Tahir, Johor Bahru',
    formStepTag: 'சபை உறுப்பினர் முன்பதிவு',
    formTitle: 'குடும்பம் & நண்பர்களுக்கான இருக்கைகள்',
    formSub:
      'முதலில் உங்கள் WhatsApp எண்ணை உள்ளிடவும் — உங்கள் முந்தைய முன்பதிவு (விருந்தினர்கள் உட்பட) அல்லது REVIVAL CONFERENCE விவரம் தானாக நிரப்பப்படும்!',
    section1Legend: '1. உங்கள் விவரம் & குடும்ப உறுப்பினர்கள்',
    phoneLabel: 'உங்கள் WhatsApp எண்',
    phoneHint: 'எ.கா: 012-345 6789 (அல்லது +65 8123 4567)',
    nameLabel: 'உங்கள் பெயர்',
    autofillApplied: (name) =>
      `மீண்டும் வருக, ${name}! REVIVAL CONFERENCE பதிவிலிருந்து உங்கள் பெயர் நிரப்பப்பட்டது (தேவையானால் மாற்றலாம்).`,
    autofillReservedApplied: (name, guestCount) =>
      guestCount > 0
        ? `மீண்டும் வருக, ${name}! உங்கள் முன்பதிவு & ${guestCount} அழைக்கப்பட்ட விருந்தினர்கள் நிரப்பப்பட்டன — விவரங்களை மாற்றலாம் அல்லது மேலும் சேர்க்கலாம்.`
        : `மீண்டும் வருக, ${name}! உங்கள் குடும்ப இருக்கை முன்பதிவு நிரப்பப்பட்டது — மாற்றலாம் அல்லது கீழே நண்பர்களைச் சேர்க்கலாம்.`,
    autofillSuggestLabel: (name) => `REVIVAL CONFERENCE பதிவு உள்ளது: ${name}`,
    autofillReservedSuggestLabel: (name, guestCount) =>
      guestCount > 0
        ? `ஏற்கனவே முன்பதிவு உள்ளது: ${name} (+${guestCount} விருந்தினர்கள்)`
        : `ஏற்கனவே முன்பதிவு உள்ளது: ${name}`,
    autofillUseBtn: 'விவரங்களை நிரப்பு',
    selfCheckTitle: 'எனக்கும் என் குடும்ப உறுப்பினர்களுக்கும் இருக்கை பதிவு செய்',
    selfCheckSub:
      'உங்கள் இருக்கைகளை ஏற்கனவே பதிவு செய்துவிட்டால், இதைத் தேர்வு நீக்கி நண்பர்களை மட்டும் சேர்க்கலாம்.',
    familySeatsLabel: 'உங்கள் & குடும்ப உறுப்பினர்களுக்கான இருக்கைகள்:',
    revivalSeatsPrompt: (seats) =>
      `உங்கள் REVIVAL CONFERENCE டிக்கெட் பதிவின்படி ${taSeats(seats)} நிரப்பப்பட்டுள்ளன. கூட்ட (+) அல்லது குறைக்க (−) விரும்பினால் மாற்றி உறுதிப்படுத்தி, கீழே நண்பர்களைச் சேர்க்கவும்.`,
    reservedSeatsPrompt: (seats, guestCount) =>
      guestCount > 0
        ? `தற்போது உங்கள் குடும்பத்திற்கு ${taSeats(seats)} மற்றும் ${guestCount} விருந்தினர்கள் பதிவு செய்யப்பட்டுள்ளன. கீழே மாற்றலாம் அல்லது புதிய நண்பர்களைச் சேர்க்கலாம்.`
        : `தற்போது உங்கள் குடும்பத்திற்கு ${taSeats(seats)} பதிவு செய்யப்பட்டுள்ளன. மாற்றலாம் அல்லது கீழே நண்பர்களைச் சேர்க்கலாம்.`,
    revivalSeatsConfirmBtn: 'இருக்கைகளை உறுதி செய் & நண்பர்களைச் சேர் ↓',
    reservedSeatsConfirmBtn: 'விருந்தினர் பட்டியலுக்குச் செல் ↓',
    revivalSeatsConfirmed: 'குடும்ப இருக்கைகள் உறுதி செய்யப்பட்டது — கீழே நீங்கள் அழைக்கும் நண்பர்களைச் சேர்க்கலாம்.',
    section2Legend: '2. நீங்கள் அழைத்து வரும் நண்பர்கள் & விருந்தினர்கள்',
    section2IntroWithSelf:
      'நீங்கள் அழைத்து வரும் நண்பர்கள், உறவினர்கள் அல்லது விருந்தினர்களின் பெயர் மற்றும் WhatsApp எண்ணைச் சேர்க்கவும். தற்போது உங்கள் குடும்பத்திற்கு மட்டும் பதிவு செய்தால் இதை காலியாக விடலாம்.',
    section2IntroOnlyFriends:
      'நீங்கள் அழைத்து வரும் நண்பர்கள், உறவினர்கள் அல்லது விருந்தினர்களின் பெயர் மற்றும் WhatsApp எண்ணைச் சேர்க்கவும்.',
    friendBadge: (idx) => `அழைக்கப்படும் நண்பர் / விருந்தினர் #${idx}`,
    friendSavedTag: 'ஏற்கனவே பதிவு · மாற்றலாம்',
    friendNewBadge: (idx) => `புதிய நண்பர் / விருந்தினர் #${idx}`,
    removeBtn: 'நீக்கு',
    removeBtnAria: (idx) => `நண்பர் / விருந்தினர் #${idx} ஐ நீக்கு`,
    friendNameLabel: 'நண்பர் / விருந்தினர் பெயர்',
    friendNamePlaceholder: 'எ.கா: Sarah Tan',
    friendPhoneLabel: 'WhatsApp எண்',
    friendPhonePlaceholder: 'எ.கா: 016-778 8899',
    friendSeatsLabel: 'இந்த நண்பர் & குடும்பத்திற்கான இருக்கைகள்:',
    addFirstFriendBtn: 'நண்பர் அல்லது விருந்தினரைச் சேர்',
    addAnotherFriendBtn: 'மற்றொரு நண்பர் / விருந்தினரைச் சேர்',
    summaryTotalLabel: 'மொத்த முன்பதிவு இருக்கைகள்',
    summaryYourSeats: (seats) => `நீங்கள் & குடும்ப உறுப்பினர்கள்: ${taSeats(seats)}`,
    summaryFriendsSeats: (count, seats) => `அழைக்கப்படும் நண்பர்கள் (${count}): ${taSeats(seats)}`,
    submittingLabel: 'முன்பதிவு சேமிக்கப்படுகிறது…',
    submitDefault: 'இருக்கைகளை முன்பதிவு செய்',
    submitSelfAndFriends: (totalSeats, friendCount) =>
      `${taSeats(totalSeats)} முன்பதிவு செய் (குடும்பம் + ${friendCount} நண்பர்கள்)`,
    submitSelfOnly: (seats) => `${taSeats(seats)} முன்பதிவு செய்`,
    submitFriendsOnly: (seats, friendCount) =>
      `${friendCount} நண்பர்களுக்காக ${taSeats(seats)} முன்பதிவு செய்`,
    trustNote: 'CCCJB Bilingual கிறிஸ்துமஸ் வரவேற்புப் பட்டியலில் பாதுகாப்பாக சேமிக்கப்படும்.',
    seatsLabel: taSeats,
    errMemberName: 'உங்கள் பெயரை உள்ளிடவும் (குறைந்தது 2 எழுத்துகள்).',
    errMemberPhoneEmpty: 'உங்கள் WhatsApp எண்ணை உள்ளிடவும்.',
    errMemberPhoneInvalid: 'சரியான மொபைல் எண்ணை உள்ளிடவும் (எ.கா: 012-345 6789).',
    errNeedOneOrSelf:
      'குறைந்தது ஒரு நண்பர்/விருந்தினரைச் சேர்க்கவும் அல்லது “எனக்கும் என் குடும்ப உறுப்பினர்களுக்கும் இருக்கை பதிவு செய்” என்பதைத் தேர்ந்தெடுக்கவும்.',
    errFriendName: 'அவர்களின் பெயரை உள்ளிடவும் (குறைந்தது 2 எழுத்துகள்).',
    errFriendPhoneEmpty: 'அவர்களின் WhatsApp / மொபைல் எண்ணை உள்ளிடவும்.',
    errFriendPhoneInvalid: 'சரியான மொபைல் எண்ணை உள்ளிடவும் (எ.கா: 012-345 6789).',
    errSubmitFallback:
      'தற்போது முன்பதிவைச் சேமிக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
    doneStepTag: 'முன்பதிவு முடிந்தது · கிறிஸ்துமஸ் கொண்டாட்டம்',
    doneTitle: (name) => `இருக்கைகள் முன்பதிவு செய்யப்பட்டது, ${name}!`,
    doneLeadWithFriends: (totalSeats) =>
      `எங்கள் கிறிஸ்துமஸ் கொண்டாட்டத்திற்காக ${taSeats(totalSeats)} சேமிக்கப்பட்டுள்ளன. நீங்கள் அழைத்து வரும் நண்பர்களுக்கு கீழே உள்ள பொத்தானை அழுத்தி WhatsApp அழைப்பிதழை அனுப்பவும்!`,
    doneLeadSelfOnly: (totalSeats) =>
      `உங்களுக்கும் உங்கள் குடும்ப உறுப்பினர்களுக்கும் ${taSeats(totalSeats)} சேமிக்கப்பட்டுள்ளன. கிறிஸ்துமஸ் கொண்டாட்டத்தில் சந்திப்போம்!`,
    rosterListAria: 'முன்பதிவு செய்யப்பட்ட இருக்கைகள் பட்டியல்',
    rosterSelfTag: (seats) => `நீங்கள் & குடும்பம் · ${taSeats(seats)}`,
    rosterFriendTag: (seats) => `அழைக்கப்படும் நண்பர் · ${taSeats(seats)}`,
    sendInviteBtn: 'அழைப்பிதழ் அனுப்பு',
    googleMapsBtn: 'Google Maps வழிமுறைகள்',
    wazeBtn: 'Waze-இல் திறக்கவும்',
    googleCalBtn: 'Google Calendar-இல் சேர்',
    icsBtn: 'Apple / Outlook காலண்டர்',
    icsError: 'இந்த சாதனத்தில் காலண்டர் கோப்பை உருவாக்க முடியவில்லை. Google Calendar-ஐ முயற்சிக்கவும்.',
    moreFriendsPrompt: 'விவரங்களை மாற்ற அல்லது மேலும் நண்பர்களைச் சேர்க்க வேண்டுமா?',
    addMoreFriendsBtn: 'முன்பதிவை மாற்று / மேலும் நண்பர்களைச் சேர்',
    anotherMemberBtn: 'மற்றொரு உறுப்பினருக்காக முன்பதிவு செய்',
    routeTitle: (building) => `${building} செல்லும் வழி`,
    routeSub:
      'கீழே உள்ள வழிமுறைகளைப் பார்க்கவும் அல்லது 3D வரைபடத்தில் ஒவ்வொரு நிறுத்தத்தையும் தட்டி உள்ளே ஓட்டிச் செல்வது, 3-ஆம் தளத்திற்குப் பிறகு (தளம் 4+) வாகனத்தை நிறுத்துவது மற்றும் 8-ஆம் தளத்திற்கு லிஃப்ட் வழியாகச் செல்வது எப்படி என்பதைப் பார்க்கவும்.',
    qrReminderTitle: 'கொண்டாட்ட நாளில் வழிகாட்டுதல் தேவையா?',
    qrReminderBody: () =>
      'வியாழக்கிழமை, 24 டிசம்பர் அன்று மீண்டும் QR குறியீட்டை ஸ்கேன் செய்யவும் — உங்கள் முன்பதிவு, Google Maps / Waze இணைப்புகள் மற்றும் 3D வாகனம் நிறுத்துதல் & லிஃப்ட் வழிகாட்டி உடனே திறக்கும்.',
    arrivalTipsAria: 'வாகனம் ஓட்டுதல், நிறுத்துதல் மற்றும் லிஃப்ட் வழிமுறைகள்',
    tipDriveBadge: 'உள்ளே செல்ல',
    tipDriveText: (building) =>
      `Jalan Dato Abdullah Tahir சாலையிலிருந்து நேராக ${building} வாகன நுழைவாயிலில் திரும்பவும் (Grab-இல் வந்தால் Main Lobby-இல் இறங்கவும்).`,
    tipParkBadge: 'தளம் 4+ பார்க்கிங்',
    tipParkText: 'தளம் 1–3-ஐத் தாண்டி மேலே ஓட்டிச் சென்று, தளம் 4 அல்லது அதற்கு மேல் வாகனத்தை நிறுத்தவும்.',
    tipLiftBadge: 'லிஃப்ட் → தளம் 8',
    tipLiftText: (_floor, room, arriveBy) =>
      `பார்க்கிங் லிஃப்டில் நேராக தளம் 8-க்குச் சென்று கிறிஸ்துமஸ் வழிகாட்டிப் பலகைகளைப் பின்பற்றி ${room}-க்கு வரவும் (${arriveBy}-க்குள் வரவும்).`,
    removeSelfSeatAria: 'குடும்ப இருக்கை ஒன்றைக் குறை',
    addSelfSeatAria: 'குடும்ப இருக்கை ஒன்றைக் கூட்டு',
    selfSeatsInputAria: 'உங்கள் & குடும்ப உறுப்பினர்களுக்கான இருக்கை எண்ணிக்கை',
    removeFriendSeatAria: (idx) => `நண்பர் #${idx} இருக்கை ஒன்றைக் குறை`,
    addFriendSeatAria: (idx) => `நண்பர் #${idx} இருக்கை ஒன்றைக் கூட்டு`,
    friendSeatsInputAria: (idx) => `நண்பர் #${idx} இருக்கை எண்ணிக்கை`,
  },
};
