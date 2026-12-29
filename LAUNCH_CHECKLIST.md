# Unwind ADHD — final release checklist

**Source of truth:** the `final-launch/experience-first` review branch and its single draft pull request targeting `main`. It incorporates the Concept 05 brand refresh and the earlier full-release safeguards; the old review branches are historical and should not be merged separately. The CMS currently writes to `main`. Do not use it to edit this review branch. Make final changes to this branch until consolidation, or reconcile new main commits before merging.

## Experience and visual QA

- [x] Short, action-first homepage with a guided choice panel, four category colors, one free featured recording, compact kit and library previews with the approved branded package mockups.
- [x] Six choices start without an account; the decision flow narrows options to one; typed guide input remains in page memory and is discarded on leaving.
- [x] Category routes, legacy tools, My space, free sessions, focus playlists, and dedicated product routes preserved; branded package mockups on the homepage and dedicated product pages, with digital-only captions.
- [x] Mobile navigation and keyboard focus behavior implemented; timer controls start, pause, resume, stop or rest without autoplay.
- [ ] Inspect a deployment preview on laptop and phone: confirm all six choices, especially decision maker, and timer completion; verify keyboard operation, both restored package graphics, and readable layout.
- [ ] Play all four free recordings, all 21 guided previews (9 one-minute, 12 thirty-second) and the seven 30-second soundscape previews from the preview; verify transcripts and imagery.

## Offers and fulfillment (do not bypass readiness checks)

