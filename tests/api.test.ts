import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/index.ts';
import { normalizePhoneForWhatsApp } from '../server/phone.ts';
import { sanitizeCsvCell } from '../server/routes.ts';
import { buildAdminVcardExport } from '../server/vcard.ts';
import type { ArcadeDatabase } from '../server/db.ts';
import type { Express } from 'express';

describe('Phone normalization for WhatsApp', () => {
  it('converts local Malaysian numbers starting with 0 to 60 prefix', () => {
    const res = normalizePhoneForWhatsApp('012-345 6789', '60');
    expect(res.valid).toBe(true);
    expect(res.normalizedPhone).toBe('60123456789');
  });

  it('converts 8-digit Singapore numbers with countryCode 65', () => {
    const res = normalizePhoneForWhatsApp('9123 4567', '65');
    expect(res.valid).toBe(true);
    expect(res.normalizedPhone).toBe('6591234567');
  });

  it('respects explicit + international prefix without double-prepending', () => {
    const res = normalizePhoneForWhatsApp('+65 8123-4567', '60');
    expect(res.valid).toBe(true);
    expect(res.normalizedPhone).toBe('6581234567');
  });

  it('rejects all-identical dummy phone numbers', () => {
    const res = normalizePhoneForWhatsApp('0000000000', '60');
    expect(res.valid).toBe(false);
  });
});

describe('CSV injection sanitization', () => {
  it('prefixes dangerous spreadsheet formula starters with a single quote', () => {
    expect(sanitizeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeCsvCell('+6012345')).toBe("'+6012345");
    expect(sanitizeCsvCell('@malicious')).toBe("'@malicious");
  });
});

