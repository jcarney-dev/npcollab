# Mobile and accessibility audit

Run on 12 December 2026 against the local dev server (dev database), signed in as the admin account with a locally signed session token. No email was sent and no rows were written. The audit browser made only GET requests; every other request was blocked, and the page-view beacon was stubbed out in the browser. One exception: a first, partial crawl was stopped once it showed that `navigator.sendBeacon` gets past Playwright's request blocking. It had sent 44 page-view beacons to `/api/track/pageview`, all rejected as too short (under 2 seconds). A check of `page_views` confirmed that no rows were written. All the figures below come from later runs, with the beacon stubbed.

## Method

- Headless Chrome (Playwright), at 375px wide (mobile emulation with touch) and 1280px wide.
- 231 pages at each width, 462 page loads in all, every one returning 200: every page under `app/(main)`, `/admin`, `/login`, `/request-access`, `/auth/verify` (no token), and one example of each dynamic route that had data (a CPD entry edit page, a level 1, 2 and 3 procedure, and the DOPS and Mini-CEX forms).
- Checks on every page:
  - horizontal overflow (`scrollWidth` wider than the viewport)
  - visible text under 12px
  - tap targets under 44px (375px only)
  - images without `alt`
  - form controls without a label
  - buttons and links without an accessible name
  - text contrast against WCAG AA (4.5:1, or 3:1 for large text)
  - heading order
  - a visible focus indicator on the first 40 Tab stops (1280px)
- Tap targets: links inside running text are left out, as WCAG allows. The 44px figure is the AAA level (2.5.5). The AA level (2.5.8) is 24px, and targets under 24px are marked as such below.
- The run was repeated after the fixes, and both sets of figures are given.

### Not audited

- `/community/news/[id]` and `/mentoring/[id]`: no news items or mentor profiles in dev.
- `/record/cases/[id]/edit` and `/record/practice/[id]/edit`: the admin account has no entries, and none were created for the audit. These pages use the same form components as `/record/cases/new` and `/record/practice/new`, which were audited.
- `/streams/mentor-review/[token]`: needs a live review token. Its form (`components/MentorReviewClient.tsx`) had the same unlinked labels as the other forms and was fixed in the same way, but was not loaded in the browser.
- Interactive states: menus opened, quiz answers, form error messages. The run only loaded pages.

## Summary

| Check | Before | After |
|---|---|---|
| Horizontal overflow at 375px or 1280px | none | none |
| Missing alt text | none | none |
| Buttons and links without a name | none | none |
| Missing focus indicator (9,023 Tab stops checked) | none | none |
| Unlabelled form controls | 10 pages | 1 control (admin, mobile tab select) |
| Contrast failures (distinct text elements across both widths, excluding emoji) | 2,866 | 1,026 (all but 10 are the brand gold) |
| Text under 12px (distinct elements) | 25 | 16 |
| Tap targets under 44px at 375px | 5,160 instances | 4,297 |
| Tap targets under 24px at 375px | 2,047 instances | 2,047 (not changed, see below) |
| Pages with heading-order problems | 130 of 231 | 130 of 231 (not changed, see below) |

## Fixed

All changes are small CSS or markup changes. No wording was changed.

1. **Invisible page subtitles on the Streams and Passport pages.** The subtitle under the heading had an inline `color: rgba(255,255,255,0.75)` left over from a dark header, on a light background (contrast 1.05:1, effectively invisible). The inline colour was removed, so the subtitle uses the normal `.page-header p` colour (`--text-muted`, 6.0:1). Affects `/streams`, `/streams/emergency` and every page under it (11 files), and `/passport` (`components/PassportClient.tsx`).
2. **Form labels not linked to their fields.** Each form already had visible labels, but they weren't tied to the controls, so screen readers announced the fields without a name and tapping a label didn't focus its field. Added matching `htmlFor` and `id` to:
   - Submit a course (`SubmitCourseForm.tsx`)
   - Submit news (`community/news/submit/page.tsx`)
   - Contact (`components/ContactForm.tsx`)
   - Edit profile (`profile/edit/page.tsx`)
   - Request access (`RequestAccessForm.tsx`)
   - The DOPS and Mini-CEX forms (`components/AssessmentFormClient.tsx`)
   - The mentor review form (`components/MentorReviewClient.tsx`)
3. **Scope of practice generator labels.** Its shared `Field` helper now gives the label's control an id with `useId` and links the label to it. This happens only when the child is a single native `input`, `select` or `textarea` without an id of its own; anything else renders as before.
4. **CPD dashboard date filter.** The two date inputs had no label. They now take their name from the existing visible text with `aria-labelledby`: "Filter by date:" for the first, and "Filter by date: to" for the second.
5. **Sidebar contrast.** These were white at 30–45% opacity on navy (2.7:1 to 4.5:1). All are now 55% (6.1:1):
   - the section labels (MY ACCOUNT, STREAMS and so on)
   - the tagline
   - Log Out
   - "Share NPCollab with a colleague"
