# Reset Kit delivery

The audio recordings are included on this release branch, using browser-friendly AAC-LC in M4A containers with volume normalized for consistent playback. The source originals are untouched. The five audio assets total approximately 3.9 MB.

## Delivery page

After the production release, use this URL in the delivery email:
https://unwindadhd.com/reset-kit.html

The page includes all five players and individual download links. It does not autoplay; playing a recording pauses another. It is marked noindex and omitted from ordinary navigation (link-access, not a secure paywall); this is a free lead magnet.

The existing Netlify reset-kit form posts to thanks.html, which now provides immediate access to the same kit page. The form and marketing consent remain unchanged; email delivery readiness remains false pending an actual end-to-end delivery test.

## Delivery email draft

Subject: Your free Unwind ADHD Reset Kit

Hi [first name],

Your Reset Kit is here. Five short audio resets for mornings, task switching, scrolling, difficult conversations and bedtime.

Open your kit: https://unwindadhd.com/reset-kit.html

Listen in any order, download what you need, or bookmark the page. No pressure to do everything.

Less overwhelm. More momentum.

Lisa
Unwind ADHD

## Before activation

1. Set up a verified sender and an email automation that triggers on the Netlify reset-kit form submission. This one-time transactional email is for kit delivery; do not add recipients to marketing unless they explicitly opt in.
2. Confirm the deployed access page opens and each file plays/downloads on desktop and phone.
3. Test a form submission to a real inbox: verify sender, access link, actual receipt and separate marketing consent. Confirm the thank-you page provides access.
4. Set kit_delivery_ready to true only after those checks pass; keep the membership checkout settings independent.

No actual email automation or live form has been activated by this change.