describe('Christmas Pocket Arcade API & Security', () => {
  let app: Express;
  let db: ArcadeDatabase;

  beforeEach(() => {
    process.env.TEAM_PIN = '7788';
    const created = createApp(':memory:');
    app = created.app;
    db = created.db;
  });

  afterEach(() => {
    db.close();
  });

  it('serves public event config and valid RFC 5545 .ics calendar file', async () => {
    const cfg = await request(app).get('/api/public/config').expect(200);
    expect(cfg.body.settings.churchName).toBe('CCC JB Bilingual');
    expect(cfg.body.settings.eventTitle).toContain('Christmas');
    expect(cfg.body.settings.giftDescription).toBe('Christmas Blessing Gift');
    expect(cfg.body.googleCalendarUrl).toContain('calendar.google.com');

    const ics = await request(app).get('/api/calendar.ics').expect(200);
    expect(ics.headers['content-type']).toContain('text/calendar');
    expect(ics.headers['content-disposition']).toContain('inline');
    expect(ics.text).toContain('BEGIN:VCALENDAR');
    expect(ics.text).toContain('BEGIN:VEVENT');
  });

  it('submits a winner lead idempotently and allows marking gift claimed via token', async () => {
    const payload = {
      name: 'Sarah Lim',
      phone: '017-889 2211',
      countryCode: '60',
      gamePlayed: 'gift-rush',
      score: 24,
      targetScore: 18,
      volunteerName: 'Andrew',
      clientRequestId: 'req-sarah-001',
    };

    const res1 = await request(app).post('/api/leads').send(payload).expect(201);
    expect(res1.body.claim.redemptionCode).toMatch(/^XMAS-/);
    expect(res1.body.claim.giftClaimed).toBe(false);

    // Duplicate retry returns exact same redemption code without creating a second row
    const res2 = await request(app).post('/api/leads').send(payload).expect(201);
    expect(res2.body.claim.redemptionCode).toBe(res1.body.claim.redemptionCode);

    // Mark gift claimed via unguessable claimToken
    const claimRes = await request(app)
      .post(`/api/public/claim/${res1.body.claim.claimToken}`)
      .expect(200);
    expect(claimRes.body.claim.giftClaimed).toBe(true);
  });

  it('blocks unauthenticated access to team leads and enforces PIN rate limiting', async () => {
    await request(app).get('/api/team/leads').expect(401);
    await request(app).get('/api/team/leads/export.csv').expect(401);
    await request(app).get('/api/team/master-stats').expect(401);
    await request(app).get('/api/team/activity-log').expect(401);

    // 5 wrong PIN attempts -> 6th attempt gets 429 rate limited
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.99')
        .send({ pin: '0000' })
        .expect(401);
    }
    await request(app)
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ pin: '7788' })
      .expect(429);
  });

  it('allows authenticated team session to view leads, toggle status, export CSV, and update settings', async () => {
    await request(app)
      .post('/api/leads')
      .send({
        name: '=EvilFormulaName',
        phone: '0123456789',
        countryCode: '60',
        gamePlayed: 'tap-duel',
        score: 30,
        targetScore: 15,
        volunteerName: 'Grace',
        clientRequestId: 'req-grace-01',
      })
      .expect(201);

    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.12')
      .send({ pin: '7788' })
      .expect(200);

    const leadsRes = await agent.get('/api/team/leads').expect(200);
    expect(leadsRes.body.leads).toHaveLength(1);
    expect(leadsRes.body.leads[0].normalizedPhone).toBe('60123456789');
    expect(leadsRes.body.leads[0].whatsappUrl).toContain('https://wa.me/60123456789?text=');

    const leadId = leadsRes.body.leads[0].id as number;
    const patched = await agent
      .patch(`/api/team/leads/${leadId}`)
      .send({ whatsappSent: true, giftClaimed: true, notes: 'Loves acoustic music' })
      .expect(200);
    expect(patched.body.lead.whatsappSent).toBe(true);
    expect(patched.body.lead.giftClaimed).toBe(true);

    const csvRes = await agent.get('/api/team/leads/export.csv').expect(200);
    expect(csvRes.text).toContain("'=EvilFormulaName");

    const currentSettings = (await agent.get('/api/public/config').expect(200)).body.settings;
    const updatedSettingsRes = await agent
      .put('/api/team/settings')
      .send({
        ...currentSettings,
        defaultCountryCode: '65',
        churchName: 'City Light Youth',
        wazeUrl: 'https://waze.com/ul?q=City%20Light%20Youth&navigate=yes',
      })
      .expect(200);
    expect(updatedSettingsRes.body.settings.defaultCountryCode).toBe('65');
    expect(updatedSettingsRes.body.settings.churchName).toBe('City Light Youth');
    expect(updatedSettingsRes.body.settings.wazeUrl).toContain('waze.com');

    const qrRes = await agent
      .get('/api/team/qr.svg?url=https%3A%2F%2Farcade.example.com%2F%3Fvs%3DAndrew')
      .expect(200);
    expect(qrRes.headers['content-type']).toContain('image/svg+xml');
    const svgMarkup = qrRes.text ?? Buffer.from(qrRes.body).toString('utf8');
    expect(svgMarkup).toContain('<svg');
  });

  it('serves built SPA index.html for /?vs=Andrew, /team, and /storyboard routes', async () => {
    const rootHtml = await request(app).get('/?vs=Andrew&target=18').expect(200);
    expect(rootHtml.text).toContain('<div id="root"></div>');

    const teamHtml = await request(app).get('/team').expect(200);
    expect(teamHtml.text).toContain('<div id="root"></div>');

    const storyboardHtml = await request(app).get('/storyboard').expect(200);
    expect(storyboardHtml.text).toContain('<div id="root"></div>');
  });

  it('returns clean zeroed Master Analytics on an empty database and rejects spoofed team events', async () => {
    // Public /api/events must reject team-only eventType 'team_whatsapp_followup'
    await request(app)
      .post('/api/events')
      .send({
        visitorId: 'vis-spoof-01',
        eventType: 'team_whatsapp_followup',
      })
      .expect(400);

    const httpsLogin = await request(app)
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.43')
      .set('X-Forwarded-Proto', 'https')
      .send({ pin: '7788' })
      .expect(200);
    expect(String(httpsLogin.headers['set-cookie'])).toContain('Secure');

    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.44')
      .send({ pin: '7788' })
      .expect(200);

    const emptyMaster = await agent.get('/api/team/master-stats').expect(200);
    expect(emptyMaster.body.overview.totalPageViews).toBe(0);
    expect(emptyMaster.body.overview.totalGamesPlayed).toBe(0);
    expect(emptyMaster.body.overview.gamesAfterInteraction).toBe(0);
    expect(emptyMaster.body.overview.visitorToLeadRatePct).toBe(0);
    expect(emptyMaster.body.byGame).toHaveLength(5);
  });

  it('restores saved phone sessions without leaking phone PII and tracks full Master Analytics across street + post-interaction play', async () => {
    const visitorId = 'vis-daniel-street-01';

    // 1. Passerby scans Andrew's QR board and plays Claw Grab on the street
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        eventType: 'page_view',
        isPostInteraction: false,
        volunteerName: 'Andrew',
      })
      .expect(201);

    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        eventType: 'game_start',
        gameId: 'claw-machine',
        isPostInteraction: false,
        volunteerName: 'Andrew',
      })
      .expect(201);

    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        eventType: 'game_complete',
        gameId: 'claw-machine',
        score: 22,
        isPostInteraction: false,
        volunteerName: 'Andrew',
      })
      .expect(201);

    // 2. Guest enters Name + Phone -> retroactively links street events to their new lead
    const leadRes = await request(app)
      .post('/api/leads')
      .send({
        name: 'Daniel Tan',
        phone: '016-555 8899',
        countryCode: '60',
        gamePlayed: 'claw-machine',
        score: 22,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'req-daniel-001',
        visitorId,
      })
      .expect(201);

    const claimToken = leadRes.body.claim.claimToken as string;
    expect(leadRes.body.claim.totalGamesPlayed).toBe(1);
    expect(leadRes.body.claim.gamesAfterInteraction).toBe(0);
    expect(leadRes.body.claim.bestScores['claw-machine']).toBe(22);

    // 3. Guest views E-Invite, downloads PNG ticket, and saves to Google Calendar on the spot
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'e_invite_view', isPostInteraction: false })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'ticket_download', isPostInteraction: false })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'calendar_google', isPostInteraction: false })
      .expect(201);

    // 4. Later at home, guest reopens saved session via ?pass=claimToken -> verify zero phone PII exposure
    const savedPassRes = await request(app).get(`/api/public/pass/${claimToken}`).expect(200);
    expect(savedPassRes.body.claim.name).toBe('Daniel Tan');
    expect(savedPassRes.body.claim.rawPhone).toBeUndefined();
    expect(savedPassRes.body.claim.normalizedPhone).toBeUndefined();

    // 5. Post-interaction return view + 4 more games across all 5 new game IDs + 2 WhatsApp shares + .ics + Maps click
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'page_view', isPostInteraction: true })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'e_invite_view', isPostInteraction: true })
      .expect(201);

    const replay1 = await request(app)
      .post('/api/events')
      .send({
        visitorId,
        claimToken,
        eventType: 'game_complete',
        gameId: 'claw-machine',
        score: 36,
        isPostInteraction: true,
      })
      .expect(201);
    expect(replay1.body.claim.bestScores['claw-machine']).toBe(36);

    for (const [gid, sc] of [
      ['santa-dash', 30],
      ['gift-tetris', 42],
      ['gift-slash', 28],
      ['candy-match', 34],
    ] as const) {
      await request(app)
        .post('/api/events')
        .send({
          visitorId,
          claimToken,
          eventType: 'game_complete',
          gameId: gid,
          score: sc,
          isPostInteraction: true,
        })
        .expect(201);
    }

    const afterAll5 = await request(app).get(`/api/public/pass/${claimToken}`).expect(200);
    expect(afterAll5.body.claim.totalGamesPlayed).toBe(6);
    expect(afterAll5.body.claim.gamesAfterInteraction).toBe(5);
    expect(afterAll5.body.claim.bestScores['gift-tetris']).toBe(42);
    expect(afterAll5.body.claim.bestScores['candy-match']).toBe(34);

    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'invite_share_whatsapp', isPostInteraction: true })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'invite_share_whatsapp', isPostInteraction: true })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'calendar_ics', isPostInteraction: true })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'maps_click', isPostInteraction: true })
      .expect(201);

    // 6. Team logs in, marks gift claimed & WhatsApp sent, and inspects Master Analytics + Leads + CSV
    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.55')
      .send({ pin: '7788' })
      .expect(200);

    const teamLeadsBefore = await agent.get('/api/team/leads').expect(200);
    const danielLead = teamLeadsBefore.body.leads[0];
    expect(decodeURIComponent(danielLead.whatsappUrl)).toContain(`/?pass=${claimToken}`);
    expect(danielLead.totalGamesPlayed).toBe(6);
    expect(danielLead.gamesAfterInteraction).toBe(5);
    expect(danielLead.inviteShares).toBe(2);
    expect(danielLead.ticketDownloads).toBe(1);
    expect(danielLead.calendarAdds).toBe(2);

    await agent
      .patch(`/api/team/leads/${danielLead.id}`)
      .send({ giftClaimed: true, whatsappSent: true })
      .expect(200);

    const masterRes = await agent.get('/api/team/master-stats').expect(200);
    const ov = masterRes.body.overview;
    expect(ov.totalPageViews).toBe(2);
    expect(ov.uniqueVisitors).toBe(1);
    expect(ov.qrScanViews).toBe(2);
    expect(ov.returnViewsAfterInteraction).toBe(1);
    expect(ov.totalGamesPlayed).toBe(6);
    expect(ov.gamesDuringInteraction).toBe(1);
    expect(ov.gamesAfterInteraction).toBe(5);
    expect(ov.uniquePlayersAfterInteraction).toBe(1);
    expect(ov.totalLeads).toBe(1);
    expect(ov.giftsClaimed).toBe(1);
    expect(ov.eInviteViews).toBe(2);
    expect(ov.repeatEInviteViews).toBe(1);
    expect(ov.eTicketDownloads).toBe(1);
    expect(ov.invitationsShared).toBe(2);
    expect(ov.googleCalendarAdds).toBe(1);
    expect(ov.icsCalendarDownloads).toBe(1);
    expect(ov.mapsDirectionsClicks).toBe(1);
    expect(ov.teamWhatsappFollowupsSent).toBe(1);
    expect(ov.teamWhatsappClicksTotal).toBe(1);

    const clawRow = masterRes.body.byGame.find(
      (g: { gameId: string }) => g.gameId === 'claw-machine'
    );
    expect(clawRow.completions).toBe(2);
    expect(clawRow.duringInteraction).toBe(1);
    expect(clawRow.afterInteraction).toBe(1);
    expect(clawRow.highScore).toBe(36);

    const andrewVol = masterRes.body.byVolunteer.find(
      (v: { volunteerName: string }) => v.volunteerName === 'Andrew'
    );
    expect(andrewVol.leadsCount).toBe(1);
    expect(andrewVol.gamesAfterInteraction).toBe(5);
    expect(andrewVol.sharedInvites).toBe(2);

    expect(masterRes.body.recentActivity[0].guestName).toBe('Daniel Tan');

    const csvExport = await agent.get('/api/team/leads/export.csv').expect(200);
    expect(csvExport.text).toContain('Games Played After Interaction');
    expect(csvExport.text).toContain('Invitations Shared');
  });

  it('hosts and joins a 4-digit Starlight Hockey versus room with mirrored player perspectives and token security', async () => {
    const createRes = await request(app)
      .post('/api/versus/rooms')
      .send({ hostName: 'Rachel Lim' })
      .expect(201);

    const code = createRes.body.code as string;
    const hostToken = createRes.body.playerToken as string;
    expect(code).toMatch(/^\d{4}$/);
    expect(createRes.body.snapshot.status).toBe('waiting');

    // Non-existent 4-digit code returns 404
    const missingCode = code === '9999' ? '9998' : '9999';
    await request(app)
      .post('/api/versus/rooms/join')
      .send({ code: missingCode, joinerName: 'Joshua' })
      .expect(404);

    // Evangelist joins the 4-digit room
    const joinRes = await request(app)
      .post('/api/versus/rooms/join')
      .send({ code, joinerName: 'Joshua' })
      .expect(200);
    const joinerToken = joinRes.body.playerToken as string;
    expect(joinRes.body.snapshot.status).toBe('countdown');
    expect(joinRes.body.snapshot.oppStriker.name).toBe('Rachel Lim');

    // Second joiner is blocked with 409
    await request(app)
      .post('/api/versus/rooms/join')
      .send({ code, joinerName: 'Third Wheel' })
      .expect(409);

    // Unauthorized token is blocked with 403
    await request(app)
      .get(`/api/versus/rooms/${code}?token=invalidtoken12345678`)
      .expect(403);

    // Host moves striker to x=110, y=750 -> Joiner sees opponent striker mirrored at x=250, y=150!
    await request(app)
      .post(`/api/versus/rooms/${code}/input`)
      .send({ token: hostToken, x: 110, y: 750 })
      .expect(200);

    const joinerView = await request(app)
      .get(`/api/versus/rooms/${code}?token=${joinerToken}`)
      .expect(200);
    expect(joinerView.body.snapshot.oppStriker.x).toBeCloseTo(250, 0);
    expect(joinerView.body.snapshot.oppStriker.y).toBeCloseTo(150, 0);

    await request(app)
      .post(`/api/versus/rooms/${code}/leave`)
      .send({ token: hostToken })
      .expect(200);
    await request(app)
      .post(`/api/versus/rooms/${code}/leave`)
      .send({ token: joinerToken })
      .expect(200);
  });

  it('persists official 1500/500/500/500/100/100 campaign targets, rich contact remarks, 5-stage RSVP pipeline, and CSV formula sanitization on remarks', async () => {
    // 1. Default targets match the 6 official campaign benchmarks
    const pubCfg = await request(app).get('/api/public/config').expect(200);
    expect(pubCfg.body.settings.campaignTargets).toEqual({
      pageViews: 1500,
      gamesStarted: 500,
      leads: 500,
      giftsHandedOut: 500,
      gamesAfter: 100,
      viralActions: 100,
    });

    // 2. Register a guest and record post-interaction activity so they become a Hot lead
    const visitorId = 'vis-chloe-crm-01';
    const leadRes = await request(app)
      .post('/api/leads')
      .send({
        name: 'Chloe Wong',
        phone: '018-223 4455',
        countryCode: '60',
        gamePlayed: 'ice-hockey',
        score: 52,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'req-chloe-crm-01',
        visitorId,
      })
      .expect(201);
    const claimToken = leadRes.body.claim.claimToken as string;

    await request(app)
      .post('/api/events')
      .send({ visitorId, claimToken, eventType: 'calendar_ics', isPostInteraction: true })
      .expect(201);

    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.88')
      .send({ pin: '7788' })
      .expect(200);

    // 3. Verify initial CRM state, reminder WhatsApp URL, and hot lead detection
    const initialLeads = await agent.get('/api/team/leads').expect(200);
    expect(initialLeads.body.stats.hotLeadsCount).toBe(1);
    expect(initialLeads.body.stats.withRemarksCount).toBe(0);
    expect(initialLeads.body.stats.confirmedRsvpCount).toBe(0);
    const chloe = initialLeads.body.leads[0];
    expect(chloe.followUpStatus).toBe('new');
    expect(chloe.personalInviteUrl).toContain(`/?pass=${claimToken}`);
    expect(decodeURIComponent(chloe.reminderWhatsappUrl)).toContain('Celebration Service');

    // 4. Save rich pastoral remarks + Confirmed RSVP + reassign evangelist
    const patched = await agent
      .patch(`/api/team/leads/${chloe.id}`)
      .send({
        notes: '=CMD() · Coming with family · Speaks Mandarin & English, needs parking map',
        followUpStatus: 'confirmed',
        volunteerName: 'Grace',
        giftClaimed: true,
      })
      .expect(200);

    expect(patched.body.lead.followUpStatus).toBe('confirmed');
    expect(patched.body.lead.whatsappSent).toBe(true);
    expect(patched.body.lead.volunteerName).toBe('Grace');
    expect(patched.body.lead.notes).toContain('Coming with family');
    expect(patched.body.lead.notesUpdatedAt).toBeTruthy();

    // 5. Verify CRM stats, Master Analytics RSVP/remarks totals, and CSV formula sanitization on remarks
    const updatedLeads = await agent.get('/api/team/leads').expect(200);
    expect(updatedLeads.body.stats.withRemarksCount).toBe(1);
    expect(updatedLeads.body.stats.confirmedRsvpCount).toBe(1);

    const master = await agent.get('/api/team/master-stats').expect(200);
    expect(master.body.targets.pageViews).toBe(1500);
    expect(master.body.overview.confirmedRsvps).toBe(1);
    expect(master.body.overview.contactsWithRemarks).toBe(1);
    const graceRow = master.body.byVolunteer.find(
      (v: { volunteerName: string }) => v.volunteerName === 'Grace'
    );
    expect(graceRow.confirmedRsvps).toBe(1);
    expect(graceRow.withRemarks).toBe(1);

    const csv = await agent.get('/api/team/leads/export.csv').expect(200);
    expect(csv.text).toContain('Follow-Up Status,Engagement Tier');
    expect(csv.text).toContain('confirmed,Hot');
    expect(csv.text).toContain("'=CMD() · Coming with family");

    // 6. Customizing campaignTargets & reminderTemplate persists cleanly
    const nextSettings = await agent
      .put('/api/team/settings')
      .send({
        ...pubCfg.body.settings,
        reminderTemplate: 'Hi {name}, see you tonight at {venueName}! {inviteUrl}',
        campaignTargets: {
          pageViews: 2000,
          gamesStarted: 650,
          leads: 550,
          giftsHandedOut: 550,
          gamesAfter: 150,
          viralActions: 150,
        },
      })
      .expect(200);
    expect(nextSettings.body.settings.campaignTargets.pageViews).toBe(2000);
    expect(nextSettings.body.settings.campaignTargets.gamesStarted).toBe(650);
  });

  it('tracks distinct Google Maps and Waze clicks and serves filterable Click & Activity Audit Logs by metric, game, evangelist, search, and guest ID', async () => {
    // Public /api/events must reject server-only event types ('lead_registered', 'gift_claimed')
    await request(app)
      .post('/api/events')
      .send({ visitorId: 'vis-spoof-reg', eventType: 'lead_registered' })
      .expect(400);
    await request(app)
      .post('/api/events')
      .send({ visitorId: 'vis-spoof-gift', eventType: 'gift_claimed' })
      .expect(400);

    const visitorId = 'vis-lucas-audit-01';

    // 1. Pre-registration street scan + Santa Dash game
    await request(app)
      .post('/api/events')
      .send({ visitorId, eventType: 'page_view', volunteerName: 'Andrew' })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        eventType: 'game_start',
        gameId: 'santa-dash',
        volunteerName: 'Andrew',
      })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        eventType: 'game_complete',
        gameId: 'santa-dash',
        score: 38,
        volunteerName: 'Andrew',
      })
      .expect(201);

    // 2. Lucas registers Name + Phone -> logs lead_registered & links pre-registration events
    const regRes = await request(app)
      .post('/api/leads')
      .send({
        name: 'Lucas Lim',
        phone: '017-332 8899',
        countryCode: '60',
        gamePlayed: 'santa-dash',
        score: 38,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'req-lucas-audit-01',
        visitorId,
      })
      .expect(201);
    const claimToken = regRes.body.claim.claimToken as string;
    const redemptionCode = regRes.body.claim.redemptionCode as string;

    // 3. Lucas claims physical gift + clicks BOTH Google Maps and Waze + shares on WhatsApp
    await request(app).post(`/api/public/claim/${claimToken}`).expect(200);
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        claimToken,
        eventType: 'maps_click',
        isPostInteraction: true,
        volunteerName: 'Andrew',
      })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        claimToken,
        eventType: 'waze_click',
        isPostInteraction: true,
        volunteerName: 'Andrew',
      })
      .expect(201);
    await request(app)
      .post('/api/events')
      .send({
        visitorId,
        claimToken,
        eventType: 'invite_share_whatsapp',
        isPostInteraction: true,
        volunteerName: 'Andrew',
      })
      .expect(201);

    // 4. An unregistered street visitor also clicks Waze
    await request(app)
      .post('/api/events')
      .send({
        visitorId: 'vis-anon-waze-99',
        eventType: 'waze_click',
        isPostInteraction: false,
        volunteerName: 'Sarah',
      })
      .expect(201);

    // 5. Team logs in and inspects Master Analytics + Activity Log drill-downs
    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({ pin: '7788' })
      .expect(200);

    const master = await agent.get('/api/team/master-stats').expect(200);
    expect(master.body.overview.googleMapsClicks).toBe(1);
    expect(master.body.overview.wazeClicks).toBe(2);
    expect(master.body.overview.mapsDirectionsClicks).toBe(3);

    const leadsRes = await agent.get('/api/team/leads').expect(200);
    const lucas = leadsRes.body.leads[0];
    expect(lucas.googleMapsClicks).toBe(1);
    expect(lucas.wazeClicks).toBe(1);
    expect(lucas.directionsClicks).toBe(2);

    // Combined Maps & Waze audit log
    const dirLog = await agent
      .get('/api/team/activity-log?category=directions')
      .expect(200);
    expect(dirLog.body.totalMatching).toBe(3);
    expect(dirLog.body.entries).toHaveLength(3);
    const lucasDirClicks = dirLog.body.entries.filter(
      (e: { guestName: string | null }) => e.guestName === 'Lucas Lim'
    );
    expect(lucasDirClicks).toHaveLength(2);
    expect(lucasDirClicks[0].guestPhone).toBe('60173328899');
    expect(lucasDirClicks[0].redemptionCode).toBe(redemptionCode);

    // Waze-only vs Google-Maps-only filter
    const wazeOnly = await agent
      .get('/api/team/activity-log?category=waze_only')
      .expect(200);
    expect(wazeOnly.body.totalMatching).toBe(2);
    expect(
      wazeOnly.body.entries.every((e: { eventType: string }) => e.eventType === 'waze_click')
    ).toBe(true);

    const mapsOnly = await agent
      .get('/api/team/activity-log?category=maps_only')
      .expect(200);
    expect(mapsOnly.body.totalMatching).toBe(1);
    expect(mapsOnly.body.entries[0].guestName).toBe('Lucas Lim');

    // Search filter + Volunteer filter + Per-Guest complete timeline
    const searchLucasDirs = await agent
      .get('/api/team/activity-log?category=directions&search=Lucas')
      .expect(200);
    expect(searchLucasDirs.body.totalMatching).toBe(2);

    const sarahLog = await agent
      .get('/api/team/activity-log?volunteer=Sarah')
      .expect(200);
    expect(sarahLog.body.totalMatching).toBe(1);
    expect(sarahLog.body.entries[0].visitorTag).toMatch(/^#/);

    const lucasTimeline = await agent
      .get(`/api/team/activity-log?leadId=${lucas.id}`)
      .expect(200);
    const timelineEventTypes = lucasTimeline.body.entries.map(
      (e: { eventType: string }) => e.eventType
    );
    expect(timelineEventTypes).toEqual(
      expect.arrayContaining([
        'page_view',
        'game_start',
        'game_complete',
        'lead_registered',
        'gift_claimed',
        'maps_click',
        'waze_click',
        'invite_share_whatsapp',
      ])
    );
  });

  it('supports adding team members, case-insensitive passcode-only sign-in, role authorization, self-lockout guard, and live session revocation', async () => {
    const masterAgent = request.agent(app);
    const masterLogin = await masterAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ pin: '7788' })
      .expect(200);
    expect(masterLogin.body).toEqual({
      authenticated: true,
      user: {
        id: null,
        name: 'Team Admin',
        role: 'admin',
        authMethod: 'master_pin',
      },
    });

    // 1. Add Andrew Kannan (Team Leader / Admin, passcode AK2708) & Grace Lim (Evangelist, GL1905)
    const createAndrew = await masterAgent
      .post('/api/team/users')
      .send({ name: 'Andrew Kannan', passcode: 'AK2708', role: 'admin' })
      .expect(201);
    expect(createAndrew.body.user).toMatchObject({
      name: 'Andrew Kannan',
      role: 'admin',
      active: true,
      lastLoginAt: '',
    });
    // Ensure raw passcode, scrypt hash, and digest NEVER leak in API responses
    expect(JSON.stringify(createAndrew.body)).not.toContain('AK2708');
    expect(JSON.stringify(createAndrew.body)).not.toContain('scrypt$');
    expect(createAndrew.body.user.passcode_hash).toBeUndefined();
    expect(createAndrew.body.user.passcode_digest).toBeUndefined();

    const createGrace = await masterAgent
      .post('/api/team/users')
      .send({ name: 'Grace Lim', passcode: 'GL1905', role: 'member' })
      .expect(201);
    expect(createGrace.body.user).toMatchObject({
      name: 'Grace Lim',
      role: 'member',
      active: true,
    });

    const listRes = await masterAgent.get('/api/team/users').expect(200);
    // 3 default seeded Follow-Up Team accounts (Roshan, Paulina, Jesse) + 2 newly created
    const nonFollowupUsers = listRes.body.users.filter(
      (u: { role: string }) => u.role !== 'followup'
    );
    expect(nonFollowupUsers).toHaveLength(2);
    expect(listRes.body.users.filter((u: { role: string }) => u.role === 'followup')).toHaveLength(9);
    expect(JSON.stringify(listRes.body)).not.toContain('AK2708');
    expect(JSON.stringify(listRes.body)).not.toContain('AK2612');
    expect(JSON.stringify(listRes.body)).not.toContain('HN2612');
    expect(JSON.stringify(listRes.body)).not.toContain('SL2612');
    expect(JSON.stringify(listRes.body)).not.toContain('KM2612');
    expect(JSON.stringify(listRes.body)).not.toContain('NC2612');
    expect(JSON.stringify(listRes.body)).not.toContain('GL1905');
    expect(JSON.stringify(listRes.body)).not.toContain('RS2612');

    // 2. Reject duplicate passcode (case-insensitive) and Master PIN collisions
    await masterAgent
      .post('/api/team/users')
      .send({ name: 'Duplicate Code User', passcode: 'ak2708', role: 'member' })
      .expect(409);

    await masterAgent
      .post('/api/team/users')
      .send({ name: 'Master Pin Collision', passcode: '7788', role: 'member' })
      .expect(409);

    // 3. Passcode-only sign-in (case-insensitive) for Andrew Kannan & Grace Lim
    const andrewAgent = request.agent(app);
    const andrewLogin = await andrewAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({ pin: 'ak2708' })
      .expect(200);
    expect(andrewLogin.body).toEqual({
      authenticated: true,
      user: {
        id: createAndrew.body.user.id,
        name: 'Andrew Kannan',
        role: 'admin',
        authMethod: 'passcode',
      },
    });

    const andrewSession = await andrewAgent.get('/api/team/session').expect(200);
    expect(andrewSession.body.user.name).toBe('Andrew Kannan');
    const rosterAfterAndrewLogin = await andrewAgent.get('/api/team/users').expect(200);
    const andrewRecord = rosterAfterAndrewLogin.body.users.find(
      (u: { name: string }) => u.name === 'Andrew Kannan'
    );
    expect(andrewRecord.lastLoginAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const graceAgent = request.agent(app);
    const graceLogin = await graceAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.12')
      .send({ pin: 'gl1905' })
      .expect(200);
    expect(graceLogin.body.user).toMatchObject({
      id: createGrace.body.user.id,
      name: 'Grace Lim',
      role: 'member',
      authMethod: 'passcode',
    });

    // Seed a contact so we can verify member CRM write access
    await request(app)
      .post('/api/leads')
      .send({
        name: 'Hannah Tan',
        phone: '012-909 4455',
        countryCode: '60',
        gamePlayed: 'santa-dash',
        score: 21,
        targetScore: 18,
        volunteerName: 'Grace Lim',
        clientRequestId: 'req-hannah-team-role-01',
        visitorId: 'vis-hannah-team-role-01',
      })
      .expect(201);

    // 4. Evangelist / Member role permissions: allowed outreach CRM & logs, forbidden admin mutations
    const graceLeads = await graceAgent.get('/api/team/leads').expect(200);
    expect(graceLeads.body.leads).toHaveLength(1);
    await graceAgent.get('/api/team/activity-log').expect(200);
    await graceAgent.get('/api/team/users').expect(200);
    await graceAgent
      .patch(`/api/team/leads/${graceLeads.body.leads[0].id}`)
      .send({ notes: 'Followed up by Grace!', followUpStatus: 'contacted' })
      .expect(200);

    await graceAgent
      .post('/api/team/users')
      .send({ name: 'Unauthorized Add', passcode: 'UA1122', role: 'member' })
      .expect(403);
    await graceAgent
      .patch(`/api/team/users/${createAndrew.body.user.id}`)
      .send({ active: false })
      .expect(403);
    await graceAgent
      .delete(`/api/team/users/${createAndrew.body.user.id}`)
      .expect(403);
    const pubCfg = await request(app).get('/api/public/config').expect(200);
    await graceAgent
      .put('/api/team/settings')
      .send(pubCfg.body.settings)
      .expect(403);

    // 5. Self-lockout guard: Andrew cannot pause, demote, or delete his own active admin account
    await andrewAgent
      .patch(`/api/team/users/${createAndrew.body.user.id}`)
      .send({ active: false })
      .expect(400);
    await andrewAgent
      .patch(`/api/team/users/${createAndrew.body.user.id}`)
      .send({ role: 'member' })
      .expect(400);
    await andrewAgent
      .delete(`/api/team/users/${createAndrew.body.user.id}`)
      .expect(400);

    // 6. Live session revocation & passcode rotation
    await andrewAgent
      .patch(`/api/team/users/${createGrace.body.user.id}`)
      .send({ active: false })
      .expect(200);

    // Grace's existing cookie is immediately revoked on the next request
    await graceAgent.get('/api/team/leads').expect(401);
    const revokedSession = await graceAgent.get('/api/team/session').expect(200);
    expect(revokedSession.body.authenticated).toBe(false);

    // Re-enable Grace and rotate passcode to GL2026
    await andrewAgent
      .patch(`/api/team/users/${createGrace.body.user.id}`)
      .send({ active: true, passcode: 'GL2026' })
      .expect(200);

    // Old passcode fails, new passcode succeeds (case-insensitive)
    await request(app)
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.13')
      .send({ pin: 'GL1905' })
      .expect(401);

    await request(app)
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.14')
      .send({ pin: 'gl2026' })
      .expect(200);

    // Admin can cleanly remove Grace
    await andrewAgent
      .delete(`/api/team/users/${createGrace.body.user.id}`)
      .expect(200);
    const afterDelete = await andrewAgent.get('/api/team/users').expect(200);
    const remainingNonFollowup = afterDelete.body.users.filter(
      (u: { role: string }) => u.role !== 'followup'
    );
    expect(remainingNonFollowup).toHaveLength(1);
    expect(remainingNonFollowup[0].name).toBe('Andrew Kannan');
  });

  it('supports Church Member Booth (/winners) VIP Seat claims, voucher lookup, public summary ticker, and /team Booth Winners CRM', async () => {
    // 1. Validate required inputs on /api/public/booth-winners
    await request(app)
      .post('/api/public/booth-winners')
      .send({
        memberName: 'A',
        memberPhone: '0123456789',
        friendName: 'Mr. Tan',
        relationship: 'friend',
        seatsReserved: 1,
        gamePlayed: 'star-plinko',
        score: 120,
      })
      .expect(400);

    // 2. Church member Auntie Mary wins Star Plinko and reserves 2 VIP seats for her neighbor Mrs. Chong
    const claimRes = await request(app)
      .post('/api/public/booth-winners')
      .send({
        memberName: 'Auntie Mary Lim',
        memberPhone: '012-776 5544',
        countryCode: '60',
        friendName: 'Mrs. Chong',
        relationship: 'neighbor',
        seatsReserved: 2,
        gamePlayed: 'star-plinko',
        score: 210,
      })
      .expect(201);

    const winner = claimRes.body.winner;
    expect(winner).toMatchObject({
      memberName: 'Auntie Mary Lim',
      normalizedPhone: '60127765544',
      friendName: 'Mrs. Chong',
      relationship: 'Neighbor',
      seatsReserved: 2,
      gamePlayed: 'star-plinko',
      score: 210,
      tokenHandedOut: false,
      whatsappSent: false,
      friendOpened: false,
    });
    expect(winner.voucherCode).toMatch(/^VIP-[A-Z0-9]{4}$/);

    // 3. Kiosk-to-phone handoff lookup by voucherCode
    const lookupRes = await request(app)
      .get(`/api/public/booth-winners/${winner.voucherCode}`)
      .expect(200);
    expect(lookupRes.body.winner.friendName).toBe('Mrs. Chong');

    // 4. Member collects physical gift token & sends WhatsApp invite; friend opens VIP link
    const patchedPublic = await request(app)
      .patch(`/api/public/booth-winners/${winner.voucherCode}`)
      .send({ tokenCollected: true, inviteSent: true, friendOpened: true })
      .expect(200);
    expect(patchedPublic.body.winner).toMatchObject({
      tokenHandedOut: true,
      whatsappSent: true,
      friendOpened: true,
    });

    // 5. Public summary masks member full surname and reports aggregate impact
    const summaryRes = await request(app).get('/api/public/booth-summary').expect(200);
    expect(summaryRes.body).toMatchObject({
      totalMembersPlayed: 1,
      totalNewSoulSeats: 2,
      tokensHandedOut: 1,
    });
    expect(summaryRes.body.recentWinners[0]).toMatchObject({
      voucherCode: winner.voucherCode,
      memberName: 'Auntie L.',
      friendName: 'Mrs. Chong',
      relationship: 'Neighbor',
      seatsReserved: 2,
      gamePlayed: 'star-plinko',
    });

    // 6. Team Command Center inspects & updates Booth Winners CRM
    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.55')
      .send({ pin: '7788' })
      .expect(200);

    const teamList = await agent.get('/api/team/booth-winners').expect(200);
    expect(teamList.body.winners).toHaveLength(1);
    expect(teamList.body.winners[0].memberName).toBe('Auntie Mary Lim');

    const teamPatched = await agent
      .patch(`/api/team/booth-winners/${winner.id}`)
      .send({ notes: 'Gave Auntie Mary 2 gold star invitation boxes at Booth Table 1.' })
      .expect(200);
    expect(teamPatched.body.winner.notes).toBe(
      'Gave Auntie Mary 2 gold star invitation boxes at Booth Table 1.'
    );
  });

  it('supports /register church member soul registrations, /present King of Glory Crown progress, and /admin unified attendance & WhatsApp console', async () => {
    // 1. Seed 1 street arcade guest
    await request(app)
      .post('/api/leads')
      .send({
        name: 'Kevin Tan',
        phone: '012-334 5566',
        countryCode: '60',
        gamePlayed: 'santa-dash',
        score: 25,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'req-kevin-admin-01',
        visitorId: 'vis-kevin-admin-01',
      })
      .expect(201);

    // 2. Church member Andrew Kannan registers a family of 4 new souls on /register
    const regRes = await request(app)
      .post('/api/public/register-soul')
      .send({
        memberName: 'Andrew Kannan',
        memberPhone: '012-778 2708',
        churchZone: 'Zone 2 · Mount Austin & Tebrau',
        soulName: 'Mr. & Mrs. Rajan',
        memberCount: 4,
        soulPhone: '016-889 4455',
        address: '28 Jalan Austin Heights, JB',
      })
      .expect(201);

    expect(regRes.body.registration).toMatchObject({
      memberName: 'Andrew Kannan',
      memberNormalizedPhone: '60127782708',
      churchZone: 'Zone 2 · Mount Austin & Tebrau',
      soulName: 'Mr. & Mrs. Rajan',
      memberCount: 4,
      soulNormalizedPhone: '60168894455',
      address: '28 Jalan Austin Heights, JB',
      attended: false,
      whatsappSent: false,
    });
    expect(regRes.body.registration.confirmationCode).toMatch(/^CROWN-[A-Z0-9]{4}$/);
    expect(regRes.body.registration.soulWhatsappUrl).toContain('https://wa.me/60168894455');
    expect(regRes.body.registration.memberWhatsappUrl).toContain('https://wa.me/60127782708');

    // 3. /present polls /api/public/crown-status and sees 4 member souls + 1 arcade soul = 5 total
    const crownRes = await request(app).get('/api/public/crown-status').expect(200);
    expect(crownRes.body).toMatchObject({
      targetSouls: 500,
      countArcadeLeads: true,
      totalProgressSouls: 5,
      registeredSoulsHeadcount: 4,
      registeredGroupsCount: 1,
      arcadeLeadsCount: 1,
      attendedSoulsCount: 0,
      fillPercentage: 1,
    });

    // 4. Admin logs into /admin, updates Final Full Crown number to 20, and checks in both records as Attended on Christmas
    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.88')
      .send({ pin: '7788' })
      .expect(200);

    const crownSettingsRes = await agent
      .patch('/api/team/crown-settings')
      .send({ crownTargetSouls: 20, crownCountArcadeLeads: true })
      .expect(200);
    expect(crownSettingsRes.body.crownStatus).toMatchObject({
      targetSouls: 20,
      totalProgressSouls: 5,
      fillPercentage: 25,
    });

    await agent
      .patch(`/api/team/soul-registrations/${regRes.body.registration.id}`)
      .send({ attended: true, whatsappSent: true, notes: 'Arrived at 7:15pm with all 4 family members!' })
      .expect(200);

    await agent
      .patch('/api/team/leads/1')
      .send({ attended: true, whatsappSent: true })
      .expect(200);

    const overviewRes = await agent.get('/api/team/admin-overview').expect(200);
    expect(overviewRes.body.stats).toEqual({
      crownTargetSouls: 20,
      crownCountArcadeLeads: true,
      crownProgressSouls: 5,
      crownFillPercentage: 25,
      totalUnifiedRecords: 2,
      totalCombinedHeadcount: 5,
      registerRecordsCount: 1,
      registerHeadcount: 4,
      churchMemberRecordsCount: 0,
      churchMemberHeadcount: 0,
      invitedGuestRecordsCount: 1,
      invitedGuestHeadcount: 4,
      directGuestRecordsCount: 0,
      directGuestHeadcount: 0,
      newGuestsTotalRecordsCount: 2,
      newGuestsTotalHeadcount: 5,
      arcadeRecordsCount: 1,
      mergedArcadeLeadsCount: 0,
      attendedRecordsCount: 2,
      attendedHeadcount: 5,
      rsvpConfirmedRecordsCount: 0,
      rsvpConfirmedHeadcount: 0,
      whatsappSentCount: 2,
      jbRecordsCount: 2,
      jbHeadcount: 5,
      jbChurchMemberHeadcount: 0,
      jbGuestHeadcount: 5,
      jbAttendedHeadcount: 5,
      jbTransportCount: 0,
      sgRecordsCount: 0,
      sgHeadcount: 0,
      sgDirectGuestHeadcount: 0,
      sgArcadeHeadcount: 0,
      sgAttendedHeadcount: 0,
      sgTransportCount: 0,
    });
    expect(overviewRes.body.records).toHaveLength(2);

    // 5. Export unified CSV from /admin
    const csvRes = await agent.get('/api/team/admin-export.csv').expect(200);
    expect(csvRes.text).toContain('Mr. & Mrs. Rajan');
    expect(csvRes.text).toContain('Kevin Tan');
    expect(csvRes.text).toContain('Zone 2 · Mount Austin & Tebrau');
  });

  it('/register guest self sign-up validates input, is idempotent, counts toward the crown, and appears in /admin', async () => {
    // Validation: name, phone and seat range are enforced server-side
    const badName = await request(app)
      .post('/api/public/guest-signup')
      .send({ guestName: 'A', guestPhone: '012-345 6789', seats: 2 })
      .expect(400);
    expect(badName.body.error).toMatch(/name/i);

    const badSeats = await request(app)
      .post('/api/public/guest-signup')
      .send({ guestName: 'Priya Devi', guestPhone: '012-345 6789', seats: 21 })
      .expect(400);
    expect(badSeats.body.error).toMatch(/up to 20 seats/i);

    const badPhone = await request(app)
      .post('/api/public/guest-signup')
      .send({ guestName: 'Priya Devi', guestPhone: '12', seats: 2 })
      .expect(400);
    expect(badPhone.body.error).toBeTruthy();

    // Happy path
    const payload = {
      guestName: '  Priya   Devi ',
      guestPhone: '012-345 6789',
      seats: 3,
      invitedBy: 'Andrew Kannan',
      clientRequestId: 'guest-req-priya-0001',
    };
    const created = await request(app).post('/api/public/guest-signup').send(payload).expect(201);
    expect(created.body.guest).toMatchObject({
      guestName: 'Priya Devi',
      guestPhone: '012-345 6789',
      seats: 3,
      invitedBy: 'Andrew Kannan',
    });
    expect(created.body.guest.confirmationCode).toMatch(/^KOG-[A-Z0-9]{4,6}$/);
    // Public response must not leak admin-only fields
    expect(created.body.registration).toBeUndefined();
    expect(created.body.guest.soulWhatsappUrl).toBeUndefined();

    // Retrying the same submission (e.g. flaky network) does not double-book
    const retried = await request(app).post('/api/public/guest-signup').send(payload).expect(200);
    expect(retried.body.guest.confirmationCode).toBe(created.body.guest.confirmationCode);

    // Self sign-up without an inviter
    await request(app)
      .post('/api/public/guest-signup')
      .send({ guestName: 'Daniel Wong', guestPhone: '016-221 0099', seats: 1 })
      .expect(201);

    const crownRes = await request(app).get('/api/public/crown-status').expect(200);
    expect(crownRes.body).toMatchObject({ registeredSoulsHeadcount: 4, registeredGroupsCount: 2 });

    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.91')
      .send({ pin: '7788' })
      .expect(200);
    const overview = await agent.get('/api/team/admin-overview').expect(200);
    const priya = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Priya Devi');
    expect(priya).toMatchObject({
      source: 'register',
      churchZone: 'Guest Self Sign-up',
      memberName: 'Andrew Kannan',
      memberCount: 3,
      soulNormalizedPhone: '60123456789',
    });
    expect(priya.soulWhatsappUrl).toContain('https://wa.me/60123456789');
    const message = decodeURIComponent(priya.soulWhatsappUrl.split('?text=')[1]);
    expect(message).toContain('Jesus, the King of Glory');
    expect(message).toContain('Menara Zurich, Level 8 (Auditorium 3)');
    expect(message).toContain(created.body.guest.confirmationCode);
    // No inviting-member phone on record → no member WhatsApp link
    expect(priya.memberWhatsappUrl || '').toBe('');

    const daniel = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Daniel Wong');
    expect(daniel.memberName).toBe('Self sign-up (invitation card)');
  });

  it('supports /reserve church member seat + multiple souls/friends batch reservation, idempotency, validation, and /admin + /present sync', async () => {
    // Reject empty reservation (neither self nor any souls)
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Grace Lim',
        memberPhone: '012-888 9900',
        churchZone: 'Zone 1 · JB Central & City',
        includeSelf: false,
        souls: [],
      })
      .expect(400);

    // Reject invalid friend phone without inserting partial rows
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Grace Lim',
        memberPhone: '012-888 9900',
        churchZone: 'Zone 1 · JB Central & City',
        includeSelf: true,
        memberSeats: 2,
        souls: [{ name: 'Kevin Tan', phone: '123', seats: 1 }],
      })
      .expect(400);

    const payload = {
      memberName: 'Grace Lim',
      memberPhone: '012-888 9900',
      churchZone: 'Zone 1 · JB Central & City',
      includeSelf: true,
      memberSeats: 2,
      souls: [
        { name: 'Kevin Tan', phone: '016-555 1122', seats: 1 },
        { name: 'Mei Ling', phone: '019-777 3344', seats: 3 },
      ],
      clientRequestId: 'mres-test-batch-1',
    };

    const created = await request(app).post('/api/public/member-reserve').send(payload).expect(201);
    expect(created.body.reservation).toMatchObject({
      memberName: 'Grace Lim',
      churchZone: 'Zone 1 · JB Central & City',
      totalSeats: 6,
      memberSeats: 2,
      soulsSeats: 4,
    });
    expect(created.body.reservation.entries).toHaveLength(3);
    expect(created.body.reservation.entries[0]).toMatchObject({
      name: 'Grace Lim',
      seats: 2,
      isSelf: true,
    });
    expect(created.body.reservation.entries[0].whatsappInviteUrl).toBeUndefined();
    expect(created.body.reservation.entries[1]).toMatchObject({
      name: 'Kevin Tan',
      seats: 1,
      isSelf: false,
    });
    expect(created.body.reservation.entries[1].whatsappInviteUrl).toContain('https://wa.me/60165551122');

    // Retrying same clientRequestId is idempotent (no duplicate seats)
    const retried = await request(app).post('/api/public/member-reserve').send(payload).expect(200);
    expect(retried.body.reservation.totalSeats).toBe(6);
    expect(retried.body.reservation.entries).toHaveLength(3);

    // Souls-only follow-up reservation (includeSelf: false)
    const friendsOnly = await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Grace Lim',
        memberPhone: '012-888 9900',
        churchZone: 'Zone 1 · JB Central & City',
        includeSelf: false,
        souls: [{ name: 'Arjun Raj', phone: '017-222 4455', seats: 2 }],
        clientRequestId: 'mres-test-batch-2',
      })
      .expect(201);
    expect(friendsOnly.body.reservation).toMatchObject({
      totalSeats: 2,
      memberSeats: 0,
      soulsSeats: 2,
    });

    // Live /present Crown status reflects all 8 reserved seats across 4 rows
    const crownRes = await request(app).get('/api/public/crown-status').expect(200);
    expect(crownRes.body).toMatchObject({
      registeredSoulsHeadcount: 8,
      registeredGroupsCount: 4,
    });

    // Admin overview sees both Grace's own seat and each friend/soul
    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.92')
      .send({ pin: '7788' })
      .expect(200);
    const overview = await agent.get('/api/team/admin-overview').expect(200);
    const selfRow = overview.body.records.find(
      (r: { soulName: string; notes: string }) => r.soulName === 'Grace Lim'
    );
    expect(selfRow).toMatchObject({
      memberName: 'Grace Lim',
      memberCount: 2,
      notes: 'Church member seat',
      churchZone: 'Zone 1 · JB Central & City',
    });
    expect(selfRow.memberWhatsappUrl || '').toBe('');

    const meiRow = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Mei Ling');
    expect(meiRow).toMatchObject({
      memberName: 'Grace Lim',
      memberCount: 3,
      notes: 'Invited soul / friend',
      soulNormalizedPhone: '60197773344',
    });
    expect(meiRow.memberWhatsappUrl).toContain('https://wa.me/60128889900');
  });

  it('supports admin-only JB past member directory import, privacy-safe exact-phone autofill lookup, rate limiting, and purge', async () => {
    // Unauthenticated import must fail
    await request(app)
      .post('/api/team/member-directory/import')
      .send({ csvText: 'Name,Phone\nAndrew Kannan,+6585140508' })
      .expect(401);

    const sampleCsv = [
      'Queue No,Name,Email,Phone,Location,Adult Tickets,Total Amount,Status,Date',
      'R00325,JEBAMANOAH,manoah@example.com,019-5512580,JOHOR_BAHRU,1,70,SEAT_SECURED,2026-06-27',
      'R00324,yuvanesh kovalan,yuv@example.com,105087004,JOHOR_BAHRU,1,70,SEAT_SECURED,2026-06-27',
      'R00320,Duplicate JB,dup@example.com,019-5512580,JOHOR_BAHRU,1,70,TICKET_CANCELLED,2026-06-26',
      'R00315,Nadarajan,nad@example.com,\u202A+60 17-597 2043\u202C,TAMAN_DAYA,1,70,SEAT_SECURED,2026-06-26',
      'R00303,Melaka Guest 1,m@example.com,108807674,MELAKA,1,70,SEAT_SECURED,2026-06-25',
      'R00009,Shane,shane@example.com,+68167500653,JOHOR_BAHRU,1,50,SEAT_SECURED,2026-05-03',
      'R00001,Andrew Kannan,andrew@example.com,+6585140508,JOHOR_BAHRU,2,100,SEAT_SECURED,2026-05-03',
      // Bulk shared coordinator phone (3 distinct names on one phone in JB -> flagged shared & hidden)
      'R00901,Bulk Person A,b@example.com,012-9990001,JOHOR_BAHRU,1,50,SEAT_SECURED,2026-05-01',
      'R00902,Bulk Person B,b@example.com,012-9990001,JOHOR_BAHRU,1,50,SEAT_SECURED,2026-05-01',
      'R00903,Bulk Person C,b@example.com,012-9990001,JOHOR_BAHRU,1,50,SEAT_SECURED,2026-05-01',
    ].join('\n');

    const agent = request.agent(app);
    await agent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.95')
      .send({ pin: '7788' })
      .expect(200);

    const imported = await agent
      .post('/api/team/member-directory/import')
      .send({ csvText: sampleCsv, locationFilter: 'JOHOR_BAHRU' })
      .expect(200);

    expect(imported.body.result).toMatchObject({
      locationFilteredOut: 2, // TAMAN_DAYA + MELAKA excluded
      duplicatesRemoved: 3, // 1 JB duplicate + 2 extra rows on bulk coordinator phone
      sharedPhonesFlagged: 1, // 012-9990001 flagged
      importedContacts: 4, // JEBAMANOAH, yuvanesh kovalan, Shane, Andrew Kannan
    });

    // Exact match returns name + past tickets count (no email or phone leaked)
    const hitMy = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '010-508 7004' })
      .expect(200);
    expect(hitMy.body).toEqual({
      matched: true,
      source: 'revival',
      name: 'yuvanesh kovalan',
      defaultSeats: 1,
    });

    const hitSg = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '+65 8514 0508' })
      .expect(200);
    expect(hitSg.body).toEqual({
      matched: true,
      source: 'revival',
      name: 'Andrew Kannan',
      defaultSeats: 2,
    });

    // Typo +68167500653 was normalized to MY 016-7500653
    const hitTypoFix = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '016-750 0653' })
      .expect(200);
    expect(hitTypoFix.body).toEqual({
      matched: true,
      source: 'revival',
      name: 'Shane',
      defaultSeats: 1,
    });

    // Partial phone never matches
    const partial = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '01955' })
      .expect(200);
    expect(partial.body).toEqual({ matched: false });

    // Non-JB branch & bulk shared phone never match
    const nonJb = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '017-597 2043' })
      .expect(200);
    expect(nonJb.body).toEqual({ matched: false });

    const bulkShared = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ phone: '012-999 0001' })
      .expect(200);
    expect(bulkShared.body).toEqual({ matched: false });

    // /reserve submission succeeds without churchZone (defaults to Johor Bahru)
    const noZoneRes = await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Andrew Kannan',
        memberPhone: '+65 8514 0508',
        includeSelf: true,
        memberSeats: 2,
        souls: [],
        clientRequestId: 'mres-no-zone-test',
      })
      .expect(201);
    expect(noZoneRes.body.reservation.churchZone).toBe('Johor Bahru');

    // Admin purge wipes all directory entries (directory-only phone no longer matches,
    // while an already-reserved member still autofills from their live reservation)
    await agent.delete('/api/team/member-directory').expect(200);
    const dirOnlyAfterPurge = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.11')
      .send({ phone: '010-508 7004' })
      .expect(200);
    expect(dirOnlyAfterPurge.body).toEqual({ matched: false });

    const reservedAfterPurge = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '198.51.100.11')
      .send({ phone: '+65 8514 0508' })
      .expect(200);
    expect(reservedAfterPurge.body).toMatchObject({
      matched: true,
      source: 'reservation',
      name: 'Andrew Kannan',
      defaultSeats: 2,
    });
  });

  it('tracks visits only for /, /register, and /reserve, and supports password-protected reset of visits and arcade counts while preserving registrations', async () => {
    // Seed a real registration to ensure reset NEVER deletes registrations
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Keep Me Safe',
        guestPhone: '012-888 7766',
        seats: 2,
        invitedBy: '',
        clientRequestId: 'guest-keep-on-reset-1',
      })
      .expect(201);

    // Seed an arcade game run & analytics event
    await request(app)
      .post('/api/events')
      .send({ visitorId: 'vis-pv-3', eventType: 'page_view' })
      .expect(201);
    const runStart = await request(app)
      .post('/api/runs')
      .send({ visitorId: 'vis-pv-3', gameId: 'santa-dash' })
      .expect(201);
    expect(runStart.body.runId).toBeTruthy();

    // Valid tracked campaign pages normalize query strings & trailing slashes
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/register', visitorId: 'vis-pv-1' })
      .expect(201);
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/register/', visitorId: 'vis-pv-1' })
      .expect(201);
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/reserve?lang=ta', visitorId: 'vis-pv-2' })
      .expect(201);
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/', visitorId: 'vis-pv-3' })
      .expect(201);

    // Internal/non-campaign pages & arbitrary paths are NOT tracked
    for (const ignored of ['/admin', '/team', '/present', '/opening', '/winners', '/storyboard', '/poster', '/api/secret', '/not-a-real-route']) {
      await request(app)
        .post('/api/public/page-visit')
        .send({ path: ignored, visitorId: 'vis-ignored' })
        .expect(400);
    }

    const agent = request.agent(app);
    await agent.post('/api/team/login').send({ pin: '7788' }).expect(200);

    const overview = await agent.get('/api/team/admin-overview').expect(200);
    const pv = overview.body.pageVisits;
    expect(pv.pages.map((p: { pagePath: string }) => p.pagePath)).toEqual([
      '/',
      '/register',
      '/reserve',
      '/sggame',
      '/sgregister',
    ]);
    expect(pv.totalVisits).toBe(4);
    expect(pv.publicTotalVisits).toBe(4);
    expect(pv.uniqueVisitors).toBe(3);
    expect(pv.visitsToday).toBe(4);

    const regRow = pv.pages.find((p: { pagePath: string }) => p.pagePath === '/register');
    const resRow = pv.pages.find((p: { pagePath: string }) => p.pagePath === '/reserve');
    const homeRow = pv.pages.find((p: { pagePath: string }) => p.pagePath === '/');
    expect(regRow).toMatchObject({ totalVisits: 2, uniqueVisitors: 1, visitsToday: 2 });
    expect(resRow).toMatchObject({ totalVisits: 1, uniqueVisitors: 1, visitsToday: 1 });
    expect(homeRow).toMatchObject({ totalVisits: 1, uniqueVisitors: 1, visitsToday: 1 });
    expect(regRow.lastVisitedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Password-protected reset rejects wrong password
    await agent
      .post('/api/team/reset-visits-and-arcade')
      .set('X-Forwarded-For', '198.51.100.88')
      .send({ passcode: 'BADPIN' })
      .expect(403);

    // Valid Admin PIN resets visits, game runs & analytics events to 0 while keeping registrations
    const resetRes = await agent
      .post('/api/team/reset-visits-and-arcade')
      .set('X-Forwarded-For', '198.51.100.88')
      .send({ passcode: '7788' })
      .expect(200);
    expect(resetRes.body).toMatchObject({
      ok: true,
      clearedVisits: 4,
      clearedGameRuns: 1,
      clearedAnalyticsEvents: 2,
    });

    const afterReset = await agent.get('/api/team/admin-overview').expect(200);
    expect(afterReset.body.pageVisits.totalVisits).toBe(0);
    expect(afterReset.body.pageVisits.uniqueVisitors).toBe(0);
    expect(afterReset.body.pageVisits.visitsToday).toBe(0);
    // Registration was NOT touched!
    expect(
      afterReset.body.records.some((r: { soulName: string }) => r.soulName === 'Keep Me Safe')
    ).toBe(true);
  });

  it('separates Church Members vs Invited/New Guests counts, supports reclassifying /register guests to Church Member, and enforces password-protected deletion', async () => {
    // 1. Church member reserves 3 family seats + brings 2 invited friends (1 seat + 2 seats = 3 invited seats)
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Samuel Tan',
        memberPhone: '012-555 1001',
        includeSelf: true,
        memberSeats: 3,
        souls: [
          { name: 'Jason Lim', phone: '016-555 2001', seats: 1 },
          { name: 'Priya Devi', phone: '017-555 2002', seats: 2 },
        ],
        clientRequestId: 'mres-split-test-1',
      })
      .expect(201);

    // 2. A church member accidentally signs up on /register (2 seats)
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Auntie Esther',
        guestPhone: '019-555 3001',
        seats: 2,
        invitedBy: '',
        clientRequestId: 'guest-mistake-1',
      })
      .expect(201);

    // 3. Sign in as Admin and verify separated counts
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/team/login').send({ pin: '7788' }).expect(200);

    const before = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(before.body.stats).toMatchObject({
      churchMemberRecordsCount: 1,
      churchMemberHeadcount: 3,
      invitedGuestRecordsCount: 2,
      invitedGuestHeadcount: 3,
      directGuestRecordsCount: 1,
      directGuestHeadcount: 2,
      newGuestsTotalRecordsCount: 3,
      newGuestsTotalHeadcount: 5,
    });

    const estherRec = before.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Auntie Esther'
    );
    expect(estherRec.personType).toBe('direct_guest');

    // 4. Switch Auntie Esther from Direct New Guest -> Church Member
    await adminAgent
      .patch(`/api/team/soul-registrations/${estherRec.recordId}`)
      .send({ personType: 'church_member' })
      .expect(200);

    const afterSwitch = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(afterSwitch.body.stats).toMatchObject({
      churchMemberRecordsCount: 2,
      churchMemberHeadcount: 5,
      directGuestRecordsCount: 0,
      directGuestHeadcount: 0,
      invitedGuestRecordsCount: 2,
      invitedGuestHeadcount: 3,
      newGuestsTotalRecordsCount: 2,
      newGuestsTotalHeadcount: 3,
    });
    const estherAfter = afterSwitch.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Auntie Esther'
    );
    expect(estherAfter.personType).toBe('church_member');

    // 5. Password-protected delete: rejects missing/wrong password, succeeds with valid admin PIN
    const jasonRec = afterSwitch.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Jason Lim'
    );
    await adminAgent
      .delete(`/api/team/soul-registrations/${jasonRec.recordId}`)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ passcode: '' })
      .expect(403);
    await adminAgent
      .delete(`/api/team/soul-registrations/${jasonRec.recordId}`)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ passcode: 'WRONG999' })
      .expect(403);

    // Verify Jason was NOT deleted after failed password attempts
    const stillThere = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(
      stillThere.body.records.some((r: { soulName: string }) => r.soulName === 'Jason Lim')
    ).toBe(true);

    // Delete with valid Master Admin PIN
    await adminAgent
      .delete(`/api/team/soul-registrations/${jasonRec.recordId}`)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ passcode: '7788' })
      .expect(200);

    const afterDelete = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(
      afterDelete.body.records.some((r: { soulName: string }) => r.soulName === 'Jason Lim')
    ).toBe(false);
    expect(afterDelete.body.stats).toMatchObject({
      churchMemberRecordsCount: 2,
      churchMemberHeadcount: 5,
      invitedGuestRecordsCount: 1,
      invitedGuestHeadcount: 2,
    });

    // Deleted record is archived safely in deletedBackups
    expect(afterDelete.body.deletedBackups).toHaveLength(1);
    expect(afterDelete.body.deletedBackups[0]).toMatchObject({
      source: 'register',
      personType: 'invited_guest',
      soulName: 'Jason Lim',
      memberCount: 1,
      deletedBy: 'Team Admin',
    });
  });

  it('populates /present tvBoard with Gold vs Red member panels, auto-upgrades Red to Gold when guests are added, and leaks zero phone PII', async () => {
    // 1. Samuel reserves 3 family seats ONLY -> should land on Red Wall
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Samuel Gunasegaran',
        memberPhone: '011-2428 1872',
        includeSelf: true,
        memberSeats: 3,
        souls: [],
        clientRequestId: 'tv-test-samuel-red-1',
      })
      .expect(201);

    // 2. Priscilla reserves 2 family seats + invites 2 guest groups (3 guest seats total) -> Gold Wall
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Priscilla Balakrishnan',
        memberPhone: '011-0274 4191',
        includeSelf: true,
        memberSeats: 2,
        souls: [
          { name: 'Uncle Suresh', seats: 2, phone: '016-222 3344' },
          { name: 'Aunty Meera', seats: 1, phone: '016-555 6677' },
        ],
        clientRequestId: 'tv-test-priscilla-gold-1',
      })
      .expect(201);

    // 3. Direct guest signs up on /register (2 seats)
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Mr. & Mrs. Nathan',
        guestPhone: '019-777 8899',
        seats: 2,
        clientRequestId: 'tv-test-direct-1',
      })
      .expect(201);

    const firstBoardRes = await request(app).get('/api/public/crown-status').expect(200);
    const board1 = firstBoardRes.body.tvBoard;
    expect(board1).toMatchObject({
      totalSeatsReserved: 10, // 3 + 2 church family + 3 invited + 2 direct
      churchMemberSeats: 5,
      churchMemberCount: 2,
      invitedGuestSeats: 3,
      invitedGuestEntries: 2,
      directGuestSeats: 2,
      totalGuestsCount: 5,
    });
    expect(board1.goldMembers).toHaveLength(1);
    expect(board1.goldMembers[0]).toMatchObject({
      memberName: 'Priscilla Balakrishnan',
      familySeats: 2,
      invitedGuestSeats: 3,
      invitedGuestCount: 2,
    });
    expect(board1.redMembers).toHaveLength(1);
    expect(board1.redMembers[0]).toMatchObject({
      memberName: 'Samuel Gunasegaran',
      familySeats: 3,
    });
    expect(board1.directGuests).toHaveLength(1);
    expect(board1.directGuests[0]).toMatchObject({
      name: 'Mr. & Mrs. Nathan',
      seats: 2,
      source: 'register',
    });

    // Privacy check: zero phone numbers in public tvBoard payload
    const serializedBoard = JSON.stringify(board1);
    expect(serializedBoard).not.toContain('24281872');
    expect(serializedBoard).not.toContain('02744191');
    expect(serializedBoard).not.toContain('7778899');
    expect(serializedBoard).not.toContain('2223344');

    // 4. Samuel returns to /reserve and invites 1 friend -> automatically upgrades from Red Wall to Gold Wall!
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Samuel Gunasegaran',
        memberPhone: '011-2428 1872',
        includeSelf: false,
        souls: [{ name: 'Daniel (Colleague)', seats: 2, phone: '012-900 1122' }],
        clientRequestId: 'tv-test-samuel-upgrade-gold-2',
      })
      .expect(201);

    const secondBoardRes = await request(app).get('/api/public/crown-status').expect(200);
    const board2 = secondBoardRes.body.tvBoard;
    expect(board2.redMembers).toHaveLength(0);
    expect(board2.goldMembers).toHaveLength(2);
    // Sorted by most invited guests first (Priscilla 3, Samuel 2)
    expect(board2.goldMembers[0]).toMatchObject({
      memberName: 'Priscilla Balakrishnan',
      invitedGuestSeats: 3,
    });
    expect(board2.goldMembers[1]).toMatchObject({
      memberName: 'Samuel Gunasegaran',
      familySeats: 3,
      invitedGuestSeats: 2,
    });
    expect(board2.totalSeatsReserved).toBe(12);
    expect(board2.totalGuestsCount).toBe(7);
  });

  it('supports /evangelism multi-select volunteer sign-up, idempotent re-sign-up, zero public PII, and admin slot CRUD', async () => {
    // 1. Public slots list comes pre-seeded with the 9 confirmed Dec 14–20 slots & group rosters
    const slotsRes = await request(app).get('/api/public/evangelism/slots').expect(200);
    expect(slotsRes.body.slots).toHaveLength(9);
    expect(
      slotsRes.body.slots.some(
        (s: { dayDate: string }) =>
          s.dayDate === '2026-12-21' || s.dayDate === '2026-12-22' || s.dayDate === '2026-12-23'
      )
    ).toBe(false);
    const sundaySlots = slotsRes.body.slots.filter(
      (s: { dayDate: string }) => s.dayDate === '2026-12-20'
    );
    expect(sundaySlots).toHaveLength(2);
    expect(sundaySlots[0]).toMatchObject({
      dayLabel: 'Sunday Night · 20 Dec',
      location: 'Beletime · Team A',
      timeLabel: '7:00 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 100,
      volunteerCount: 12,
    });
    expect(sundaySlots[0].members.map((m: { name: string }) => m.name)).toContain('Peter');
    expect(sundaySlots[0].members.map((m: { name: string }) => m.name)).not.toContain('Michelle K');
    expect(sundaySlots[1]).toMatchObject({
      dayLabel: 'Sunday Night · 20 Dec',
      location: 'Kip Mall Tampoi · Team B',
      timeLabel: '7:00 PM',
      leaderName: 'Jesse',
      meetingPoint: 'Mall Entrance',
      volunteerCount: 11,
    });
    const tampoi = slotsRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-14' && s.location === 'Tampoi'
    );
    const larkin = slotsRes.body.slots.find(
      (s: { location: string }) => s.location === 'Larkin Flats'
    );
    const villaKristal = slotsRes.body.slots.find(
      (s: { location: string }) => s.location === 'Villa Kristal'
    );
    const beletime = slotsRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-15' && s.location === 'Beletime'
    );
    const wedBeletime = slotsRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-16' && s.location === 'Beletime'
    );
    const tasek = slotsRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-17' && s.location === 'Tasek Central'
    );
    const friTampoi = slotsRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-18' && s.location === 'Kip Mall Tampoi'
    );

    expect(tampoi).toMatchObject({
      dayLabel: 'Monday · 14 Dec',
      timeLabel: '7:30 PM',
      leaderName: 'David Prakash',
      meetingPoint: 'Kip Mall Parking',
      cardsPlanted: 51,
      volunteerCount: 6,
    });
    expect(tampoi.members.map((m: { name: string }) => m.name)).toEqual(
      expect.arrayContaining([
        'Keshwin Logaraja',
        'David Prakash',
        'Andrew',
        'Roshan Mahen',
        'Surendran',
        'Reuben',
      ])
    );
    expect(larkin).toMatchObject({
      dayLabel: 'Monday · 14 Dec',
      timeLabel: '6:00 PM',
      leaderName: 'Jesse',
      volunteerCount: 2,
    });
    expect(villaKristal).toMatchObject({
      dayLabel: 'Tuesday · 15 Dec',
      timeLabel: '7:30 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Apartment Entrance',
      cardsPlanted: 54,
      volunteerCount: 8,
    });
    expect(beletime).toMatchObject({
      dayLabel: 'Tuesday · 15 Dec',
      timeLabel: '7:00 PM',
      leaderName: 'Hannah G',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 40,
      volunteerCount: 7,
    });
    expect(wedBeletime).toMatchObject({
      dayLabel: 'Wednesday · 16 Dec',
      timeLabel: '7:30 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 30,
      volunteerCount: 9,
    });
    expect(tasek).toMatchObject({
      dayLabel: 'Thursday · 17 Dec',
      timeLabel: '7:45 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Mall Entrance (in front of McDonald’s)',
      cardsPlanted: 40,
      volunteerCount: 15,
    });
    expect(tasek.members.map((m: { name: string }) => m.name)).toEqual(
      expect.arrayContaining(['Michelle K', 'Raveena', 'Hannah G', 'Paulina', 'Femilia', 'Jayden'])
    );
    expect(friTampoi).toMatchObject({
      dayLabel: 'Friday · 18 Dec',
      timeLabel: '8:00 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Lionmas Entrance (Mall Parking)',
      cardsPlanted: 50,
      volunteerCount: 10,
    });
    expect(friTampoi.members.map((m: { name: string }) => m.name)).toEqual(
      expect.arrayContaining(['Keshwin Logaraja', 'Shane', 'Paulina', 'Adriel', 'Peter', 'Reuben'])
    );

    // 2. Reject empty slotIds
    await request(app)
      .post('/api/public/evangelism/signup')
      .send({ name: 'Esther Tan', phone: '012-777 8899', slotIds: [] })
      .expect(400);

    // 3. Multi-select sign-up across 2 nights (Tampoi + Tasek) with transport requested
    const signupRes = await request(app)
      .post('/api/public/evangelism/signup')
      .send({
        name: 'Esther Tan',
        phone: '012-777 8899',
        slotIds: [tampoi.id, tasek.id],
        transportMode: 'need_ride',
        pickupArea: 'Taman Universiti',
        notes: 'Ready by 6:45 PM',
      })
      .expect(201);

    expect(signupRes.body.result).toMatchObject({
      volunteerName: 'Esther Tan',
      normalizedPhone: '60127778899',
      needsTransport: true,
      transportMode: 'need_ride',
      pickupArea: 'Taman Universiti',
      addedCount: 2,
      alreadySignedUpCount: 0,
    });
    expect(signupRes.body.result.confirmedSlots).toHaveLength(2);

    // 4. Returning volunteer adds 1 overlap (Tampoi) + 1 new night (Villa Kristal) -> idempotent!
    const signupRes2 = await request(app)
      .post('/api/public/evangelism/signup')
      .send({
        name: 'Esther Tan',
        phone: '012-777 8899',
        slotIds: [tampoi.id, villaKristal.id],
        transportMode: 'need_ride',
        pickupArea: 'Taman Universiti',
      })
      .expect(201);
    expect(signupRes2.body.result).toMatchObject({
      addedCount: 1,
      alreadySignedUpCount: 1,
      needsTransport: true,
    });

    // Public slots endpoint shows Esther Tan in members list but leaks zero volunteer phone numbers
    const publicAfter = await request(app).get('/api/public/evangelism/slots').expect(200);
    expect(JSON.stringify(publicAfter.body)).not.toContain('7778899');
    const tampoiAfter = publicAfter.body.slots.find((s: { id: number }) => s.id === tampoi.id);
    expect(tampoiAfter.volunteerCount).toBe(7);
    expect(tampoiAfter.members.some((m: { name: string }) => m.name === 'Esther Tan')).toBe(true);

    // 5. Unauthenticated admin access rejected
    await request(app).get('/api/team/evangelism').expect(401);

    // 6. Authenticated admin views volunteers, transport count, edits a TBC slot, creates & deletes a slot
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '198.51.100.91')
      .send({ pin: '7788' })
      .expect(200);

    const adminOverview = await adminAgent.get('/api/team/evangelism').expect(200);
    expect(adminOverview.body).toMatchObject({
      totalSlotSignups: 83, // 80 pre-seeded confirmed Dec 14–20 roster entries + 3 Esther Tan sign-ups
      totalNeedTransport: 1,
      totalCardsPlanted: 365, // 51 (Mon Tampoi) + 54 (Villa Kristal) + 40 (Beletime) + 30 (Wed Beletime) + 40 (Thu Tasek Central) + 50 (Fri Kip Mall Tampoi) + 100 (Sun Day 6)
      activeSlotsCount: 9,
    });

    const tbcSlot = adminOverview.body.slots.find(
      (s: { dayDate: string }) => s.dayDate === '2026-12-20'
    );
    const updated = await adminAgent
      .patch(`/api/team/evangelism/slots/${tbcSlot.id}`)
      .send({ location: 'Mount Austin', leaderName: 'Samuel', timeLabel: '7:30 PM' })
      .expect(200);
    expect(updated.body.slot).toMatchObject({
      location: 'Mount Austin',
      leaderName: 'Samuel',
    });

    const created = await adminAgent
      .post('/api/team/evangelism/slots')
      .send({
        dayDate: '2026-12-19',
        dayLabel: 'Saturday · 19 Dec',
        location: 'Sutera Mall',
        timeLabel: '6:30 PM',
        leaderName: 'Priscilla',
      })
      .expect(201);
    expect(created.body.slot).toMatchObject({ location: 'Sutera Mall', leaderName: 'Priscilla' });

    await adminAgent
      .delete(`/api/team/evangelism/slots/${created.body.slot.id}`)
      .expect(200);
  });

  it('merges duplicate Keshwin and Keshwin Logaraja evangelism entries while keeping Keshwin Logaraja', async () => {
    const deletedSignupIds: number[] = [];
    const upsertedSignups: Array<{ id: number; volunteer_name: string; normalized_phone: string; notes: string }> = [];

    const mockAdapter = {
      loadSnapshot: async () => ({
        settings: null,
        leads: [],
        events: [],
        runs: [],
        teamUsers: [],
        boothWinners: [],
        soulRegistrations: [],
        memberDirectory: [],
        pageVisits: [],
        deletedBackups: [],
        evangelismSlots: [
          {
            id: 1,
            day_date: '2026-12-14',
            day_label: 'Monday · 14 Dec',
            location: 'Tampoi',
            time_label: '7:00 PM',
            leader_name: 'David Prakash',
            sort_order: 1,
            is_active: 1,
            created_at: '2026-12-09T00:00:00.000Z',
          },
          {
            id: 2,
            day_date: '2026-12-17',
            day_label: 'Thursday · 17 Dec',
            location: 'Tasek',
            time_label: '8:00 PM',
            leader_name: 'Andrew',
            sort_order: 1,
            is_active: 1,
            created_at: '2026-12-09T00:00:00.000Z',
          },
        ],
        evangelismSignups: [
          {
            id: 10,
            slot_id: 1,
            volunteer_name: 'Keshwin',
            phone: '',
            normalized_phone: 'roster:keshwin',
            needs_transport: 0,
            transport_mode: 'own',
            pickup_area: '',
            notes: '7:45pm',
            created_at: '2026-12-09T00:00:00.000Z',
          },
          {
            id: 11,
            slot_id: 1,
            volunteer_name: 'Keshwin Logaraja',
            phone: '012-345 6789',
            normalized_phone: '60123456789',
            needs_transport: 0,
            transport_mode: 'own',
            pickup_area: '',
            notes: '',
            created_at: '2026-12-10T00:00:00.000Z',
          },
          {
            id: 12,
            slot_id: 2,
            volunteer_name: 'Keshwin',
            phone: '',
            normalized_phone: 'roster:keshwin',
            needs_transport: 0,
            transport_mode: 'own',
            pickup_area: '',
            notes: '',
            created_at: '2026-12-09T00:00:00.000Z',
          },
        ],
      }),
      upsertSettings: async () => {},
      upsertLead: async () => {},
      insertAnalyticsEvent: async () => {},
      upsertBoothClaim: async () => {},
      upsertRegistration: async () => {},
      deleteEvangelismSignup: async (id: number) => {
        deletedSignupIds.push(id);
      },
      upsertEvangelismSlot: async () => {},
      upsertEvangelismSignup: async (row: {
        id: number;
        volunteer_name: string;
        normalized_phone: string;
        notes: string;
      }) => {
        upsertedSignups.push(row);
      },
      linkVisitorToLead: async () => {},
    };

    await db.attachRemoteAdapter(mockAdapter as never);

    expect(deletedSignupIds).toEqual([10]);
    const slots = db.listPublicEvangelismSlots();
    const tampoi = slots.find((s) => s.id === 1);
    const tasek = slots.find((s) => s.id === 2);

    expect(tampoi?.members.filter((m) => m.name.toLowerCase().includes('keshwin'))).toEqual([
      { name: 'Keshwin Logaraja', note: '7:45pm' },
    ]);
    expect(tampoi?.cardsPlanted).toBe(51);
    expect(tasek?.members.filter((m) => m.name.toLowerCase().includes('keshwin'))).toEqual([
      { name: 'Keshwin Logaraja' },
    ]);
    expect(tasek?.members.map((m) => m.name)).toEqual(
      expect.arrayContaining(['Michelle K', 'Raveena', 'Hannah G'])
    );
    expect(upsertedSignups.find((r) => r.id === 11)).toMatchObject({
      volunteer_name: 'Keshwin Logaraja',
      normalized_phone: '60123456789',
      notes: '7:45pm',
    });
    expect(upsertedSignups.find((r) => r.id === 12)).toMatchObject({
      volunteer_name: 'Keshwin Logaraja',
      normalized_phone: 'roster:keshwin-logaraja',
    });
  });

  it('supports /homechurchselesajaya newcomer sign-up (name, number, brought by), idempotency, admin listing, and delete', async () => {
    const emptySummary = await request(app)
      .get('/api/public/home-church/selesajaya/summary')
      .expect(200);
    expect(emptySummary.body).toEqual({ groupSlug: 'selesajaya', totalCount: 0 });

    // Reject missing brought-by field
    await request(app)
      .post('/api/public/home-church/selesajaya/signup')
      .send({ name: 'Jason Lim', phone: '012-888 9900', invitedBy: '' })
      .expect(400);

    // Register newcomer
    const first = await request(app)
      .post('/api/public/home-church/selesajaya/signup')
      .send({ name: 'Jason Lim', phone: '012-888 9900', invitedBy: 'Bro Mahendran' })
      .expect(201);
    expect(first.body.totalCount).toBe(1);
    expect(first.body.result).toMatchObject({
      groupSlug: 'selesajaya',
      name: 'Jason Lim',
      normalizedPhone: '60128889900',
      invitedBy: 'Bro Mahendran',
      updatedExisting: false,
    });

    // Idempotent update with same phone
    const second = await request(app)
      .post('/api/public/home-church/selesajaya/signup')
      .send({ name: 'Jason Lim Wei', phone: '+60128889900', invitedBy: 'Sis Jessica' })
      .expect(201);
    expect(second.body.totalCount).toBe(1);
    expect(second.body.result).toMatchObject({
      name: 'Jason Lim Wei',
      invitedBy: 'Sis Jessica',
      updatedExisting: true,
    });

    // Admin list & delete
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/team/login').send({ pin: '7788' }).expect(200);

    const overview = await adminAgent.get('/api/team/home-church/selesajaya').expect(200);
    expect(overview.body.totalCount).toBe(1);
    expect(overview.body.newcomers[0]).toMatchObject({
      name: 'Jason Lim Wei',
      invitedBy: 'Sis Jessica',
    });
    expect(overview.body.newcomers[0].whatsappUrl).toContain('https://wa.me/60128889900');

    const delRes = await adminAgent
      .delete(`/api/team/home-church/newcomers/${overview.body.newcomers[0].id}`)
      .expect(200);
    expect(delRes.body.deleted).toBe(true);
    expect(delRes.body.overview.totalCount).toBe(0);
  });

  it('autofills existing /reserve family seats & invited guests on member-lookup and updates in place without duplicates', async () => {
    // 1. Initial reservation: 3 family seats + 1 invited guest (2 seats) = 5 seats across 2 rows
    const initial = await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Rebecca Raj',
        memberPhone: '012-444 5566',
        includeSelf: true,
        memberSeats: 3,
        souls: [{ name: 'Sarah Tan', phone: '016-333 2211', seats: 2 }],
        clientRequestId: 'mres-autofill-init-1',
      })
      .expect(201);

    const savedSelfId = initial.body.reservation.entries.find((e: { isSelf: boolean }) => e.isSelf).id;
    const savedGuestId = initial.body.reservation.entries.find((e: { isSelf: boolean }) => !e.isSelf).id;

    // 2. Returning member types their phone -> lookup returns existing reservation + invited guests
    const lookup = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '203.0.113.199')
      .send({ phone: '012-444 5566' })
      .expect(200);

    expect(lookup.body).toMatchObject({
      matched: true,
      source: 'reservation',
      name: 'Rebecca Raj',
      defaultSeats: 3,
      existingReservation: {
        hasSelf: true,
        selfId: savedSelfId,
        memberSeats: 3,
        guests: [
          {
            id: savedGuestId,
            name: 'Sarah Tan',
            phone: '016-333 2211',
            seats: 2,
          },
        ],
      },
    });

    // 3. Returning member updates family seats (3 -> 4), edits Sarah (name + phone + seats 2 -> 3), and adds David (2 seats)
    const updated = await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Rebecca Raj',
        memberPhone: '012-444 5566',
        includeSelf: true,
        memberSeats: 4,
        souls: [
          { id: savedGuestId, name: 'Sarah Tan Mei', phone: '016-333 9999', seats: 3 },
          { name: 'David Lim', phone: '017-888 7766', seats: 2 },
        ],
        clientRequestId: 'mres-autofill-update-2',
      })
      .expect(201);

    expect(updated.body.reservation).toMatchObject({
      totalSeats: 9,
      memberSeats: 4,
      soulsSeats: 5,
    });
    expect(updated.body.reservation.entries).toHaveLength(3);
    expect(updated.body.reservation.entries.find((e: { isSelf: boolean }) => e.isSelf)?.id).toBe(
      savedSelfId
    );
    expect(
      updated.body.reservation.entries.find((e: { name: string }) => e.name === 'Sarah Tan Mei')?.id
    ).toBe(savedGuestId);

    // Total Crown headcount must be 9 across 3 rows (NO duplicates!)
    const crown = await request(app).get('/api/public/crown-status').expect(200);
    expect(crown.body).toMatchObject({
      registeredSoulsHeadcount: 9,
      registeredGroupsCount: 3,
    });

    // 4. Security check: another member passing Rebecca's savedGuestId cannot overwrite Rebecca's guest
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Other Member',
        memberPhone: '019-111 2233',
        includeSelf: false,
        souls: [{ id: savedGuestId, name: 'Someone Else', phone: '019-999 8877', seats: 1 }],
        clientRequestId: 'mres-autofill-ownership-3',
      })
      .expect(201);

    const lookupAfter = await request(app)
      .post('/api/public/member-lookup')
      .set('X-Forwarded-For', '203.0.113.200')
      .send({ phone: '012-444 5566' })
      .expect(200);

    expect(lookupAfter.body.existingReservation.guests).toHaveLength(2);
    expect(lookupAfter.body.existingReservation.guests[0]).toMatchObject({
      id: savedGuestId,
      name: 'Sarah Tan Mei',
      phone: '016-333 9999',
      seats: 3,
    });
  });

  it('migrates live DB merging Dec 16 Sutera->Tampoi, Dec 17 Aeon->Tasek, Dec 18 Tampoi->Tasek, and updates Dec 20-21 while preserving all volunteers', async () => {
    const deletedSlotIds: number[] = [];
    const deletedSignupIds: number[] = [];
    const mockAdapter = {
      loadSnapshot: async () => ({
        settings: null,
        leads: [],
        events: [],
        runs: [],
        teamUsers: [],
        boothWinners: [],
        soulRegistrations: [],
        memberDirectory: [],
        pageVisits: [],
        deletedBackups: [],
        evangelismSlots: [
          { id: 1, day_date: '2026-12-16', day_label: 'Wednesday · 16 Dec', location: 'Sutera', time_label: '7:30 PM', leader_name: 'Timothy', sort_order: 1, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 2, day_date: '2026-12-16', day_label: 'Wednesday · 16 Dec', location: 'Tampoi', time_label: '7:30 PM', leader_name: 'David Prakash', sort_order: 2, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 3, day_date: '2026-12-17', day_label: 'Thursday · 17 Dec', location: 'Tasek', time_label: '8:00 PM', leader_name: 'Andrew', sort_order: 1, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 4, day_date: '2026-12-17', day_label: 'Thursday · 17 Dec', location: 'Aeon Bukit Indah', time_label: '7:45 PM', leader_name: 'Jesse', sort_order: 2, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 5, day_date: '2026-12-18', day_label: 'Friday · 18 Dec', location: 'Tampoi', time_label: '8:00 PM', leader_name: 'David Prakash', sort_order: 1, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 6, day_date: '2026-12-18', day_label: 'Friday · 18 Dec', location: 'Tasek', time_label: '8:30 PM', leader_name: 'Andrew', sort_order: 2, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 7, day_date: '2026-12-20', day_label: 'Sunday Night · 20 Dec', location: 'Tasek', time_label: '7:45 PM', leader_name: 'Andrew', sort_order: 1, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
          { id: 8, day_date: '2026-12-21', day_label: 'Monday · 21 Dec', location: 'Paradigm Mall', time_label: '7:45 PM', leader_name: 'Andrew', sort_order: 1, is_active: 1, created_at: '2026-12-09T00:00:00.000Z' },
        ],
        evangelismSignups: [
          { id: 101, slot_id: 1, volunteer_name: 'Timothy', phone: '', normalized_phone: 'roster:timothy', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
          { id: 102, slot_id: 1, volunteer_name: 'Rachel Ong', phone: '012-111 2222', normalized_phone: '60121112222', needs_transport: 1, transport_mode: 'need_ride', pickup_area: 'Skudai', notes: '', created_at: '2026-12-10T00:00:00.000Z' },
          { id: 103, slot_id: 2, volunteer_name: 'David Prakash', phone: '', normalized_phone: 'roster:david-prakash', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
          { id: 104, slot_id: 3, volunteer_name: 'Andrew', phone: '', normalized_phone: 'roster:andrew', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
          { id: 105, slot_id: 4, volunteer_name: 'Jesse', phone: '', normalized_phone: 'roster:jesse', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
          { id: 106, slot_id: 4, volunteer_name: 'Samuel Lim', phone: '016-999 0000', normalized_phone: '60169990000', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-10T00:00:00.000Z' },
          { id: 107, slot_id: 5, volunteer_name: 'David Prakash', phone: '', normalized_phone: 'roster:david-prakash', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
          { id: 108, slot_id: 6, volunteer_name: 'Andrew', phone: '', normalized_phone: 'roster:andrew', needs_transport: 0, transport_mode: 'own', pickup_area: '', notes: '', created_at: '2026-12-09T00:00:00.000Z' },
        ],
      }),
      upsertSettings: async () => {},
      upsertLead: async () => {},
      insertAnalyticsEvent: async () => {},
      upsertBoothClaim: async () => {},
      upsertRegistration: async () => {},
      deleteEvangelismSlot: async (id: number) => {
        deletedSlotIds.push(id);
      },
      deleteEvangelismSignup: async (id: number) => {
        deletedSignupIds.push(id);
      },
      upsertEvangelismSlot: async () => {},
      upsertEvangelismSignup: async () => {},
      linkVisitorToLead: async () => {},
    };

    await db.attachRemoteAdapter(mockAdapter as never);

    expect(deletedSlotIds.sort((a, b) => a - b)).toEqual([1, 4, 5, 8]);
    expect(deletedSignupIds).toEqual([]);

    const slots = db.listPublicEvangelismSlots();
    expect(slots).toHaveLength(5);

    const wed = slots.find((s) => s.dayDate === '2026-12-16');
    expect(wed).toMatchObject({ location: 'Beletime', timeLabel: '7:30 PM', leaderName: 'Andrew', meetingPoint: 'Beletime Entrance' });
    expect(wed?.members.map((m) => m.name)).toEqual(
      expect.arrayContaining(['David Prakash', 'Timothy', 'Rachel Ong'])
    );

    const thu = slots.find((s) => s.dayDate === '2026-12-17');
    expect(thu).toMatchObject({ location: 'Tasek Central', timeLabel: '7:45 PM', cardsPlanted: 40 });
    expect(thu?.members.map((m) => m.name)).toEqual(
      expect.arrayContaining(['Andrew', 'Jesse', 'Samuel Lim', 'Paulina', 'Jayden'])
    );

    const fri = slots.find((s) => s.dayDate === '2026-12-18');
    expect(fri).toMatchObject({ location: 'Kip Mall Tampoi', timeLabel: '8:00 PM', cardsPlanted: 50 });
    expect(fri?.members.map((m) => m.name)).toEqual(
      expect.arrayContaining(['Andrew', 'David Prakash', 'Shane', 'Paulina', 'Reuben'])
    );

    const sunSlots = slots.filter((s) => s.dayDate === '2026-12-20');
    expect(sunSlots).toHaveLength(2);
    expect(sunSlots[0]).toMatchObject({ location: 'Beletime · Team A', timeLabel: '7:00 PM', leaderName: 'Andrew' });
    expect(sunSlots[1]).toMatchObject({ location: 'Kip Mall Tampoi · Team B', timeLabel: '7:00 PM', leaderName: 'Jesse' });
    expect(slots.some((s) => s.dayDate === '2026-12-21')).toBe(false);
  });

  it('supports transport request and pickup area on /register, surfaces it in /admin and CSV export', async () => {
    // Reject needsTransport=true without pickupArea
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Meera Devi',
        guestPhone: '016-888 1234',
        seats: 3,
        needsTransport: true,
        pickupArea: '',
        clientRequestId: 'guest-transport-invalid-1',
      })
      .expect(400);

    // Valid guest signup requesting free transport
    const created = await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Meera Devi',
        guestPhone: '016-888 1234',
        seats: 3,
        needsTransport: true,
        pickupArea: 'Taman Universiti, Skudai',
        clientRequestId: 'guest-transport-valid-1',
      })
      .expect(201);

    expect(created.body.guest).toMatchObject({
      guestName: 'Meera Devi',
      seats: 3,
      needsTransport: true,
      pickupArea: 'Taman Universiti, Skudai',
    });

    // Verify in /admin overview and CSV export
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.155')
      .send({ pin: '7788' })
      .expect(200);

    const overview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const rec = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Meera Devi');
    expect(rec).toMatchObject({
      needsTransport: true,
      pickupArea: 'Taman Universiti, Skudai',
    });
    expect(decodeURIComponent(rec.soulWhatsappUrl)).toContain('Taman Universiti, Skudai');

    const csvRes = await adminAgent.get('/api/team/admin-export.csv').expect(200);
    expect(csvRes.text).toContain('Needs Transport');
    expect(csvRes.text).toContain('Pickup Area');
    expect(csvRes.text).toContain('Taman Universiti, Skudai');
  });

  it('supports Singapore /sgregister, /sggame leads, page visits, and ?campus=sg calendar ICS', async () => {
    // 1. Singapore calendar ICS
    const sgIcs = await request(app).get('/api/calendar.ics?campus=sg').expect(200);
    expect(sgIcs.text).toContain('DTSTART:20261219T100000Z');
    expect(sgIcs.text).toContain('Yuanju Wellness');
    expect(sgIcs.text).toContain('MacPherson MRT');

    // 2. Singapore page visits
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/sggame', visitorId: 'vis-sg-1' })
      .expect(201);
    await request(app)
      .post('/api/public/page-visit')
      .send({ path: '/sgregister', visitorId: 'vis-sg-2' })
      .expect(201);

    // 3. /sgregister signup normalizes 8-digit SG mobile with +65 and builds Singapore WhatsApp confirmation
    const sgReg = await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Rachel Lim',
        guestPhone: '9123 4567',
        seats: 2,
        campus: 'sg',
        clientRequestId: 'sg-guest-signup-1',
      })
      .expect(201);

    expect(sgReg.body.guest.confirmationCode).toMatch(/^SG-/);
    expect(sgReg.body.guest.seats).toBe(2);

    // 4. /sggame lead tagged with Singapore builds Singapore WhatsApp invite URL pointing to /sggame
    await request(app)
      .post('/api/leads')
      .send({
        name: 'Darren Tan',
        phone: '8123 4567',
        countryCode: '65',
        gamePlayed: 'santa-dash',
        score: 28,
        targetScore: 18,
        volunteerName: 'Singapore',
        clientRequestId: 'sg-arcade-lead-1',
        visitorId: 'vis-sg-1',
      })
      .expect(201);

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.199')
      .send({ pin: '7788' })
      .expect(200);

    const overview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const sgRec = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Rachel Lim');
    expect(sgRec).toMatchObject({
      personType: 'direct_guest',
      churchZone: 'Singapore Guest Sign-up',
      soulNormalizedPhone: '6591234567',
    });
    expect(decodeURIComponent(sgRec.soulWhatsappUrl)).toContain('Yuanju Wellness');
    expect(decodeURIComponent(sgRec.soulWhatsappUrl)).toContain('19 December 2026');
    expect(decodeURIComponent(sgRec.soulWhatsappUrl)).toContain('+65 8999 2682');

    const leadsRes = await adminAgent.get('/api/team/leads').expect(200);
    const sgLead = leadsRes.body.leads.find((l: { name: string }) => l.name === 'Darren Tan');
    expect(sgLead.normalizedPhone).toBe('6581234567');
    expect(sgLead.personalInviteUrl).toContain('/sggame/?pass=');
    expect(decodeURIComponent(sgLead.whatsappUrl)).toContain('Yuanju Wellness');
  });

  it('allows admin to add, update, and remove a transport tag after registration on both guest signups and arcade leads', async () => {
    // 1. Create a regular JB guest signup WITHOUT transport
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Suresh Nair',
        guestPhone: '012-554 8899',
        seats: 2,
        needsTransport: false,
        clientRequestId: 'post-reg-transport-guest-1',
      })
      .expect(201);

    // 2. Create an arcade lead (arcade form has no transport checkbox)
    await request(app)
      .post('/api/leads')
      .send({
        name: 'Kavitha Raj',
        phone: '017-662 3344',
        countryCode: '60',
        gamePlayed: 'gift-breaker',
        score: 120,
        targetScore: 100,
        volunteerName: 'Andrew',
        clientRequestId: 'post-reg-transport-lead-1',
        visitorId: 'vis-post-reg-transport-1',
      })
      .expect(201);

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.205')
      .send({ pin: '7788' })
      .expect(200);

    const before = await adminAgent.get('/api/team/admin-overview').expect(200);
    const sureshBefore = before.body.records.find((r: { soulName: string }) => r.soulName === 'Suresh Nair');
    const kavithaBefore = before.body.records.find((r: { soulName: string }) => r.soulName === 'Kavitha Raj');
    expect(sureshBefore.needsTransport).toBe(false);
    expect(kavithaBefore.needsTransport).toBe(false);

    // 3. Admin tags both entries as needing transport after registration
    await adminAgent
      .patch(`/api/team/soul-registrations/${sureshBefore.recordId}`)
      .send({ needsTransport: true, pickupArea: 'Tampoi / Kip Mall' })
      .expect(200);

    await adminAgent
      .patch(`/api/team/leads/${kavithaBefore.recordId}`)
      .send({ needsTransport: true, pickupArea: 'Skudai Parade' })
      .expect(200);

    const afterAdd = await adminAgent.get('/api/team/admin-overview').expect(200);
    const sureshAfter = afterAdd.body.records.find((r: { soulName: string }) => r.soulName === 'Suresh Nair');
    const kavithaAfter = afterAdd.body.records.find((r: { soulName: string }) => r.soulName === 'Kavitha Raj');
    expect(sureshAfter).toMatchObject({
      needsTransport: true,
      pickupArea: 'Tampoi / Kip Mall',
    });
    expect(kavithaAfter).toMatchObject({
      needsTransport: true,
      pickupArea: 'Skudai Parade',
    });

    const csvRes = await adminAgent.get('/api/team/admin-export.csv').expect(200);
    expect(csvRes.text).toContain('Tampoi / Kip Mall');
    expect(csvRes.text).toContain('Skudai Parade');

    // 4. Admin removes the transport tags cleanly
    await adminAgent
      .patch(`/api/team/soul-registrations/${sureshBefore.recordId}`)
      .send({ needsTransport: false, pickupArea: '' })
      .expect(200);

    await adminAgent
      .patch(`/api/team/leads/${kavithaBefore.recordId}`)
      .send({ needsTransport: false, pickupArea: '' })
      .expect(200);

    const afterRemove = await adminAgent.get('/api/team/admin-overview').expect(200);
    const sureshRemoved = afterRemove.body.records.find((r: { soulName: string }) => r.soulName === 'Suresh Nair');
    const kavithaRemoved = afterRemove.body.records.find((r: { soulName: string }) => r.soulName === 'Kavitha Raj');
    expect(sureshRemoved).toMatchObject({ needsTransport: false, pickupArea: '' });
    expect(kavithaRemoved).toMatchObject({ needsTransport: false, pickupArea: '' });
  });

  it('merges arcade plays by registered church members without duplicating seats and splits JB vs Singapore counts', async () => {
    // 1. Church member reserves 4 family seats on /reserve
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'David Prakash',
        memberPhone: '012-888 9900',
        countryCode: '60',
        memberSeats: 4,
        souls: [],
        clientRequestId: 'merge-member-reserve-1',
      })
      .expect(201);

    // 2. That SAME church member also plays the Street Arcade game with the same phone number
    await request(app)
      .post('/api/leads')
      .send({
        name: 'David Prakash',
        phone: '012-888 9900',
        countryCode: '60',
        gamePlayed: 'gift-breaker',
        score: 160,
        targetScore: 100,
        volunteerName: 'Direct Arcade Scan',
        clientRequestId: 'merge-member-arcade-1',
        visitorId: 'vis-merge-member-1',
      })
      .expect(201);

    // 3. Singapore registrations: 2 seats via /sgregister + 1 seat via /sggame
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Esther Ng',
        guestPhone: '9222 3344',
        seats: 2,
        campus: 'sg',
        clientRequestId: 'merge-sg-guest-1',
      })
      .expect(201);

    await request(app)
      .post('/api/leads')
      .send({
        name: 'Benjamin Koh',
        phone: '8333 4455',
        countryCode: '65',
        gamePlayed: 'santa-dash',
        score: 42,
        targetScore: 18,
        volunteerName: 'Singapore',
        clientRequestId: 'merge-sg-arcade-1',
        visitorId: 'vis-merge-sg-1',
      })
      .expect(201);

    // Crown status must NOT double-count David Prakash (4 JB + 2 SG + 1 SG arcade = 7, NOT 8)
    const crownRes = await request(app).get('/api/public/crown-status').expect(200);
    expect(crownRes.body.totalProgressSouls).toBe(7);
    expect(crownRes.body.arcadeLeadsCount).toBe(1);

    // Admin overview merges David Prakash's arcade play into his church member row & splits JB vs SG
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.211')
      .send({ pin: '7788' })
      .expect(200);

    const overview = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(overview.body.records).toHaveLength(3); // David (merged), Esther (SG), Benjamin (SG)
    expect(overview.body.stats).toMatchObject({
      totalUnifiedRecords: 3,
      totalCombinedHeadcount: 7,
      churchMemberRecordsCount: 1,
      churchMemberHeadcount: 4,
      arcadeRecordsCount: 1,
      mergedArcadeLeadsCount: 1,
      jbRecordsCount: 1,
      jbHeadcount: 4,
      jbChurchMemberHeadcount: 4,
      jbGuestHeadcount: 0,
      sgRecordsCount: 2,
      sgHeadcount: 3,
      sgDirectGuestHeadcount: 2,
      sgArcadeHeadcount: 1,
    });

    const david = overview.body.records.find((r: { soulName: string }) => r.soulName === 'David Prakash');
    expect(david).toMatchObject({
      source: 'register',
      campus: 'jb',
      personType: 'church_member',
      memberCount: 4,
      arcadeMerged: true,
      gamePlayed: 'gift-breaker',
      score: 160,
    });

    // 4. Standalone arcade player can be marked as Church Member directly from /admin and switched back
    const benBefore = overview.body.records.find((r: { soulName: string }) => r.soulName === 'Benjamin Koh');
    expect(benBefore.personType).toBe('arcade_guest');

    await adminAgent
      .patch(`/api/team/leads/${benBefore.recordId}`)
      .send({ isChurchMember: true })
      .expect(200);

    const afterMark = await adminAgent.get('/api/team/admin-overview').expect(200);
    const benMarked = afterMark.body.records.find((r: { soulName: string }) => r.soulName === 'Benjamin Koh');
    expect(benMarked).toMatchObject({
      source: 'arcade',
      personType: 'church_member',
      gamePlayed: 'santa-dash',
    });
    expect(afterMark.body.stats).toMatchObject({
      churchMemberRecordsCount: 2,
      churchMemberHeadcount: 5,
      arcadeRecordsCount: 0,
      totalCombinedHeadcount: 7,
    });

    const csvRes = await adminAgent.get('/api/team/admin-export.csv').expect(200);
    expect(csvRes.text).toContain('Church Member (Arcade)');

    await adminAgent
      .patch(`/api/team/leads/${benBefore.recordId}`)
      .send({ isChurchMember: false })
      .expect(200);

    const afterRevert = await adminAgent.get('/api/team/admin-overview').expect(200);
    const benReverted = afterRevert.body.records.find((r: { soulName: string }) => r.soulName === 'Benjamin Koh');
    expect(benReverted.personType).toBe('arcade_guest');
    expect(afterRevert.body.stats.arcadeRecordsCount).toBe(1);
  });

  it('attributes JB outreach guest sign-ups (/register & arcade) to each evangelism slot by date & volunteer without leaking PII publicly', async () => {
    // 1. Seed a JB direct /register guest (3 seats) and a JB arcade guest (1 seat)
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Ramesh Kumar',
        guestPhone: '012-777 1122',
        seats: 3,
        needsTransport: true,
        pickupArea: 'Tasek Central',
        clientRequestId: 'evang-slot-guest-1',
      })
      .expect(201);

    await request(app)
      .post('/api/leads')
      .send({
        name: 'Mei Ling',
        phone: '017-888 2233',
        countryCode: '60',
        gamePlayed: 'present-drop',
        score: 185,
        targetScore: 100,
        volunteerName: 'Direct Arcade Scan',
        clientRequestId: 'evang-slot-lead-1',
        visitorId: 'vis-evang-slot-1',
      })
      .expect(201);

    // 2. Seed a Beletime-attributed arcade lead (Hannah G) + a church member playing arcade (must be excluded!)
    await request(app)
      .post('/api/leads')
      .send({
        name: 'Farah Nadia',
        phone: '016-555 4466',
        countryCode: '60',
        gamePlayed: 'santa-dash',
        score: 64,
        targetScore: 18,
        volunteerName: 'Hannah G',
        clientRequestId: 'evang-slot-lead-beletime',
        visitorId: 'vis-evang-slot-2',
      })
      .expect(201);

    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Andrew Member',
        memberPhone: '012-999 0011',
        countryCode: '60',
        memberSeats: 2,
        souls: [],
        clientRequestId: 'evang-slot-member-1',
      })
      .expect(201);

    await request(app)
      .post('/api/leads')
      .send({
        name: 'Andrew Member',
        phone: '012-999 0011',
        countryCode: '60',
        gamePlayed: 'present-drop',
        score: 210,
        targetScore: 100,
        volunteerName: 'Direct Arcade Scan',
        clientRequestId: 'evang-slot-member-arcade',
        visitorId: 'vis-evang-slot-3',
      })
      .expect(201);

    // Set created_at timestamps to Thu 17 Dec 2026 (20:30 MYT = 12:30 UTC) and Tue 15 Dec 2026 (19:30 MYT = 11:30 UTC)
    const rawDb = (db as unknown as { db: { prepare: (s: string) => { run: (...a: unknown[]) => void } } }).db;
    rawDb
      .prepare("UPDATE soul_registrations SET created_at = '2026-12-17T12:30:00.000Z' WHERE soul_name = 'Ramesh Kumar'")
      .run();
    rawDb
      .prepare("UPDATE leads SET created_at = '2026-12-17T12:45:00.000Z' WHERE name IN ('Mei Ling', 'Andrew Member')")
      .run();
    rawDb
      .prepare("UPDATE leads SET created_at = '2026-12-15T11:30:00.000Z' WHERE name = 'Farah Nadia'")
      .run();

    // Public endpoint: counts only, ZERO guest names or phone numbers!
    const pubRes = await request(app).get('/api/public/evangelism/slots').expect(200);
    const pubText = JSON.stringify(pubRes.body);
    expect(pubText).not.toContain('Ramesh Kumar');
    expect(pubText).not.toContain('012-777 1122');
    expect(pubText).not.toContain('Mei Ling');
    expect(pubText).not.toContain('Farah Nadia');

    const pubTasek = pubRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-17' && s.location === 'Tasek Central'
    );
    expect(pubTasek).toMatchObject({ guestSignupsCount: 2, guestSeatsCount: 4 });

    const pubBeletime = pubRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-15' && s.location === 'Beletime'
    );
    expect(pubBeletime).toMatchObject({ guestSignupsCount: 1, guestSeatsCount: 1 });

    // Admin endpoint: full guest details & totals
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.219')
      .send({ pin: '7788' })
      .expect(200);

    const adminRes = await adminAgent.get('/api/team/evangelism').expect(200);
    expect(adminRes.body).toMatchObject({
      totalOutreachGuestSignups: 3,
      totalOutreachGuestSeats: 5,
    });

    const adminTasek = adminRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-17' && s.location === 'Tasek Central'
    );
    expect(adminTasek.guestSignups).toHaveLength(2);
    expect(adminTasek.guestSignups.map((g: { name: string }) => g.name).sort()).toEqual([
      'Mei Ling',
      'Ramesh Kumar',
    ]);
    // Church member Andrew Member must NOT be listed as an outreach guest
    expect(
      adminTasek.guestSignups.some((g: { name: string }) => g.name === 'Andrew Member')
    ).toBe(false);

    const adminBeletime = adminRes.body.slots.find(
      (s: { dayDate: string; location: string }) => s.dayDate === '2026-12-15' && s.location === 'Beletime'
    );
    expect(adminBeletime.guestSignups).toHaveLength(1);
    expect(adminBeletime.guestSignups[0]).toMatchObject({
      name: 'Farah Nadia',
      source: 'arcade',
      seats: 1,
    });
  });

  it('enforces strict Singapore-only data isolation for SG_ADMIN_PIN and named sg_admin passcodes', async () => {
    const prevSgPin = process.env.SG_ADMIN_PIN;
    process.env.SG_ADMIN_PIN = 'SG2026PIN';
    try {
      // 1. Seed a JB direct guest + a SG direct guest + a JB arcade lead + a SG arcade lead
      await request(app)
        .post('/api/public/guest-signup')
        .set('X-Forwarded-For', '203.0.113.231')
        .send({
          guestName: 'JB Secret Guest',
          guestPhone: '012-777 8899',
          seats: 3,
          countryCode: '60',
        })
        .expect(201);

      await request(app)
        .post('/api/public/guest-signup')
        .set('X-Forwarded-For', '203.0.113.232')
        .send({
          guestName: 'SG Daniel Guest',
          guestPhone: '8123 4567',
          seats: 2,
          countryCode: '65',
          campus: 'sg',
        })
        .expect(201);

      // Seed JB + SG arcade leads
      await request(app)
        .post('/api/leads')
        .set('X-Forwarded-For', '203.0.113.233')
        .send({
          clientRequestId: 'lead-jb-iso-1',
          gamePlayed: 'santa-dash',
          score: 30,
          targetScore: 18,
          name: 'JB Arcade Player',
          phone: '016-333 4455',
          countryCode: '60',
          volunteerName: 'Direct Arcade Scan',
          visitorId: 'vis-jb-iso-1',
        })
        .expect(201);

      await request(app)
        .post('/api/leads')
        .set('X-Forwarded-For', '203.0.113.234')
        .send({
          clientRequestId: 'lead-sg-iso-1',
          gamePlayed: 'santa-dash',
          score: 35,
          targetScore: 18,
          name: 'SG Arcade Player',
          phone: '9876 5432',
          countryCode: '65',
          volunteerName: 'Singapore Arcade',
          visitorId: 'vis-sg-iso-1',
        })
        .expect(201);

      // 2. Main admin sees all 4 records and creates a named sg_admin passcode for Sherrin
      const mainAdmin = request.agent(app);
      await mainAdmin
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.235')
        .send({ pin: '7788' })
        .expect(200);

      const fullOverview = await mainAdmin.get('/api/team/admin-overview').expect(200);
      expect(fullOverview.body.records).toHaveLength(4);
      const jbRegId = fullOverview.body.records.find(
        (r: { soulName: string }) => r.soulName === 'JB Secret Guest'
      ).recordId;
      const sgRegId = fullOverview.body.records.find(
        (r: { soulName: string }) => r.soulName === 'SG Daniel Guest'
      ).recordId;
      const jbLeadId = fullOverview.body.records.find(
        (r: { soulName: string }) => r.soulName === 'JB Arcade Player'
      ).recordId;
      const sgLeadId = fullOverview.body.records.find(
        (r: { soulName: string }) => r.soulName === 'SG Arcade Player'
      ).recordId;

      const createSgUser = await mainAdmin
        .post('/api/team/users')
        .send({ name: 'Sherrin SG', passcode: 'SHERRIN26', role: 'sg_admin' })
        .expect(201);
      expect(createSgUser.body.user.role).toBe('sg_admin');

      // 3. Sign in via SG_ADMIN_PIN and verify strict Singapore-only overview + CSV
      const sgPinAgent = request.agent(app);
      const pinLogin = await sgPinAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.236')
        .send({ passcode: 'SG2026PIN' })
        .expect(200);
      expect(pinLogin.body.user).toMatchObject({
        name: 'Singapore Admin',
        role: 'sg_admin',
        authMethod: 'sg_pin',
      });

      const sgOverview = await sgPinAgent.get('/api/team/admin-overview').expect(200);
      const sgNames = sgOverview.body.records.map((r: { soulName: string }) => r.soulName).sort();
      expect(sgNames).toEqual(['SG Arcade Player', 'SG Daniel Guest']);
      expect(sgOverview.body.stats.jbRecordsCount).toBe(0);
      expect(sgOverview.body.stats.jbHeadcount).toBe(0);
      expect(sgOverview.body.stats.sgRecordsCount).toBe(2);
      expect(sgOverview.body.stats.sgHeadcount).toBe(3);
      expect(sgOverview.body.deletedBackups).toEqual([]);
      expect(
        sgOverview.body.pageVisits.pages.every((p: { pagePath: string }) =>
          ['/sgregister', '/sggame'].includes(p.pagePath)
        )
      ).toBe(true);

      const sgCsv = await sgPinAgent.get('/api/team/admin-export.csv').expect(200);
      expect(sgCsv.headers['content-disposition']).toContain('singapore-christmas-registrations.csv');
      expect(sgCsv.text).toContain('SG Daniel Guest');
      expect(sgCsv.text).toContain('SG Arcade Player');
      expect(sgCsv.text).not.toContain('JB Secret Guest');
      expect(sgCsv.text).not.toContain('JB Arcade Player');

      // 4. Sign in via named sg_admin passcode (Sherrin SG) and verify mutations + 403 blocks
      const sgNamedAgent = request.agent(app);
      const namedLogin = await sgNamedAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.237')
        .send({ passcode: 'sherrin26' })
        .expect(200);
      expect(namedLogin.body.user).toMatchObject({
        name: 'Sherrin SG',
        role: 'sg_admin',
        authMethod: 'passcode',
      });

      // Allowed: check in & note on Singapore registration + Singapore arcade lead
      const patchSgReg = await sgNamedAgent
        .patch(`/api/team/soul-registrations/${sgRegId}`)
        .send({ attended: true, notes: 'Arrived at Yuanju Wellness' })
        .expect(200);
      expect(patchSgReg.body.registration.attended).toBe(true);
      expect(patchSgReg.body.registration.notes).toBe('Arrived at Yuanju Wellness');

      const patchSgLead = await sgNamedAgent
        .patch(`/api/team/leads/${sgLeadId}`)
        .send({ attended: true, whatsappSent: true })
        .expect(200);
      expect(patchSgLead.body.lead.attended).toBe(true);

      // Blocked (403): attempting to touch JB registration or JB arcade lead
      await sgNamedAgent
        .patch(`/api/team/soul-registrations/${jbRegId}`)
        .send({ attended: true })
        .expect(403);
      await sgNamedAgent
        .patch(`/api/team/leads/${jbLeadId}`)
        .send({ attended: true })
        .expect(403);

      // Blocked (403): all JB / full-team / destructive endpoints
      await sgNamedAgent.get('/api/team/evangelism').expect(403);
      await sgNamedAgent.get('/api/team/home-church/selesajaya').expect(403);
      await sgNamedAgent.get('/api/team/leads').expect(403);
      await sgNamedAgent.get('/api/team/users').expect(403);
      await sgNamedAgent.get('/api/team/master-stats').expect(403);
      await sgNamedAgent
        .delete(`/api/team/soul-registrations/${sgRegId}`)
        .send({ passcode: 'SG2026PIN' })
        .expect(403);
      await sgNamedAgent
        .delete(`/api/team/leads/${sgLeadId}`)
        .send({ passcode: 'SG2026PIN' })
        .expect(403);
    } finally {
      if (prevSgPin === undefined) {
        delete process.env.SG_ADMIN_PIN;
      } else {
        process.env.SG_ADMIN_PIN = prevSgPin;
      }
    }
  });

  it('serves privacy-safe /api/public/invite/:code and persists 1-tap RSVP confirmations (plus seat updates) into /admin', async () => {
    // 1. Seed a JB /register guest and an Arcade guest
    const regRes = await request(app)
      .post('/api/public/guest-signup')
      .set('X-Forwarded-For', '203.0.113.241')
      .send({
        guestName: 'Kavitha Family',
        guestPhone: '012-444 9988',
        seats: 2,
        countryCode: '60',
      })
      .expect(201);
    const regCode = regRes.body.guest.confirmationCode as string;

    const leadRes = await request(app)
      .post('/api/leads')
      .set('X-Forwarded-For', '203.0.113.242')
      .send({
        clientRequestId: 'invite-rsvp-lead-1',
        gamePlayed: 'santa-dash',
        score: 42,
        targetScore: 18,
        name: 'Vikram S.',
        phone: '016-888 7766',
        countryCode: '60',
        volunteerName: 'Andrew',
        visitorId: 'vis-invite-rsvp-1',
      })
      .expect(201);
    const leadCode = (leadRes.body.redemptionCode || leadRes.body.pass?.redemptionCode || leadRes.body.claim?.redemptionCode) as string;
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.245')
      .send({ pin: '7788' })
      .expect(200);
    const initialOverview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const resolvedLeadCode =
      leadCode ||
      (initialOverview.body.records.find((r: { soulName: string }) => r.soulName === 'Vikram S.')
        .code as string);

    // 2. Fetch personal invite publicly — must NOT leak phone number
    const pubInvite = await request(app)
      .get(`/api/public/invite/${encodeURIComponent(regCode)}`)
      .expect(200);
    expect(pubInvite.body.invite).toMatchObject({
      code: regCode,
      guestName: 'Kavitha Family',
      seats: 2,
      campus: 'jb',
      rsvpStatus: 'pending',
    });
    expect(JSON.stringify(pubInvite.body)).not.toContain('444');
    expect(JSON.stringify(pubInvite.body)).not.toContain('9988');

    // 3. Guest taps "Yes, I'm Coming!" and updates seats 2 -> 4
    const confirmReg = await request(app)
      .post(`/api/public/invite/${encodeURIComponent(regCode)}/rsvp`)
      .set('X-Forwarded-For', '203.0.113.243')
      .send({ status: 'confirmed', seats: 4 })
      .expect(200);
    expect(confirmReg.body.invite).toMatchObject({
      code: regCode,
      seats: 4,
      rsvpStatus: 'confirmed',
    });
    expect(confirmReg.body.invite.rsvpConfirmedAt).toBeTruthy();

    // Arcade guest confirms too
    const confirmLead = await request(app)
      .post(`/api/public/invite/${encodeURIComponent(resolvedLeadCode)}/rsvp`)
      .set('X-Forwarded-For', '203.0.113.244')
      .send({ status: 'confirmed' })
      .expect(200);
    expect(confirmLead.body.invite).toMatchObject({
      code: resolvedLeadCode,
      guestName: 'Vikram S.',
      rsvpStatus: 'confirmed',
    });

    // 4. Admin overview reflects confirmed RSVP status & total confirmed seats (4 + 1 = 5)
    const overview = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(overview.body.stats.rsvpConfirmedRecordsCount).toBe(2);
    expect(overview.body.stats.rsvpConfirmedHeadcount).toBe(5);
    const kavitha = overview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Kavitha Family'
    );
    expect(kavitha).toMatchObject({ memberCount: 4, rsvpStatus: 'confirmed' });
  });

  it('exports iPhone vCard 3.0 (.vcf) tagged as - G (Direct/Arcade), - I (Invited), and - B (Church Member) with deduplication, filtering, and SG isolation', async () => {
    const prevSgPin = process.env.SG_ADMIN_PIN;
    process.env.SG_ADMIN_PIN = 'SG2026VCF';
    try {
      // Unauthenticated export must be blocked
      await request(app).get('/api/team/admin-export.vcf').expect(401);

      // 1. Seed Church Member + Invited Guest
      await request(app)
        .post('/api/public/member-reserve')
        .send({
          memberName: 'Andrew Member',
          memberPhone: '012-700 1111',
          includeSelf: true,
          memberSeats: 2,
          souls: [{ name: 'Priya Invited', phone: '016-700 2222', seats: 3 }],
          clientRequestId: 'vcf-mres-1',
        })
        .expect(201);

      // 2. Seed Direct Guest (/register) with transport
      await request(app)
        .post('/api/public/guest-signup')
        .send({
          guestName: 'Kumar Direct',
          guestPhone: '019-700 3333',
          seats: 4,
          needsTransport: true,
          pickupArea: 'Skudai',
          clientRequestId: 'vcf-direct-jb-1',
        })
        .expect(201);

      // 3. Seed JB Arcade Guest (/game) AND duplicate Arcade entry for the Church Member phone (must dedupe to - B!)
      await request(app)
        .post('/api/leads')
        .send({
          clientRequestId: 'vcf-lead-jb-1',
          gamePlayed: 'santa-dash',
          score: 120,
          targetScore: 18,
          name: 'Daniel Arcade',
          phone: '018-700 4444',
          countryCode: '60',
          volunteerName: 'Andrew',
          visitorId: 'vis-vcf-jb-1',
        })
        .expect(201);

      await request(app)
        .post('/api/leads')
        .send({
          clientRequestId: 'vcf-lead-dup-1',
          gamePlayed: 'santa-dash',
          score: 80,
          targetScore: 18,
          name: 'Andrew Member',
          phone: '012-700 1111',
          countryCode: '60',
          volunteerName: 'Andrew',
          visitorId: 'vis-vcf-dup-1',
        })
        .expect(201);

      // 4. Seed Singapore Direct Guest (/sgregister) + Singapore Arcade Guest (/sggame)
      await request(app)
        .post('/api/public/guest-signup')
        .send({
          guestName: 'Rachel SG',
          guestPhone: '9123 4567',
          countryCode: '65',
          campus: 'sg',
          seats: 2,
          clientRequestId: 'vcf-direct-sg-1',
        })
        .expect(201);

      await request(app)
        .post('/api/leads')
        .send({
          clientRequestId: 'vcf-lead-sg-1',
          gamePlayed: 'santa-dash',
          score: 95,
          targetScore: 18,
          name: 'Marcus SG Arcade',
          phone: '8123 4567',
          countryCode: '65',
          volunteerName: 'Singapore',
          visitorId: 'vis-vcf-sg-1',
        })
        .expect(201);

      // 5. Full Admin exports ALL contacts
      const adminAgent = request.agent(app);
      await adminAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.249')
        .send({ pin: '7788' })
        .expect(200);

      const allRes = await adminAgent.get('/api/team/admin-export.vcf').expect(200);
      expect(allRes.headers['content-type']).toContain('text/vcard');
      expect(allRes.headers['content-disposition']).toContain('.vcf');
      // 6 unique phone contacts: Andrew Member (- B), Priya Invited (- I), Kumar Direct (- G), Daniel Arcade (- G), Rachel SG (- G), Marcus SG Arcade (- G)
      expect(allRes.headers['x-exported-contacts']).toBe('6');
      const vcf = allRes.text;
      expect(vcf).toContain('\r\n');
      expect(vcf).toContain('FN:Andrew Member - B\r\n');
      expect(vcf).toContain('N:;Andrew Member - B;;;\r\n');
      expect(vcf).toContain('TEL;TYPE=CELL;TYPE=VOICE;TYPE=pref:+60127001111\r\n');
      expect(vcf).toContain('UID:xmas2026-60127001111@thisiscccbilingual.com\r\n');
      expect(vcf).not.toContain('FN:Andrew Member - G'); // Deduped to - B!
      expect(vcf).toContain('FN:Priya Invited - I\r\n');
      expect(vcf).toContain('Invited by: Andrew Member');
      expect(vcf).toContain('FN:Kumar Direct - G\r\n');
      expect(vcf).toContain('Transport: Yes (Skudai)');
      expect(vcf).toContain('FN:Daniel Arcade - G\r\n');
      expect(vcf).toContain('FN:Rachel SG - G\r\n');
      expect(vcf).toContain('TEL;TYPE=CELL;TYPE=VOICE;TYPE=pref:+6591234567\r\n');
      expect(vcf).toContain('ORG:CCC SG Christmas 2026;\r\n');
      expect(vcf).toContain('FN:Marcus SG Arcade - G\r\n');

      // Pure builder unit check: skips blank phones & prevents double-suffix tagging
      const edgeExport = buildAdminVcardExport([
        {
          uid: 'edge-1',
          source: 'register',
          campus: 'jb',
          personType: 'direct_guest',
          recordId: 1,
          code: 'E1',
          soulName: 'Already Tagged - G',
          soulPhone: '012-888 9999',
          soulNormalizedPhone: '60128889999',
          memberCount: 1,
          address: '',
          needsTransport: false,
          pickupArea: '',
          memberName: '',
          memberPhone: '',
          memberNormalizedPhone: '',
          churchZone: '',
          attended: false,
          attendedAt: '',
          rsvpStatus: 'pending',
          rsvpConfirmedAt: '',
          whatsappSent: false,
          giftClaimed: false,
          gamePlayed: '',
          score: 0,
          notes: '',
          createdAt: '',
          soulWhatsappUrl: '',
          memberWhatsappUrl: '',
        },
        {
          uid: 'edge-2',
          source: 'register',
          campus: 'jb',
          personType: 'invited_guest',
          recordId: 2,
          code: 'E2',
          soulName: 'No Phone Guest',
          soulPhone: '',
          soulNormalizedPhone: '',
          memberCount: 1,
          address: '',
          needsTransport: false,
          pickupArea: '',
          memberName: 'Andrew',
          memberPhone: '',
          memberNormalizedPhone: '',
          churchZone: '',
          attended: false,
          attendedAt: '',
          rsvpStatus: 'pending',
          rsvpConfirmedAt: '',
          whatsappSent: false,
          giftClaimed: false,
          gamePlayed: '',
          score: 0,
          notes: '',
          createdAt: '',
          soulWhatsappUrl: '',
          memberWhatsappUrl: '',
        },
      ]);
      expect(edgeExport.count).toBe(1);
      expect(edgeExport.skippedNoPhone).toBe(1);
      expect(edgeExport.vcf).toContain('FN:Already Tagged - G\r\n');
      expect(edgeExport.vcf).not.toContain('Already Tagged - G - G');
      expect(edgeExport.vcf).not.toContain('No Phone Guest');

      // 6. Guests Only filter excludes Church Members (- B)
      const guestsOnlyRes = await adminAgent
        .get('/api/team/admin-export.vcf?role=new_guests')
        .expect(200);
      expect(guestsOnlyRes.headers['x-exported-contacts']).toBe('5');
      expect(guestsOnlyRes.text).not.toContain('Andrew Member - B');
      expect(guestsOnlyRes.text).toContain('FN:Priya Invited - I\r\n');
      expect(guestsOnlyRes.text).toContain('FN:Kumar Direct - G\r\n');
      expect(guestsOnlyRes.text).toContain('FN:Daniel Arcade - G\r\n');

      // 7. SG Admin isolation: requesting ?campus=jb STILL returns ONLY Singapore contacts!
      const sgAgent = request.agent(app);
      await sgAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.250')
        .send({ pin: 'SG2026VCF' })
        .expect(200);

      const sgRes = await sgAgent
        .get('/api/team/admin-export.vcf?campus=jb')
        .expect(200);
      expect(sgRes.headers['x-exported-contacts']).toBe('2');
      expect(sgRes.text).toContain('FN:Rachel SG - G\r\n');
      expect(sgRes.text).toContain('FN:Marcus SG Arcade - G\r\n');
      expect(sgRes.text).not.toContain('Andrew Member');
      expect(sgRes.text).not.toContain('Kumar Direct');
      expect(sgRes.text).not.toContain('Priya Invited');
    } finally {
      if (prevSgPin === undefined) delete process.env.SG_ADMIN_PIN;
      else process.env.SG_ADMIN_PIN = prevSgPin;
    }
  });

  it('provisions Roshan (RS2612), Paulina (PL2612), and Jesse (JS2612) follow-up accounts with strict assigned-only isolation, Will Be Coming marker, notes, and Admin activity monitoring', async () => {
    // 1. Seed 4 JB guests (3 /register + 1 arcade)
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Guest Alpha',
        guestPhone: '012-901 1122',
        seats: 2,
        clientRequestId: 'fu-guest-signup-1',
      })
      .expect(201);
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Guest Beta',
        guestPhone: '012-901 2233',
        seats: 3,
        clientRequestId: 'fu-guest-signup-2',
      })
      .expect(201);
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Guest Gamma',
        guestPhone: '012-901 3344',
        seats: 1,
        clientRequestId: 'fu-guest-signup-3',
      })
      .expect(201);
    await request(app)
      .post('/api/leads')
      .send({
        clientRequestId: 'fu-lead-signup-1',
        gamePlayed: 'santa-dash',
        score: 75,
        targetScore: 18,
        name: 'Guest Delta Arcade',
        phone: '016-901 4455',
        countryCode: '60',
        volunteerName: 'Andrew',
        visitorId: 'vis-fu-delta',
      })
      .expect(201);

    // 2. Admin signs in and verifies all 3 follow-up accounts exist in followupTeam
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.251')
      .send({ pin: '7788' })
      .expect(200);

    const initOverview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const followupTeam = initOverview.body.followupTeam as Array<{ id: number; name: string }>;
    expect(followupTeam.map((m) => m.name)).toEqual([
      'Roshan',
      'Paulina',
      'Jesse',
      'AK',
      'Hannah',
      'Selena Frederica',
      'Michelle',
      'Doro',
      'Zech',
    ]);
    expect(initOverview.body.followupMonitor.unassignedJbGuestsCount).toBe(4);

    const roshan = followupTeam.find((m) => m.name === 'Roshan')!;
    const paulina = followupTeam.find((m) => m.name === 'Paulina')!;
    const alphaInit = initOverview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Guest Alpha'
    );
    const betaInit = initOverview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Guest Beta'
    );

    // 3. Admin manually assigns Guest Alpha -> Roshan, Guest Beta -> Paulina, then auto-splits remaining 2!
    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'register', recordId: alphaInit.recordId }],
        assigneeId: roshan.id,
      })
      .expect(200);
    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'register', recordId: betaInit.recordId }],
        assigneeId: paulina.id,
      })
      .expect(200);

    const splitRes = await adminAgent
      .post('/api/team/followup-auto-split')
      .send({ guestsOnly: true })
      .expect(200);
    expect(splitRes.body.assignedCount).toBe(2);

    // 4. Roshan signs in with RS2612 (case-insensitive), Paulina with PL2612, Jesse with JS2612
    const roshanAgent = request.agent(app);
    const roshanLogin = await roshanAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.252')
      .send({ pin: 'rs2612' })
      .expect(200);
    expect(roshanLogin.body.user).toMatchObject({ name: 'Roshan', role: 'followup' });

    const paulinaAgent = request.agent(app);
    const paulinaLogin = await paulinaAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.253')
      .send({ pin: 'PL2612' })
      .expect(200);
    expect(paulinaLogin.body.user).toMatchObject({ name: 'Paulina', role: 'followup' });

    const jesseAgent = request.agent(app);
    const jesseLogin = await jesseAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.254')
      .send({ pin: 'JS2612' })
      .expect(200);
    expect(jesseLogin.body.user).toMatchObject({ name: 'Jesse', role: 'followup' });

    const akAgent = request.agent(app);
    const akLogin = await akAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.255')
      .send({ pin: 'AK2612' })
      .expect(200);
    expect(akLogin.body.user).toMatchObject({ name: 'AK', role: 'followup' });

    const hannahAgent = request.agent(app);
    expect(
      (await hannahAgent.post('/api/team/login').set('X-Forwarded-For', '203.0.113.101').send({ pin: 'HN2612' }).expect(200))
        .body.user
    ).toMatchObject({ name: 'Hannah', role: 'followup' });

    const selenaAgent = request.agent(app);
    expect(
      (await selenaAgent.post('/api/team/login').set('X-Forwarded-For', '203.0.113.102').send({ pin: 'SL2612' }).expect(200))
        .body.user
    ).toMatchObject({ name: 'Selena Frederica', role: 'followup' });

    const michelleAgent = request.agent(app);
    expect(
      (await michelleAgent.post('/api/team/login').set('X-Forwarded-For', '203.0.113.103').send({ pin: 'KM2612' }).expect(200))
        .body.user
    ).toMatchObject({ name: 'Michelle', role: 'followup' });

    // Nancy was retired — her old passcode must now be rejected
    await request(app)
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.104')
      .send({ pin: 'NC2612' })
      .expect(401);

    // 5. Strict isolation: Roshan ONLY sees his assigned guest(s) and is blocked from admin routes & Paulina's guest!
    const roshanOverview = await roshanAgent.get('/api/team/admin-overview').expect(200);
    expect(roshanOverview.body.records.length).toBeGreaterThanOrEqual(1);
    expect(
      roshanOverview.body.records.every(
        (r: { assignedToMemberId: number }) => r.assignedToMemberId === roshan.id
      )
    ).toBe(true);
    expect(
      roshanOverview.body.records.some((r: { soulName: string }) => r.soulName === 'Guest Beta')
    ).toBe(false);
    expect(roshanOverview.body.followupMonitor).toBeUndefined();

    // Blocked routes for followup role
    await roshanAgent.get('/api/team/users').expect(403);
    await roshanAgent.get('/api/team/evangelism').expect(403);
    await roshanAgent.get('/api/team/admin-export.csv').expect(403);
    await roshanAgent
      .post('/api/team/followup-assign')
      .send({ records: [{ source: 'register', recordId: betaInit.recordId }], assigneeId: roshan.id })
      .expect(403);
    // Blocked from updating Paulina's guest
    await roshanAgent
      .patch(`/api/team/followup-record/register/${betaInit.recordId}`)
      .send({ notes: 'Should fail' })
      .expect(403);
    await roshanAgent
      .post('/api/team/followup-action')
      .send({ source: 'register', recordId: betaInit.recordId, actionType: 'card_wa_click' })
      .expect(403);

    // 6. Roshan clicks Card + WA, marks Will Be Coming, adds note & transport on Guest Alpha
    await roshanAgent
      .post('/api/team/followup-action')
      .send({
        source: 'register',
        recordId: alphaInit.recordId,
        actionType: 'card_wa_click',
        detail: 'invite',
      })
      .expect(200);
    await roshanAgent
      .patch(`/api/team/followup-record/register/${alphaInit.recordId}`)
      .send({
        followupOutcome: 'will_come',
        notes: 'Confirmed 2 seats, coming early!',
        needsTransport: true,
        pickupArea: 'Tampoi',
      })
      .expect(200);

    // Roshan's VCF export ONLY contains his assigned contacts
    const roshanVcf = await roshanAgent.get('/api/team/admin-export.vcf').expect(200);
    expect(roshanVcf.text).toContain('FN:Guest Alpha - G\r\n');
    expect(roshanVcf.text).not.toContain('Guest Beta');

    // 7. Admin Monitor shows Roshan's exact clicks, notes, Will Be Coming count, and live activity feed!
    const afterOverview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const roshanStat = afterOverview.body.followupMonitor.workers.find(
      (w: { name: string }) => w.name === 'Roshan'
    );
    expect(roshanStat).toMatchObject({
      name: 'Roshan',
      cardWaClickedRecords: 1,
      totalCardWaClicks: 1,
      notesCount: 1,
      willComeCount: 1,
      transportCount: 1,
    });
    expect(roshanStat.lastActionAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const alphaRecord = afterOverview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Guest Alpha'
    );
    expect(alphaRecord).toMatchObject({
      assignedToName: 'Roshan',
      followupOutcome: 'will_come',
      rsvpStatus: 'confirmed',
      cardWaClicks: 1,
      cardWaLastBy: 'Roshan',
      notes: 'Confirmed 2 seats, coming early!',
      notesUpdatedBy: 'Roshan',
      needsTransport: true,
      pickupArea: 'Tampoi',
    });

    const recentActions = afterOverview.body.followupMonitor.recentActions as Array<{
      actorName: string;
      actionType: string;
      guestName: string;
    }>;
    expect(
      recentActions.some(
        (a) =>
          a.actorName === 'Roshan' &&
          a.actionType === 'card_wa_click' &&
          a.guestName === 'Guest Alpha'
      )
    ).toBe(true);
    expect(
      recentActions.some(
        (a) =>
          a.actorName === 'Roshan' &&
          a.actionType === 'outcome_changed' &&
          a.guestName === 'Guest Alpha'
      )
    ).toBe(true);

    // 8. Roshan sends Send Reminder and (once attended) Christmas Wishes, and Admin Monitor tracks both progress bars
    await adminAgent
      .patch(`/api/team/soul-registrations/${alphaInit.recordId}`)
      .send({ attended: true })
      .expect(200);
    await roshanAgent
      .post('/api/team/followup-action')
      .send({
        source: 'register',
        recordId: alphaInit.recordId,
        actionType: 'send_reminder_click',
        detail: 'send_reminder_transport',
      })
      .expect(200);
    await roshanAgent
      .post('/api/team/followup-action')
      .send({
        source: 'register',
        recordId: alphaInit.recordId,
        actionType: 'send_wishes_click',
        detail: 'christmas_wishes',
      })
      .expect(200);

    const campaignOverview = await adminAgent.get('/api/team/admin-overview').expect(200);
    const campaignRoshanStat = campaignOverview.body.followupMonitor.workers.find(
      (w: { name: string }) => w.name === 'Roshan'
    );
    expect(campaignRoshanStat).toMatchObject({
      name: 'Roshan',
      reminderSentCount: 1,
      wishesTargetCount: 1,
      wishesSentCount: 1,
    });
    const campaignAlpha = campaignOverview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Guest Alpha'
    );
    expect(campaignAlpha).toMatchObject({
      reminderSent: true,
      reminderSentBy: 'Roshan',
      wishesSent: true,
      wishesSentBy: 'Roshan',
    });
    const roshanCampaignOverview = await roshanAgent.get('/api/team/admin-overview').expect(200);
    const roshanAlpha = roshanCampaignOverview.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Guest Alpha'
    );
    expect(roshanAlpha).toMatchObject({
      reminderSent: true,
      wishesSent: true,
    });
  });

  it('auto-assigns all JB transport guests to Roshan and lets him arrange pickup point, timing, driver, and transport status', async () => {
    // 1. New /register guest requesting transport is auto-assigned to Roshan immediately
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Transport Rider One',
        guestPhone: '012-881 1001',
        seats: 3,
        needsTransport: true,
        pickupArea: 'Tampoi Giant',
        clientRequestId: 'tr-rider-1',
      })
      .expect(201);

    // 2. Non-transport guest assigned to Paulina who later asks Paulina for transport -> auto-assigns to Roshan!
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Transport Rider Two',
        guestPhone: '016-881 2002',
        seats: 2,
        needsTransport: false,
        clientRequestId: 'tr-rider-2',
      })
      .expect(201);

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.221')
      .send({ pin: '7788' })
      .expect(200);

    const ov1 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const paulina = ov1.body.followupTeam.find((m: { name: string }) => m.name === 'Paulina');
    const roshan = ov1.body.followupTeam.find((m: { name: string }) => m.name === 'Roshan');
    const rider1 = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Transport Rider One'
    );
    const rider2 = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Transport Rider Two'
    );

    // Rider One is NOT forced to Roshan at sign-up — can be assigned to anyone, while Roshan sees it in his Transport Queue!
    expect(rider1.assignedToMemberId).toBeNull();
    expect(roshan.name).toBe('Roshan');

    // Assign Rider Two to Paulina first
    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'register', recordId: rider2.recordId }],
        assigneeId: paulina.id,
      })
      .expect(200);

    // Paulina signs in and flags Rider Two as Needs Transport -> stays assigned to Paulina AND appears in Roshan's Transport Queue!
    const paulinaAgent = request.agent(app);
    await paulinaAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.222')
      .send({ pin: 'PL2612' })
      .expect(200);

    await paulinaAgent
      .patch(`/api/team/followup-record/register/${rider2.recordId}`)
      .send({ needsTransport: true, pickupArea: 'Skudai Taman U' })
      .expect(200);

    // 3. Roshan signs in and sees BOTH transport riders!
    const roshanAgent = request.agent(app);
    await roshanAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.223')
      .send({ pin: 'RS2612' })
      .expect(200);

    const roshanOv = await roshanAgent.get('/api/team/admin-overview').expect(200);
    const roshanNames = roshanOv.body.records.map((r: { soulName: string }) => r.soulName);
    expect(roshanNames).toContain('Transport Rider One');
    expect(roshanNames).toContain('Transport Rider Two');

    // 4. Roshan arranges pickup point, pickup timing, and driver (auto-promotes status pending -> arranged!)
    await roshanAgent
      .patch(`/api/team/followup-record/register/${rider1.recordId}`)
      .send({
        pickupArea: 'Tampoi Giant Main Entrance',
        transportPickupTime: '6:45 PM',
        transportDriver: 'Bro David · Van 1',
      })
      .expect(200);

    // 5. Admin verifies transport arrangement details & live activity log
    const ov2 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const updatedRider1 = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Transport Rider One'
    );
    expect(updatedRider1).toMatchObject({
      assignedToMemberId: null,
      needsTransport: true,
      pickupArea: 'Tampoi Giant Main Entrance',
      transportPickupTime: '6:45 PM',
      transportDriver: 'Bro David · Van 1',
      transportStatus: 'arranged',
    });

    const updatedRider2 = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Transport Rider Two'
    );
    expect(updatedRider2).toMatchObject({
      assignedToName: 'Paulina',
      needsTransport: true,
      pickupArea: 'Skudai Taman U',
    });

    // Paulina cannot edit Roshan's transport guest
    await paulinaAgent
      .patch(`/api/team/followup-record/register/${rider1.recordId}`)
      .send({ transportPickupTime: '7:00 PM' })
      .expect(403);

    // Jesse & AK CAN update pickup time, assign driver (Jesse/AK/Roshan/custom), and save remarks on JB transport riders!
    const jesseTrAgent = request.agent(app);
    await jesseTrAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.224')
      .send({ pin: 'JS2612' })
      .expect(200);
    await jesseTrAgent
      .patch(`/api/team/followup-record/register/${rider1.recordId}`)
      .send({
        transportPickupTime: '6:30 PM',
        transportDriver: 'AK',
        notes: 'Wait near main guardhouse',
      })
      .expect(200);

    const akTrAgent = request.agent(app);
    await akTrAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.225')
      .send({ pin: 'AK2612' })
      .expect(200);
    await akTrAgent
      .patch(`/api/team/followup-record/register/${rider2.recordId}`)
      .send({
        transportPickupTime: '6:45 PM',
        transportDriver: 'Jesse',
        notes: 'Wheelchair access needed',
      })
      .expect(200);

    const ov3 = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(
      ov3.body.records.find((r: { soulName: string }) => r.soulName === 'Transport Rider One')
    ).toMatchObject({
      transportPickupTime: '6:30 PM',
      transportDriver: 'AK',
      notes: 'Wait near main guardhouse',
    });
    expect(
      ov3.body.records.find((r: { soulName: string }) => r.soulName === 'Transport Rider Two')
    ).toMatchObject({
      transportPickupTime: '6:45 PM',
      transportDriver: 'Jesse',
      notes: 'Wheelchair access needed',
    });

    // Singapore records NEVER leak to Roshan, Paulina, Jesse, or regular 'member' users
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Secret SG Guest',
        guestPhone: '9888 7766',
        countryCode: '65',
        campus: 'sg',
        seats: 2,
        clientRequestId: 'sg-no-leak-1',
      })
      .expect(201);

    const roshanCheck = await roshanAgent.get('/api/team/admin-overview').expect(200);
    expect(
      roshanCheck.body.records.some((r: { campus: string }) => r.campus === 'sg')
    ).toBe(false);
    const roshanVcfCheck = await roshanAgent.get('/api/team/admin-export.vcf').expect(200);
    expect(roshanVcfCheck.text).not.toContain('Secret SG Guest');
    expect(roshanVcfCheck.text).toContain('FN:Transport Rider One - G\r\n');

    // Unassigned non-transport JB guest is NOT visible to Roshan or Paulina before assignment!
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Unassigned Regular Guest',
        guestPhone: '012-777 6655',
        seats: 2,
        needsTransport: false,
        clientRequestId: 'unassigned-jb-1',
      })
      .expect(201);

    const roshanAfterUnassigned = await roshanAgent.get('/api/team/admin-overview').expect(200);
    expect(
      roshanAfterUnassigned.body.records.some(
        (r: { soulName: string }) => r.soulName === 'Unassigned Regular Guest'
      )
    ).toBe(false);
    const paulinaAfterUnassigned = await paulinaAgent.get('/api/team/admin-overview').expect(200);
    expect(
      paulinaAfterUnassigned.body.records.some(
        (r: { soulName: string }) => r.soulName === 'Unassigned Regular Guest'
      )
    ).toBe(false);
  });

  it('allows Follow-Up Team to add/adjust seats on assigned register & arcade guests with full sync and 403 isolation', async () => {
    // 1. Create a /register guest (2 seats) and an Arcade lead (1 seat default)
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Seat Adjust Register Guest',
        guestPhone: '012-345 9901',
        seats: 2,
        clientRequestId: 'seat-adj-reg-1',
      })
      .expect(201);

    const arcadeRes = await request(app)
      .post('/api/leads')
      .send({
        name: 'Seat Adjust Arcade Guest',
        phone: '016-345 9902',
        countryCode: '60',
        gamePlayed: 'gift-rush',
        score: 25,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'seat-adj-arcade-1',
      })
      .expect(201);
    const arcadeCode = arcadeRes.body.claim.redemptionCode as string;

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.231')
      .send({ pin: '7788' })
      .expect(200);

    const ov1 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const paulina = ov1.body.followupTeam.find((m: { name: string }) => m.name === 'Paulina');
    const roshan = ov1.body.followupTeam.find((m: { name: string }) => m.name === 'Roshan');
    const regRec = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Seat Adjust Register Guest'
    );
    const arcadeRec = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Seat Adjust Arcade Guest'
    );
    expect(regRec.memberCount).toBe(2);
    expect(arcadeRec.memberCount).toBe(1);

    // Assign register guest to Paulina, arcade guest to Roshan
    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'register', recordId: regRec.recordId }],
        assigneeId: paulina.id,
      })
      .expect(200);
    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'arcade', recordId: arcadeRec.recordId }],
        assigneeId: roshan.id,
      })
      .expect(200);

    const paulinaAgent = request.agent(app);
    await paulinaAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.232')
      .send({ pin: 'PL2612' })
      .expect(200);

    const roshanAgent = request.agent(app);
    await roshanAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.233')
      .send({ pin: 'RS2612' })
      .expect(200);

    // Validation bounds: 0 and 51 rejected
    await paulinaAgent
      .patch(`/api/team/followup-record/register/${regRec.recordId}`)
      .send({ seats: 0 })
      .expect(400);
    await paulinaAgent
      .patch(`/api/team/followup-record/register/${regRec.recordId}`)
      .send({ seats: 51 })
      .expect(400);

    // 2. Paulina adds seats (2 -> 5) on her assigned /register guest
    await paulinaAgent
      .patch(`/api/team/followup-record/register/${regRec.recordId}`)
      .send({ seats: 5 })
      .expect(200);

    // 3. Roshan adds seats (1 -> 4) on his assigned Arcade guest
    await roshanAgent
      .patch(`/api/team/followup-record/arcade/${arcadeRec.recordId}`)
      .send({ seats: 4 })
      .expect(200);

    // 4. Isolation: Paulina cannot edit Roshan's arcade guest; Roshan cannot edit Paulina's non-transport guest
    await paulinaAgent
      .patch(`/api/team/followup-record/arcade/${arcadeRec.recordId}`)
      .send({ seats: 8 })
      .expect(403);
    await roshanAgent
      .patch(`/api/team/followup-record/register/${regRec.recordId}`)
      .send({ seats: 8 })
      .expect(403);

    // 5. Verify updated seat counts propagate to admin-overview, stats, monitor, /invite/:code, and activity log
    const ov2 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const updatedReg = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Seat Adjust Register Guest'
    );
    const updatedArcade = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Seat Adjust Arcade Guest'
    );
    expect(updatedReg.memberCount).toBe(5);
    expect(updatedArcade.memberCount).toBe(4);
    expect(ov2.body.stats.newGuestsTotalHeadcount).toBeGreaterThanOrEqual(9);
    expect(ov2.body.stats.jbGuestHeadcount).toBeGreaterThanOrEqual(9);

    const inviteReg = await request(app).get(`/api/public/invite/${regRec.code}`).expect(200);
    expect(inviteReg.body.invite.seats).toBe(5);
    const inviteArcade = await request(app).get(`/api/public/invite/${arcadeCode}`).expect(200);
    expect(inviteArcade.body.invite.seats).toBe(4);

    const seatLogs = ov2.body.followupMonitor.recentActions.filter(
      (a: { actionType: string }) => a.actionType === 'seats_updated'
    );
    expect(seatLogs.length).toBeGreaterThanOrEqual(2);
    expect(seatLogs.some((a: { detail: string; actorName: string }) => a.actorName === 'Paulina' && a.detail === '2 → 5 seats')).toBe(true);
    expect(seatLogs.some((a: { detail: string; actorName: string }) => a.actorName === 'Roshan' && a.detail === '1 → 4 seats')).toBe(true);
  });

  it('allows Admin to add/edit/clear Invited by after /register and skips Invited-by direct guests during follow-up auto-split', async () => {
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Anuradha Selvamany',
        guestPhone: '016-738 1907',
        seats: 3,
        invitedBy: 'Ratna Sis',
        clientRequestId: 'inv-split-1',
      })
      .expect(201);

    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'No Inviter Walkin',
        guestPhone: '012-738 1908',
        seats: 2,
        clientRequestId: 'inv-split-2',
      })
      .expect(201);

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.241')
      .send({ pin: '7788' })
      .expect(200);

    const ov1 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const anuradha = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Anuradha Selvamany'
    );
    const walkin = ov1.body.records.find(
      (r: { soulName: string }) => r.soulName === 'No Inviter Walkin'
    );
    expect(anuradha.memberName).toBe('Ratna Sis');

    // Auto-split should assign No Inviter Walkin, but SKIP Anuradha Selvamany (has Invited by!)
    await adminAgent
      .post('/api/team/followup-auto-split')
      .send({ guestsOnly: true })
      .expect(200);

    const ov2 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const anuradhaAfterSplit = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Anuradha Selvamany'
    );
    const walkinAfterSplit = ov2.body.records.find(
      (r: { soulName: string }) => r.soulName === 'No Inviter Walkin'
    );
    expect(anuradhaAfterSplit.assignedToMemberId).toBeNull();
    expect(walkinAfterSplit.assignedToMemberId).not.toBeNull();

    // Admin adds "Invited by" to No Inviter Walkin after registration
    await adminAgent
      .patch(`/api/team/followup-record/register/${walkin.recordId}`)
      .send({ invitedBy: 'Bro Kumar' })
      .expect(200);

    const ov3 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const walkinUpdated = ov3.body.records.find(
      (r: { soulName: string }) => r.soulName === 'No Inviter Walkin'
    );
    expect(walkinUpdated.memberName).toBe('Bro Kumar');
    expect(
      ov3.body.followupMonitor.recentActions.some(
        (a: { detail: string }) => a.detail === 'Invited by → Bro Kumar'
      )
    ).toBe(true);

    // Admin clears "Invited by" back to default
    await adminAgent
      .patch(`/api/team/followup-record/register/${walkin.recordId}`)
      .send({ invitedBy: '' })
      .expect(200);

    const ov4 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const walkinCleared = ov4.body.records.find(
      (r: { soulName: string }) => r.soulName === 'No Inviter Walkin'
    );
    expect(walkinCleared.memberName).toBe('Self sign-up (invitation card)');
  });

  it('supports /come JB door check-in, walk-in registration, dynamic options, seat updates, and blocks SG admin', async () => {
    // 1. Unauthenticated must get 401
    await request(app).get('/api/team/come/overview').expect(401);

    // 2. Seed a JB member, a JB arcade lead, and a Singapore guest (must NOT leak on /come)
    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Bro Thomas',
        memberPhone: '012-700 1122',
        includeSelf: true,
        memberSeats: 2,
        souls: [{ name: 'Daniel Guest', phone: '016-700 3344', seats: 3 }],
        clientRequestId: 'come-test-member-1',
      })
      .expect(201);

    await request(app)
      .post('/api/leads')
      .send({
        name: 'Mei Arcade',
        phone: '017-800 5566',
        countryCode: '60',
        gamePlayed: 'santa-dash',
        score: 50,
        targetScore: 18,
        volunteerName: 'Andrew',
        clientRequestId: 'come-test-arcade-1',
        visitorId: 'vis-come-1',
      })
      .expect(201);

    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'SG Secret Guest',
        guestPhone: '9123 8899',
        seats: 2,
        campus: 'sg',
        clientRequestId: 'come-test-sg-1',
      })
      .expect(201);

    // 3. sg_admin must be blocked with 403
    const prevSgPin = process.env.SG_ADMIN_PIN;
    process.env.SG_ADMIN_PIN = 'SGCOME99';
    try {
      const sgAgent = request.agent(app);
      await sgAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.241')
        .send({ pin: 'SGCOME99' })
        .expect(200);
      await sgAgent.get('/api/team/come/overview').expect(403);
      await sgAgent
        .post('/api/team/come/walkin')
        .send({ name: 'Blocked Walkin', phone: '012-111 2233', seats: 1 })
        .expect(403);
    } finally {
      if (prevSgPin === undefined) delete process.env.SG_ADMIN_PIN;
      else process.env.SG_ADMIN_PIN = prevSgPin;
    }

    // 4. Admin / JB crew loads /come overview — zero SG data leaked
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.242')
      .send({ pin: '7788' })
      .expect(200);

    const ov1 = await adminAgent.get('/api/team/come/overview').expect(200);
    expect(ov1.body.records.some((r: { name: string }) => r.name === 'SG Secret Guest')).toBe(false);
    expect(ov1.body.locations).toContain('Mount Austin');
    expect(ov1.body.inviters).toContain('Bro Thomas');
    expect(ov1.body.stats.checkedInSeats).toBe(0);
    expect(ov1.body.stats.totalReservedSeats).toBe(6); // 2 + 3 + 1

    // 5. Register a fast walk-in guest (auto check-in ON)
    const walkinRes = await adminAgent
      .post('/api/team/come/walkin')
      .send({
        name: 'Priya Walkin',
        phone: '016-555 7788',
        seats: 4,
        location: 'Impian Emas',
        invitedBy: 'Bro Thomas',
        notes: 'Brought 3 kids',
        category: 'family_kids',
        attended: true,
      })
      .expect(201);

    expect(walkinRes.body.created).toBe(true);
    expect(walkinRes.body.record).toMatchObject({
      name: 'Priya Walkin',
      seats: 4,
      location: 'Impian Emas',
      invitedBy: 'Bro Thomas',
      notes: 'Brought 3 kids',
      category: 'newcomer,family_kids',
      attended: true,
      isWalkIn: true,
    });
    expect(walkinRes.body.overview.stats.checkedInSeats).toBe(4);
    expect(walkinRes.body.overview.stats.walkInsInSeats).toBe(4);
    expect(walkinRes.body.overview.stats.taggedRecords).toBe(1);
    const broThomas = ov1.body.records.find((r: { name: string }) => r.name === 'Bro Thomas');
    expect(broThomas.category).toBe('church_member_tag');

    // 6. Check in & update seats/location/notes on an existing register record
    const daniel = ov1.body.records.find((r: { name: string }) => r.name === 'Daniel Guest');
    const patchReg = await adminAgent
      .patch(`/api/team/come/register/${daniel.recordId}`)
      .send({
        attended: true,
        seats: 5,
        location: 'Tasek Central',
        notes: 'Front row',
        category: 'single_parent,kids',
      })
      .expect(200);

    expect(patchReg.body.record).toMatchObject({
      attended: true,
      seats: 5,
      location: 'Tasek Central',
      notes: 'Front row',
      category: 'newcomer,single_parent,kids',
      checkedInBy: 'Team Admin',
    });
    expect(patchReg.body.overview.stats.checkedInSeats).toBe(9); // 4 + 5
    expect(patchReg.body.overview.stats.taggedRecords).toBe(2);

    // 7. Check in & update seats on an arcade lead
    const mei = ov1.body.records.find((r: { name: string }) => r.name === 'Mei Arcade');
    const patchArc = await adminAgent
      .patch(`/api/team/come/arcade/${mei.recordId}`)
      .send({ attended: true, seats: 2, location: 'Bukit Indah', invitedBy: 'Bro Thomas', category: 'youth' })
      .expect(200);

    expect(patchArc.body.record).toMatchObject({
      attended: true,
      seats: 2,
      location: 'Bukit Indah',
      invitedBy: 'Bro Thomas',
      category: 'newcomer,youth',
    });
    expect(patchArc.body.overview.stats.checkedInSeats).toBe(11); // 4 + 5 + 2
    expect(patchArc.body.overview.stats.taggedRecords).toBe(3);
  });

  it('auto-assigns unattended-free JB New Comers who attended Christmas to Doro (DR2612), while sparing assigned, Church Member, Visitor & SG records', async () => {
    // 1. Seed 4 JB records + 1 SG guest + 1 Church Member + 1 Arcade lead
    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Newcomer Unassigned',
        guestPhone: '012-301 0001',
        seats: 2,
        clientRequestId: 'doro-auto-1',
      })
      .expect(201);

    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Newcomer Assigned Paulina',
        guestPhone: '012-301 0002',
        seats: 1,
        clientRequestId: 'doro-auto-2',
      })
      .expect(201);

    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'Visitor Tagged',
        guestPhone: '012-301 0003',
        seats: 1,
        clientRequestId: 'doro-auto-3',
      })
      .expect(201);

    await request(app)
      .post('/api/public/guest-signup')
      .send({
        guestName: 'SG Guest Attended',
        guestPhone: '9123 0004',
        countryCode: '65',
        campus: 'sg',
        seats: 1,
        clientRequestId: 'doro-auto-sg',
      })
      .expect(201);

    await request(app)
      .post('/api/public/member-reserve')
      .send({
        memberName: 'Bro Member Checkin',
        memberPhone: '012-301 0005',
        churchZone: 'Tampoi',
        attendSelf: true,
        selfSeats: 1,
        souls: [],
        clientRequestId: 'doro-auto-mem',
      })
      .expect(201);

    await request(app)
      .post('/api/leads')
      .send({
        clientRequestId: 'doro-auto-arc',
        gamePlayed: 'gift-breaker',
        score: 80,
        targetScore: 15,
        name: 'Arcade Newcomer',
        phone: '016-301 0006',
        countryCode: '60',
        volunteerName: 'Andrew',
        visitorId: 'vis-doro-arc',
      })
      .expect(201);

    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.240')
      .send({ pin: '7788' })
      .expect(200);

    const ov0 = await adminAgent.get('/api/team/admin-overview').expect(200);
    const paulina = ov0.body.followupTeam.find((m: { name: string }) => m.name === 'Paulina')!;
    const assignedRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Newcomer Assigned Paulina'
    )!;
    const newcomerRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Newcomer Unassigned'
    )!;
    const visitorRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Visitor Tagged'
    )!;
    const memberRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Bro Member Checkin'
    )!;
    const sgRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'SG Guest Attended'
    )!;
    const arcRec = ov0.body.records.find(
      (r: { soulName: string }) => r.soulName === 'Arcade Newcomer'
    )!;

    await adminAgent
      .post('/api/team/followup-assign')
      .send({
        records: [{ source: 'register', recordId: assignedRec.recordId }],
        assigneeId: paulina.id,
      })
      .expect(200);

    // 2. Check in everyone as attended
    await adminAgent
      .patch(`/api/team/come/register/${newcomerRec.recordId}`)
      .send({ attended: true })
      .expect(200);

    await adminAgent
      .patch(`/api/team/come/register/${assignedRec.recordId}`)
      .send({ attended: true })
      .expect(200);

    await adminAgent
      .patch(`/api/team/come/register/${visitorRec.recordId}`)
      .send({ attended: true, category: 'visitor' })
      .expect(200);

    await adminAgent
      .patch(`/api/team/come/register/${memberRec.recordId}`)
      .send({ attended: true })
      .expect(200);

    await adminAgent
      .patch(`/api/team/soul-registrations/${sgRec.recordId}`)
      .send({ attended: true })
      .expect(200);

    await adminAgent
      .patch(`/api/team/leads/${arcRec.recordId}`)
      .send({ attended: true })
      .expect(200);

    // Also add a live walk-in newcomer on /come
    const walkinRes = await adminAgent
      .post('/api/team/come/walkin')
      .send({
        name: 'Walkin For Doro',
        phone: '019-301 0007',
        seats: 2,
        category: 'newcomer,young_adult',
        attended: true,
      })
      .expect(201);
    expect(walkinRes.body.record.assignedToName).toBe('Doro');

    // 3. Doro logs in and ONLY sees the unassigned attended JB New Comers!
    const doroAgent = request.agent(app);
    const doroLogin = await doroAgent
      .post('/api/team/login')
      .set('X-Forwarded-For', '203.0.113.241')
      .send({ pin: 'DR2612' })
      .expect(200);
    expect(doroLogin.body.user).toMatchObject({ name: 'Doro', role: 'followup' });

    const doroOv = await doroAgent.get('/api/team/admin-overview').expect(200);
    const doroNames = doroOv.body.records.map((r: { soulName: string }) => r.soulName);
    expect(doroNames).toContain('Newcomer Unassigned');
    expect(doroNames).toContain('Arcade Newcomer');
    expect(doroNames).toContain('Walkin For Doro');
    expect(doroNames).not.toContain('Newcomer Assigned Paulina');
    expect(doroNames).not.toContain('Visitor Tagged');
    expect(doroNames).not.toContain('Bro Member Checkin');
    expect(doroNames).not.toContain('SG Guest Attended');

    // Paulina kept hers
    const finalOv = await adminAgent.get('/api/team/admin-overview').expect(200);
    expect(
      finalOv.body.records.find(
        (r: { soulName: string }) => r.soulName === 'Newcomer Assigned Paulina'
      )?.assignedToName
    ).toBe('Paulina');
  });

  it('runs isolated Christmas @ Shane Home arcade (/shanechristmas, /shanechristmaspresent, /shanechristmasadmin) completely excluded from Dec 24 admin & leaderboards', async () => {
    let fakeNow = Date.parse('2026-12-24T12:00:00.000Z');
    const shaneCreated = createApp(':memory:', { now: () => fakeNow });
    const shaneApp = shaneCreated.app;
    try {
      // 1. Cannot start a Shane run without entering Name & Phone first
      await request(shaneApp)
        .post('/api/shane/runs/start')
        .send({ gameId: 'candy-match', playerToken: 'non-existent-token-123' })
        .expect(401);

      // 2. Register two party guests (MY & SG phones)
      const regA = await request(shaneApp)
        .post('/api/shane/register')
        .send({ name: 'Alice ShaneParty', phone: '012-888 1001' })
        .expect(201);
      expect(regA.body.created).toBe(true);
      const tokenA = regA.body.player.playerToken as string;

      const regB = await request(shaneApp)
        .post('/api/shane/register')
        .send({ name: 'Benjamin ShaneParty', phone: '8123 4567' })
        .expect(201);
      const tokenB = regB.body.player.playerToken as string;

      // Resuming with same normalized phone does NOT create duplicate
      const resumeA = await request(shaneApp)
        .post('/api/shane/register')
        .send({ name: 'Alice ShaneParty', phone: '+60128881001' })
        .expect(200);
      expect(resumeA.body.created).toBe(false);
      expect(resumeA.body.player.playerToken).toBe(tokenA);

      // 3. Play runs under Shane Home Christmas (advance simulated clock by 12s for plausibility)
      const startA1 = await request(shaneApp)
        .post('/api/shane/runs/start')
        .send({ gameId: 'candy-match', playerToken: tokenA })
        .expect(201);
      fakeNow += 12_000;
      const finA1 = await request(shaneApp)
        .post(`/api/shane/runs/${startA1.body.runId}/finish`)
        .send({ playerToken: tokenA, score: 42, endReason: 'moves' })
        .expect(200);
      expect(finA1.body).toMatchObject({ status: 'verified', score: 42, rank: 1, isPersonalBest: true });
      expect(finA1.body.player.totalBestScore).toBe(42);

      const startB1 = await request(shaneApp)
        .post('/api/shane/runs/start')
        .send({ gameId: 'candy-match', playerToken: tokenB })
        .expect(201);
      fakeNow += 12_000;
      const finB1 = await request(shaneApp)
        .post(`/api/shane/runs/${startB1.body.runId}/finish`)
        .send({ playerToken: tokenB, score: 65, endReason: 'moves' })
        .expect(200);
      expect(finB1.body.rank).toBe(1);

      // 4. TV Present endpoint shows live rankings & QR link cleanly with masked public display names & NO phones
      const tvRes = await request(shaneApp).get('/api/shane/present').expect(200);
      expect(tvRes.body.totalPlayers).toBe(2);
      expect(tvRes.body.totalRuns).toBe(2);
      expect(tvRes.body.shaneUrl).toMatch(/\/shanechristmas$/);
      expect(tvRes.body.overallTop[0]).toMatchObject({
        rank: 1,
        name: 'Benjamin S.',
        totalBestScore: 65,
      });
      expect(JSON.stringify(tvRes.body)).not.toContain('60128881001');
      expect(JSON.stringify(tvRes.body)).not.toContain('6581234567');

      // 5. Strict Dec 24 Isolation — NEVER leaks into church admin, crown, /come, or church leaderboard!
      const adminAgent = request.agent(shaneApp);
      await adminAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.242')
        .send({ pin: '7788' })
        .expect(200);

      const churchAdminOv = await adminAgent.get('/api/team/admin-overview').expect(200);
      expect(
        churchAdminOv.body.records.some((r: { soulName: string }) =>
          r.soulName.includes('ShaneParty')
        )
      ).toBe(false);
      const churchVcf = await adminAgent.get('/api/team/admin-export.vcf').expect(200);
      expect(churchVcf.text).not.toContain('ShaneParty');
      const churchBoards = await request(shaneApp).get('/api/leaderboard').expect(200);
      expect(JSON.stringify(churchBoards.body)).not.toContain('Alice');
      expect(JSON.stringify(churchBoards.body)).not.toContain('Benjamin');
      const crownRes = await request(shaneApp).get('/api/public/crown-status').expect(200);
      expect(crownRes.body.totalProgressSouls).toBe(0);

      // 6. Follow-up users (Roshan) are blocked (403) from /api/shane/admin/*
      const roshanAgent = request.agent(shaneApp);
      await roshanAgent
        .post('/api/team/login')
        .set('X-Forwarded-For', '203.0.113.243')
        .send({ pin: 'RS2612' })
        .expect(200);
      await roshanAgent.get('/api/shane/admin/overview').expect(403);
      await roshanAgent.get('/api/shane/admin/export.csv').expect(403);

      // 7. Full Admin manages Shane guests, exports CSV & iPhone .vcf, and resets scores cleanly
      const shaneOv = await adminAgent.get('/api/shane/admin/overview').expect(200);
      expect(shaneOv.body.players).toHaveLength(2);
      expect(shaneOv.body.stats.topPlayerName).toBe('Benjamin ShaneParty');

      await adminAgent
        .patch(`/api/shane/admin/players/${regA.body.player.id}`)
        .send({ notes: 'Brought fruitcake!' })
        .expect(200);

      const shaneCsv = await adminAgent.get('/api/shane/admin/export.csv').expect(200);
      expect(shaneCsv.text).toContain('Alice ShaneParty');
      expect(shaneCsv.text).toContain('+60128881001');
      expect(shaneCsv.text).toContain('Brought fruitcake!');

      const shaneVcf = await adminAgent.get('/api/shane/admin/export.vcf').expect(200);
      expect(shaneVcf.text).toContain('FN:Alice ShaneParty - Shane Xmas\r\n');
      expect(shaneVcf.text).toContain('TEL;TYPE=CELL:+60128881001\r\n');

      await adminAgent
        .post('/api/shane/admin/reset')
        .send({ mode: 'scores_only' })
        .expect(200);
      const afterScoreReset = await adminAgent.get('/api/shane/admin/overview').expect(200);
      expect(afterScoreReset.body.players).toHaveLength(2);
      expect(afterScoreReset.body.stats.totalRuns).toBe(0);
    } finally {
      shaneCreated.db.close();
    }
  });
});



