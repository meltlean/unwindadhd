# Unwind ADHD — final release checklist

**Source of truth:** the `final-launch/experience-first` review branch and its single draft pull request targeting `main`. It incorporates the Concept 05 brand refresh and the earlier full-release safeguards; the old review branches are historical and should not be merged separately. The CMS currently writes to `main`. Do not use it to edit this review branch. Make final changes to this branch until consolidation, or reconcile new main commits before merging.

## Experience and visual QA

- [x] Short, action-first homepage with a guided choice panel, four category colors, one free featured recording, compact kit and library previews with the approved branded package mockups.
- [x] Six choices start without an account; the decision flow narrows options to one; typed guide input remains in page memory and is discarded on leaving.
- [x] Category routes, legacy tools, My space, free sessions, focus playlists, and dedicated product routes preserved; branded package mockups on the homepage and dedicated product pages, with digital-only captions.
- [x] Mobile navigation and keyboard focus behavior implemented; timer controls start, pause, resume, stop or rest without autoplay.
- [ ] Inspect a deployment preview on laptop and phone: confirm all six choices, especially decision maker, and timer completion; verify keyboard operation, both restored package graphics, and readable layout.
- [ ] Play all four free recordings and nine one-minute previews from the preview; verify transcripts and imagery.

## Offers and fulfillment (do not bypass readiness checks)

- [ ] Record and approve all five actual Reset Kit audios. Confirm delivery mechanism and a real test submission to the Netlify `reset-kit` form results in an email containing working access to all five. Marketing updates must remain opt-in. Then set `kit_delivery_ready` to true in `content/settings.json`.
- [ ] Finish all nine paid audio tracks, confirm redistribution rights and the actual one-time $29 price, configure a secure payment/fulfillment provider and test purchase, receipt, access to all nine full files, and refund workflow. Only then add its HTTPS `checkout_url` and set `library_fulfillment_ready` to true.
- [ ] Set the confirmed working support email. Replace any legal policy placeholders and ensure privacy, terms and refund language matches actual operations. Confirm digital-product tax and legal requirements separately.
- [ ] Analytics is currently unconfigured. If desired, review Google Analytics enhanced measurement and disable collection of URL fragment, sensitive form fields, session choices and titles; keep analytics and optional scripts consent-based and avoid any health-related data collection.
- [ ] Verify official launch copy and promotional materials accurately describe available items. The home design is release-oriented, not a countdown; draft transaction buttons remain disabled until verified fulfillment. These notes disappear when readiness is enabled.

## Consolidate, deploy, and check

- [ ] In Netlify, confirm the production deploy source is GitHub `meltlean/unwindadhd`, branch `main`. Confirm domain and DNS, and enable Netlify form detection if needed. Do not change DNS for this redesign.
- [ ] Once all preceding checks pass, mark final draft PR ready and merge it into `main` after checking for conflicts. Verify the Netlify production deployment is the resulting main commit. CMS configuration already targets main, so subsequent editor updates should deploy from the same source.
- [ ] Test UnwindADHD.com on desktop and phone and test real form/payment/end-to-end delivery again. Only then start promotion. Do not merge older PRs separately.

The site is not a medical treatment. Prioritize calm, choice and actual functionality over adding more features before release.
