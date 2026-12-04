# Umoja — Approved Project Plan

## Product

Umoja is a Kenya-first, mobile-first community celebration and harambee fundraising web app. It helps individuals, families, community groups/chamas, and registered organizations share an occasion and collect contributions from their communities.

The interface will be warm, dignified, accessible, and available in English and Swahili. Build on the existing React, Vite, Express, and TypeScript workspace rather than replacing it.

## Users and access

- Organizers: individuals/families, community groups/chamas, and registered organizations.
- Contributors: can donate as guests or optionally register. A donor can display their name or contribute anonymously.
- Administrators: review reports, hide campaigns, suspend organizers, and inspect payment/webhook records.
- Organizer registration supports email/password, phone one-time code, and Google sign-in. Require verified email and phone before an account can publish a campaign.
- Gender is optional, with inclusive responses and “prefer not to say.” Do not use gender for payment verification.
- Defer identity/KYC checks to Paystack onboarding when required. Umoja must not collect or store identity document images in the MVP.

## Campaigns and celebrations

Support built-in categories for funerals, burials, weddings, initiations, graduations, birthdays, anniversaries, and retirement, plus a custom celebration category.

An organizer can create a campaign with a required fundraising target and end date; title, description, category, event date/location, beneficiary/recipient details, cover/gallery images, and visibility. Organizers choose public listing or unlisted, shareable-link access. Campaign pages show contribution progress, organizer updates, photos, comments/messages, and share controls.

Organizers can post tracked, non-payment pledges and updates. Only confirmed payments count toward the amount raised. Contributors may optionally leave a tribute; anonymous contributions must not expose the contributor's identity publicly.

Organizers can add photos by URL or upload JPEG, PNG, or WebP files up to 5 MB from their computer in local preview. Hosted uploads remain disabled until durable object storage is separately approved and configured.

## Payments and money movement

- Integrate Paystack using a server-side provider adapter and hosted checkout. Never expose secret keys to the browser.
- Intended flow: each campaign's verified organizer receives funds through their own eligible Paystack account. Umoja does not pool or hold campaign funds.
- No Umoja platform fee at launch. Clearly communicate Paystack/processor charges once confirmed.
- Support only payment methods and currencies confirmed as available for the Kenyan business/account, such as cards, mobile money, or bank transfer where Paystack enables them.
- Live checkout remains disabled until Paystack confirms Kenya/KES eligibility, supported methods, organizer onboarding, and a compliant direct-to-organizer payout arrangement. If this path is unavailable, keep live contributions disabled and seek user approval for a compliant alternative; do not silently route funds through Umoja.
- Verify payment status server-side. Verify webhook signatures against the raw request body, make webhook processing idempotent, reconcile references/amount/currency, and count a contribution only after verified success. Show explicit pending/failed states.
- Keep secrets in environment configuration. Provide sandbox/test-mode configuration separately from live mode. Do not claim that a test payment or pledge is a settled donation.

## Trust, safety, and support

Campaigns publish immediately after organizer contact verification. Visitors can report campaigns. Admins can hide/remove reported content, suspend organizers, and inspect an auditable payment/webhook history. Umoja support coordinates payment issues with organizers and Paystack.

Collect only data required for accounts, campaigns, support, and payment processing. Provide privacy-conscious defaults, consent for public contributor names/photos, and clear reporting and campaign-content rules. Admin and payment actions must be access-controlled and auditable.

## MVP experience

1. Mobile-first public discovery for public campaigns, category filtering, and unlisted campaign links.
2. Registration/sign-in and organizer dashboard.
3. Campaign create/edit/publish, photo gallery, updates, comments/messages, contribution progress, and link sharing.
4. Guest or registered one-time donations, anonymous/name display choice, and tracked organizer pledges.
5. Paystack hosted checkout and verified payment/webhook flow, disabled for live traffic until the launch gate above is satisfied.
6. Reports, admin moderation, organizer suspension, and support/payment audit views.
7. English and Swahili interface.

Recurring donations, native mobile apps, event invitations/RSVPs, full event planning, platform fees, and cross-border/multi-currency fundraising are out of MVP scope.

## Technical direction

- Frontend: React + Vite + TypeScript; responsive, mobile-first progressive web app.
- Backend: Express + TypeScript API with Zod request validation.
- Persistence: PostgreSQL with schema migrations for users, verified contact methods, sessions, campaigns, campaign media/updates, comments, pledges, contributions/payment attempts, reports, and idempotent webhook events. Do not use in-memory maps as production persistence.
- Authentication: secure, HttpOnly, SameSite session cookies; hashed passwords; verified email/phone; Google OAuth. Store only required profile fields.
- Payment: provider interface with Paystack implementation and a safe disabled/sandbox mode until launch approval.
- Tests: focused coverage for campaign access, roles, pledge/payment distinction, checkout launch gating, webhook signature/idempotency, and contribution totals.
- Deployment provider and production hosting are not selected in this plan; do not provision cloud resources without separate approval.

## Launch gates and acceptance criteria

- Confirm Paystack's current Kenya merchant eligibility, KES processing, available methods, organizer onboarding/subaccounts or equivalent direct payout support, settlement behavior, fees, refunds/disputes, and compliance responsibilities with Paystack and qualified local advisors.
- Live contributions cannot be enabled until the organizer payout path and payment/refund support procedures are documented and approved.
- A campaign can be created, published as public or unlisted, shared, updated, reported, and moderated.
- Guest and registered contributions can use the configured checkout, but only verified successful payment events update totals; pledges never update paid totals.
- Donor anonymity and optional profile gender are respected in public pages and admin views.
- Secrets are server-side; unauthorized users cannot access organizer/admin actions; payment/webhook processing is auditable and idempotent.
- Local computer-photo uploads are size- and content-validated; production uploads stay disabled until durable storage is configured.
- English and Swahili strings are present for all MVP user-facing flows.