6. **Text under 12px in the shared layout**, raised to 12px (0.75rem):
   - sidebar section labels (10.4px)
   - sidebar tagline (11.5px)
   - the gold eyebrow label above page headings, `.label` (11.5px, on 212 pages)
   - the top-bar pills (11.5px)
   - the mobile tab-bar labels (10.9px)
   - the "Share NPCollab" link (11px)

   Checked by screenshot at 375px and 1280px: the five tab-bar labels still fit on one line.
7. **Tap targets on phones.** Under 768px, these controls are now at least 44px tall:
   - module tabs (`.tab-btn`, 42px, on 155 pages)
   - quiz Previous/Next buttons (`.btn-quiz-nav`, 38px)
   - small Record buttons (`.btn-record--small`, 36px)
   - `.form-field` inputs and selects (37–39px)

   The Record "CV" tab (36px wide) is now at least 44px wide. All of this is in one block at the end of `app/globals.css`.

## Not fixed

### Needs a design decision

- **Gold text on light backgrounds.** `--gold` (#C9A84C) used as text on white, off-white or `--gold-pale` measures 2.07–2.29:1. AA needs 4.5:1. It appears on almost every page:
  - the eyebrow label above every page heading
  - footer links (NMBA, AHPRA and so on)
  - resource links in modules
  - "View →" links
  - `.item-label`
  - "Enter it here" on the login page

  Fixing it means a darker gold for text on light backgrounds, which is a brand colour change. Candidates measured:
  - #8A6D1F: 4.9:1 on white, 4.6:1 on off-white, 4.4:1 on gold-pale
  - #7D6318: 5.7:1 on white, 5.4:1 on off-white, 5.2:1 on gold-pale

  Gold on navy is fine (7.8:1) and should stay as it is.
- **Heading order** (130 pages). Module and content pages jump levels, for example:
  - h1 straight to h3 or h4 for callout boxes ("RED FLAGS…", "COMING SOON", "Your Details")
  - h2 to h4 inside cards
  - SOAP, quiz and resource pages, where the first heading after the h1 is an h3

  Fixing it means changing heading tags in content files and shared module templates, and the h3/h4 styles would then need restyling to keep the same look. That's a larger change than this audit allowed.
- **No h1** on `/admin` (the page starts at h2 section titles) and `/auth/verify` (the card title is an h2). Promoting either heading changes its styling, and `/auth/verify` is part of login, so both were left alone.
- **Small text that is part of a component design**, all inline styles in the page files:
  - dashboard badges and labels (9–11px: "Featured", module names, "Module completion")
  - the profile edit hints (11px)
  - the sidebar user's specialty line (11px)
  - the sidebar group arrow (10px)
  - admin table headers and badges (11px)
  - `.cpd-badge`, `.tag-coming` and `.coming-soon-tag` (10.9–11.5px)
  - `.a-label` on Analytics
- **Other contrast:**
  - the amber step number on `/streams/emergency` (white on #D97706, 3.2:1)
  - "Mini CEX — Coming Soon" grey on grey (2.1:1), a disabled-looking label
  - the dark dashboard card's small labels (white at 35–45%, 3.2–4.5:1)

### Tap targets left as they are

- **Under 24px (AA):**
  - the top-bar breadcrumb link (60×16)
  - the inline footer links (about 37×15)
  - "Enter it here" on the login page (76×16)
  - the CPD dashboard "Download" link (76×20)
  - the admin "View site →" link (72×22)

  The footer and login links sit inside a line of text. The breadcrumb would need padding in the top bar. All change layout slightly, so they were left for a design pass.
- **Checkboxes at 22×22** on the Record CPD, case and CV forms. Each has a linked label that extends the tap area, so they pass in practice.
- **Near-misses:**
  - account avatar 38×38
  - sidebar items 36–42px
  - inline-styled form fields (course, news, request access, contact: 36–39px)
  - podcast sign-up
  - "Send Message"
  - Support buttons

  Most are inline styles set page by page. The avatar and the sidebar would change the shell's layout.

### Missing label (one control)

- `/admin` at mobile width: the section dropdown (`.admin-tabs-mobile select`) has no visible label to link to. Giving it a name means adding new wording (for example `aria-label="Admin section"`), so it was left for Jason to word.

## Notes

- Focus: no Tab stop lacked a visible focus indicator. Most controls rely on Chrome's default focus ring, which is faint on the navy sidebar and tab bar. Only the account avatar, space pills and tab-bar items have their own `:focus-visible` style. A shared `:focus-visible` outline in a colour that shows on both navy and white would be worth adding in a later design pass.
- `/request-access` and `/profile/edit` are member-facing forms, and `/request-access` sits on the sign-up path. Their changes are only `htmlFor` and `id` attributes, but look at the preview before shipping.