- [x] All five Reset Kit recordings supplied; web playback versions normalized, encoded and fully decoded without errors. Actual durations are reflected on the website. Added `reset-kit.html` with all five players and individual downloads; confirmation page links directly to it.
- [ ] Listen through the five finished recordings for content approval and test the deployed audio files on desktop and mobile. Configure email automation to send the access page URL (see RESET_KIT_DELIVERY.md). Confirm a real test submission to the Netlify `reset-kit` form receives the email. Marketing updates must remain opt-in. Then set `kit_delivery_ready` to true in `content/settings.json`.
- [x] Twelve new targeted guided recordings supplied, leveled and decoded without error; 12 public previews prepared (cut to about 30 seconds each on Lisa's 2026-12-24 decision). Private full audio fulfillment ZIP saved separately from the website. Website review catalog has 21 guided sessions, with four category filters. The 19 preview excerpts were committed to the review branch for UW-001.
- [x] Seven original synthesized soundscapes (106 minutes) produced, with 30-second previews, and five printer-friendly practical PDFs designed and checked. All full paid files are in private delivery packages only. The 33-resource mockup and catalog have been refreshed.
- [x] Content approval and redistribution rights for the 12 new full recordings, all seven soundscapes, the original nine paid full tracks and all five printables confirmed by Lisa (2026-12-24).
- [ ] Make every full paid file available through secure private delivery, and keep the site on review until actual assets and fulfillment are verified.
- [ ] Membership only (D-26, 2026-12-28): one membership at $9 a month or $79 a year, same access. The $29 one-time collection is shelved and the $299 lifetime offer is retired; neither is for sale. Earlier customers keep what they bought. Checkout stays off until the sandbox tests pass and Lisa approves launch.
- [x] One membership page with yearly and monthly billing; both buttons disabled. Free tools and the free Reset Kit remain available.
- [ ] Confirm cancellation steps, refund handling (approved windows: 14 days from first payment, 7 days from a renewal) and tax treatment.
- [ ] Integrate hosted Stripe Checkout with secure server-side order creation, webhook verification, payment status checks and subscription renewals/cancellations, all giving the same member access. Test both billing periods before enabling the readiness flags; no short-lived Checkout Session URL should be stored in site settings.
- [x] Reconcile the saved 33-resource review update with this pricing change (UW-001). The review catalog now lists 21 guided sessions, 7 soundscapes and 5 printables with public previews only; marketing artwork and all paid buttons are for the pending release, not a production availability claim.
- [ ] Set the confirmed working support email. Replace any legal policy placeholders and ensure privacy, terms and refund language matches actual operations. Confirm digital-product tax and legal requirements separately.
- [ ] Analytics is currently unconfigured. If desired, review Google Analytics enhanced measurement and disable collection of URL fragment, sensitive form fields, session choices and titles; keep analytics and optional scripts consent-based and avoid any health-related data collection.
- [ ] Verify official launch copy and promotional materials accurately describe available items. The home design is release-oriented, not a countdown; draft transaction buttons remain disabled until verified fulfillment. These notes disappear when readiness is enabled.

## Consolidate, deploy, and check

- [ ] In Netlify, confirm the production deploy source is GitHub `meltlean/unwindadhd`, branch `main`. Confirm domain and DNS, and enable Netlify form detection if needed. Do not change DNS for this redesign.
- [ ] Once all preceding checks pass, mark final draft PR ready and merge it into `main` after checking for conflicts. Verify the Netlify production deployment is the resulting main commit. CMS configuration already targets main, so subsequent editor updates should deploy from the same source.
- [ ] Test UnwindADHD.com on desktop and phone and test real form/payment/end-to-end delivery again. Only then start promotion. Do not merge older PRs separately.

The site is not a medical treatment. Prioritize calm, choice and actual functionality over adding more features before release.

## Midnight garden first draft (UW-008, branch `garden/midnight-first-draft`)
- [ ] Lisa reviews the homepage, garden welcome, little break and ending on desktop and phone.
- [ ] Lisa approves the welcome voice and water by ear (headphones and phone speaker). Current files are review versions.
- [ ] Add a transcript of the spoken welcome from the final script.
- [ ] Test on a real iPhone and Android phone, including sound with the silent switch on and off.
- [ ] Decide whether the older plum pages (Explore, Library, tools) should take on the garden look.

## Free first listening experience (UW-010, review draft)

- [x] Voice and Bamboo Water Fountain files in `audio/free/` match the hashes Lisa approved on 2026-12-26 (135.64 s). They replace the earlier 138.2 s file.
- [ ] Member recordings (I Can’t Make Myself Start with Gentle River, I Don’t Have Anything Left Today with Gentle Evening Rain) stay out of this repository. They live in Netlify private storage and play only through `/api/member/audio`, which checks the membership on every request.

## Member access (UW-003)
- [ ] Netlify Identity: turn it on (dashboard only). During testing, autoconfirm may be on. Before launch, keep autoconfirm OFF so every member confirms their email, check that emailed links open the live site and finish there, and add password reset.
- [ ] Roles: `member` listens, `owner` also stores recordings. A new sign-in has no role and hears nothing. Only the owner, and later a verified Stripe payment (UW-004), may add `member`.
- [ ] Update the privacy policy for member sign-ins (email, password handled by Netlify Identity, two sign-in cookies) before launch.
- [x] Plays in full in the garden with no account, email or payment. The short welcome is optional.
- [x] I Can’t Make Myself Start: 30-second preview only.
- [ ] Lisa reviews the changed flow on her iPhone.
- [ ] Transcript for Everything Feels Like Too Much (none supplied).
- [ ] Confirm the 33-resource and 21-audio counts against deliverable files. Three full masters are unresolved.
- [ ] Secure member access before any member recording is delivered (UW-003, UW-004).

## Search engines (check at launch)

- [ ] Test links are for reviewers only. Never send customers to a `netlify.app` address.
- [ ] Before going live, decide with Lisa whether search engines should list the site. unwindadhd.com currently allows it (`robots.txt` and `sitemap.xml`).
- [ ] If a temporary block is ever added to unwindadhd.com, remove it at launch and confirm the live page has no `noindex`.
- [ ] Practice checkout (UW-004, 2026-12-29): built for review previews only. It needs two Netlify settings for Deploy Previews, `STRIPE_SANDBOX_KEY` and `STRIPE_SANDBOX_WEBHOOK_SECRET`. Live keys are refused and the live site can't use it. Real sandbox purchase, cancellation, renewal and refund tests are still to do.
