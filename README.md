# Ascent Pickleball

A Next.js App Router / TypeScript website for a two-court Philippine venue. Supabase provides authentication, Postgres reservations, and storage for your GCash QR. GCash payments are **manual**: customers pay your QR and submit a reference; staff verifies the incoming transaction before confirming. No Stripe, PayMongo, automatic charges, or automatic refunds are integrated.

## Run locally

Requires Node.js 20.9+ (Node 24 LTS recommended).

```powershell
npm install
npm run dev
```

Open http://localhost:3000. The supplied Supabase URL and publishable key are saved in `.env.local`, which Git ignores. For another environment, copy `.env.example` to `.env.local` and add that project's public credentials. Never put a service-role key in a `NEXT_PUBLIC_` variable. Next.js runs with Node; XAMPP/Apache is not required.

## One-time Supabase setup

The supplied publishable key can read permitted data and authenticate users, but **cannot create tables or assign administrators**. Apply the migrations once, in order, before live reservations or settings persistence can work:

1. Open your project's SQL Editor: https://supabase.com/dashboard/project/rmrzxyytjrckicbgerdj/sql/new
2. Run the SQL files in `supabase/migrations/` in order: `202610230001_initial.sql`, `202610230002_time_based_rates.sql`, `202610230003_evening_rate_200.sql`, `202610230004_weekend_open_play.sql`, `202610230005_finance.sql`, `202610230006_equipment_rental.sql`, `202610240007_payment_options.sql`, `202610240008_open_play_capacity.sql`, then `202610260009_venue_rules.sql`. The first creates the courts, settings, staff membership, booking rules, permissions, and QR storage. The second adds daytime/evening pricing to online reservations and walk-ins. The third increases the original ₱150 evening rate to ₱200. The fourth adds weekend open-play passes and prevents private bookings during the shared session. The fifth adds staff-only finance reports, private notes, and walk-in payment classifications. The sixth adds an optional equipment set with a saved price and separate finance totals. The seventh adds the 50% reservation fee/full-payment choices, verified payments, and staff balance collection. The eighth sets the open-play limit to 24 participants across both courts (12 per court). The ninth adds editable private-court capacity and rental ball counts, preserving historical booking inclusions. Run **only migrations you have not already applied**. Existing reservations, totals, and custom rates are preserved; a custom evening rate can be changed in Venue settings.
3. Under **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` for local development and allow `http://localhost:3000/auth/callback**` as a redirect URL (the suffix permits booking-return and password-recovery query parameters). Use `localhost` consistently in your browser. When deploying, set the Site URL to the public origin, add its callback to the redirect allow list, and optionally set `NEXT_PUBLIC_SITE_URL` to the same origin. Use a custom SMTP provider before a public launch. See [Supabase's redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
4. Create your own account at `/login`, then confirm your email if required. In the SQL Editor, grant that account staff access (replace the example email with your actual account email):

```sql
insert into public.staff_members (user_id)
select id from auth.users where lower(email) = lower('your-email@example.com')
on conflict (user_id) do nothing;
```

5. Sign in, open `/admin/settings`, and save your venue details. Staff accounts land on `/staff` after signing in. Customers land on `/my-bookings`. Signing in from a booking or other protected page returns to that page. Upload a real GCash QR or paste a direct **HTTPS image URL**, not a GCash app link or a file sharing page. An image is necessary for customers to see and save the QR.
6. Review the configured rates and hours, then add the GCash account name and QR image. Add an address, contact details, and your final cancellation/refund policy. Enable **Open online reservations** when ready. Existing reservations remain visible when you close new bookings.

Rates, hours, address, city, contact details, introduction, GCash details, unpaid hold duration, and cancellation policy are editable. Before a custom schedule is saved, starter hours are **6 AM–4 PM at ₱100/hour** and **4 PM–10 PM at ₱200/hour**. On weekdays, a booking spanning 3–5 PM totals **₱300**. Saturdays and Sundays offer **private court bookings from 6–9 AM**, **open play from 9 AM–4 PM at ₱50 per person**, then **private court bookings from 4–10 PM**. Open play accommodates **12 rotating players per court, with a 24-player limit across both courts in the legacy session**. Staff manages rotation between games; passes share the session rather than assigning players to a specific court. Current saved rates are preserved during conversion. The schedule, session prices, and player limits are editable in the new Booking schedule table. Customers and staff can choose multiple optional **₱30 rental sets containing 1 paddle + 1 ball each by default** per reservation. The charge is the saved per-set price multiplied by the selected quantity, included in the GCash total once per session. Court and open-play rates stay separate; no equipment inventory tracking is configured. Booking starts **closed**. Public pages work before setup and availability is labeled as a preview until the database is ready. Private court slots start on the hour and bookings last 1–7 hours, up to 30 days ahead.

## Signup email confirmation

After deploying the site with `/auth/confirm`, open **Authentication → Email Templates → Confirm sign up** in Supabase. Replace the confirmation link with the following. Keep the Site URL set to the deployed Ascent website.

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;redirect_to={{ urlquery .RedirectTo }}">Confirm your email</a>
```

Send a fresh signup email and open it in a separate browser from the signup form. **Confirm and continue** verifies the email and signs the customer into the browser where they opened the link. A customer who started signup from a booking returns to that booking flow. Previously sent links still use the browser where signup started. If one has already verified the email, the customer can sign in with their email and password. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Google sign-in and signup

1. In **Google Auth Platform**, configure the consent screen for Ascent Pickleball, choose an **External** audience for customers, and use the basic identity scopes `openid`, `userinfo.email`, and `userinfo.profile`. [Google consent setup](https://developers.google.com/workspace/guides/configure-oauth-consent)
2. In **Clients**, create a **Web application** OAuth client. Add `https://ascentpickleball.vercel.app` under **Authorized JavaScript origins**. Under **Authorized redirect URIs**, paste the Supabase callback URL shown in **Authentication → Sign In / Providers → Google**. For the existing project, it is `https://rmrzxyytjrckicbgerdj.supabase.co/auth/v1/callback`. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. Enable **Google** in Supabase and enter the Google Client ID and Client Secret there. In **URL Configuration**, set the Site URL to `https://ascentpickleball.vercel.app` and include `https://ascentpickleball.vercel.app/auth/callback` in Redirect URLs. [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)
4. Deploy the app and test with a new Google account and an existing Ascent account that uses the same verified email. Test from a booking page to confirm the customer returns to it. Supabase manages identity linking and Ascent continues to use the account’s saved access role. [Supabase Auth identities](https://supabase.com/docs/guides/auth/identities)

## Turnstile authentication protection

The app includes Cloudflare Turnstile on sign-in, sign-up, password-reset requests, and the signed-in password-change form's current-password verification. It uses the public sitekey `0x4AAAAAAFnx7p5dsT8C-AVD` by default. To change it, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel (Production and any applicable Preview environments), then redeploy. No secret key is stored in the app.

Rollout order:

1. In Cloudflare, allow `ascentpickleball.vercel.app` on the matching **Managed** widget. Add any other actual deployment hostnames explicitly.
2. Deploy this app update first and confirm the widget renders on login, signup, password reset, and account settings.
3. In Supabase **Authentication → Bot and Abuse Protection**, enable CAPTCHA, select **Cloudflare Turnstile**, and save the matching widget's **Secret key** directly in Supabase. Keep the secret out of Git, client code, and `NEXT_PUBLIC_` variables.
4. Test customer and staff sign-in, registration, reset email requests, and changing a password. An authenticated password-recovery link updates the password using its existing Supabase session; that update does not use a second CAPTCHA.

Supabase performs authoritative token verification for the Auth endpoints, including direct requests that bypass the website. The app passes tokens through the supported `captchaToken` options, resets verification after every attempt or mode change, and clears expired/failed checks. Do not validate the same token separately in Next.js: Turnstile tokens are single use. Disabling the submit button alone is not bot protection; the Supabase CAPTCHA setting must also be enabled after deployment. No database migration is required.

For isolated local testing, override the public sitekey with Cloudflare's documented dummy keys and use a separate test Supabase project with its matching dummy secret, or a local auth stub. Production rejects dummy-key overrides. Dummy tokens cannot authenticate against a production Turnstile secret. Cloudflare recommends keeping local hostnames off the production widget; use separate development configuration. Do not enable CAPTCHA on the live project with a test secret. See [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha), [Turnstile widget options](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/), and [official test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).

## Schedule editor rollout

Apply **`supabase/migrations/202610260010_schedule_editor.sql`** after migration 009, then deploy the updated app. This additive migration leaves `schedule_config` null, so the current schedule and all saved reservations continue unchanged. If it has not been applied, the editor shows a setup notice and disables saving.

For independent court schedules, apply [migration 078](supabase/migrations/202612300078_per_court_schedules.sql) after 077 and deploy the updated app. Existing time blocks keep **All active courts**. The migration does not change the venue’s hours, prices, or reservations.

In **Venue settings → Court hours & prices**, edit the regular weekly schedule or a temporary override. Each block has weekdays, start and end times in 30-minute increments, courts, a booking type, a rate, and a player limit. Gaps are closed. Select **Save schedule** to apply the complete schedule.

For example, to keep Court 1 private while Court 2 switches to open play, set these blocks on the same days.

| Courts | Time | Type | Price and limit |
| --- | --- | --- | --- |
| Court 1 | 5–10 PM | Private booking | Per court, hourly rate |
| Court 2 | 5–6 PM | Private booking | Per court, hourly rate |
| Court 2 | 6–10 PM | Open play | Per person, one limit for the session |

Shorten or reassign any existing all-court block that overlaps the new hours. To run open play on multiple courts, select them together on one block. They share a single player limit and Paddle Stack queue. Finish an active session before changing its hours, courts, or limit. Remove explicit assignments before deactivating or deleting a court.

**Use introductory-week template** prepares a draft for the current Monday–Sunday in Philippine Time. Review its dates and save to activate it. The template contains Monday–Thursday private 6–8 AM at ₱100/hour, open play 8 AM–5 PM at ₱50/person/session, and private 5–10 PM at ₱200/hour. Friday–Sunday has private 6–9 AM at ₱100/hour, open play 9 AM–5 PM at ₱100/person/session, and a separate 5–10 PM open-play session at ₱100/person/session. Each open-play session has 24 places across both courts; private courts allow 8 players.

Temporary overrides replace the weekly schedule within their date range and automatically give way to regular hours afterward. Their date ranges cannot overlap. Existing reservations keep their saved prices, equipment inclusions, and payment terms. The database rejects schedule changes that remove reserved private time, change a reserved open-play session's boundaries, or reduce a session below its reserved player count. Resolve those reservations with customers before changing the affected hours. Concurrent staff edits require reloading the newer saved schedule.

Customer calendars, staff walk-ins, session availability, prices, and homepage schedules use the same effective date-based schedule. Active reservations and unpaid holds consume places in their selected session only. Prices and capacity are validated in Postgres, including requests from older clients. Regular weekly and temporary schedule edits require staff access. Tests use an isolated database and do not write live bookings.

### Half-hour scheduling

Apply [migration 082](supabase/migrations/202612300082_half_hour_scheduling.sql) after 081 and before deploying the updated app. Run it during a quiet period because changing the time columns and rebuilding the overlap constraints locks the affected tables. Existing whole-hour values keep their meaning. A value of `22.5` represents 10:30 PM and `24` is midnight at the end of the day.

Private bookings start on the hour or half hour and last 1 to 7 hours in 30-minute steps. Each rate applies only to the time spent in that block. Open play retains the per-player session price. Adjacent blocks can meet at the same time on the same court. Overnight bookings are not supported.

## Booking request limits

Apply `supabase/migrations/202610270011_booking_rate_limits.sql` **after migration 010 and deployment of this app version**. The new app fails closed with a setup message until migration 011 is installed. The migration revokes direct customer access to older mutation RPCs, so old deployments/browser tabs must be updated or refreshed. Do not roll back the app alone to an older booking implementation after applying it. Existing reservations, saved prices, payment details, and venue settings are preserved.

Each signed-in account can make **five reservation attempts per rolling ten minutes**, shared between private courts and open play. Cancellations and initial payment-reference submissions each have their own five-attempt/ten-minute allowance. Failed validation, unavailable slots, invalid references, and attempts against reservations the caller does not own count too. Cancelling a reservation does not refund its creation attempt. Browsing availability and staff calendar walk-ins/blocks are unaffected. The two-pending-reservation cap still applies separately.

Every customer mutation goes through `request_customer_booking`, including forms rejected by server validation. An atomic, row-locked counter in the non-public `private` schema is shared across servers and browser tabs; it stores at most three rows of five timestamps per account and is deleted with the account. Its clock is the database clock. No extra service, API secret, in-memory cache, or client-supplied user ID/IP is used. Customers cannot read, clear, or modify counters, and older customer creation/payment/cancellation RPCs cannot be called directly. The remaining `reserve_scheduled_booking` entry point verifies staff membership before delegating.

The gateway returns a structured `error`, `code`, and `retry_after_seconds` on cooldown; the UI displays the retry time in minutes. Business errors use the same response envelope. **These are normal RPC responses, not HTTP errors**: the transaction must commit its attempt counter even when the underlying booking operation rolls back. Clients must inspect the response's `error` field. Only the business operation runs inside an exception subtransaction; counters stay outside it. Unexpected database details are hidden from the customer. Request timeouts/connection failures that abort the entire transaction cannot retain a counter increment.

This is account-based booking abuse protection, separate from Supabase Auth/Turnstile and network-level flood protection. It does not limit public reads, anonymous traffic, privileged staff actions, or an attacker spreading requests over many accounts. An additional trusted-IP limit at the hosting/API edge can be added separately; do not trust an arbitrary forwarded header or throttle all venue Wi-Fi customers as one account.

## Multiple equipment sets

Apply `supabase/migrations/202610270012_equipment_quantity.sql` after migration 011, **before deploying the quantity-selector app**. The migration is compatible with existing one-set clients. The new app uses `request_customer_booking_v2` and `reserve_staff_equipment_booking`; these fail closed until migration 012 is installed, preventing a multiple-set quote from being silently charged as one set.

Use the compact **Equipment** minus/plus controls or type a quantity; **0 means no rental**. Private rentals are capped by the lowest player limit across the booked hours (the default is 8); open-play rentals cannot exceed the number of passes in that reservation. One set contains one paddle and the configured number of balls. Each quantity is charged once per session, rather than once per court hour. The quantity, per-set price, ball count per set, and equipment total are saved on the booking. The database calculates all amounts and includes the entire rental charge in both full payments and the 50% reservation fee.

Previous rentals become quantity 1 with their original price and ball count; no historical total or payment is changed. Customer booking details, booking history, staff calendar, finance details, and daily CSV exports show the saved quantity. Confirmed walk-ins include the quantity in the collected amount. No rental inventory or automatic membership discount is introduced. Customer gateway versions share the same request-limit counter, and direct access to the new internal helper is revoked.

## Staff workspace and POS rollout

On the **existing Ascent Supabase project**, after migration 012, apply these files once in order before using the new staff workspace:

1. `202611040013_pos.sql` adds the Front Desk Staff role, inventory, transactions, and collections ledger.
2. `202611050014_court_management.sql` enables editing and deactivating courts while preserving their IDs.
3. `202611070015_court_deletion.sql` enables deletion of unused courts, with checks for reservations and history.

Use the individual files under `supabase/migrations/`. A fresh database setup from PickleballBookingPOS would target a different project. The upgrade leaves Ascent’s saved weekly schedule, temporary overrides, court names, bookings, and venue settings in place. Existing staff become managers. Managers and owners can edit inventory, configure the venue and courts, and record refunds. Front desk staff can run the register and verify or collect booking payments. Their reservation view excludes customer contact details and private staff notes.

For rollout, pause staff cash processing while applying the migrations and deploying the matching app. Then open `/staff`, add products and opening stock, and open a shift before recording cash sales, walk-ins, or booking balances. GCash payments still require manual verification. An unreferenced GCash walk-in must go through the booking payment-reference flow. Transaction slips are printable and identify themselves as transaction records.

**Collections report** tracks payments and refunds by the day money moved. **Booking finance** retains booking collections by play date, including collections from before the POS rollout. When staff collect a balance on an existing deposit, the new register records only that balance as new money.

Apply `202611090016_paddle_stack.sql` and `202611090017_paddle_stack_rotation.sql` in order after 015 to enable **Paddle Stack** in the staff workspace. Staff open check-in for a scheduled open-play session, add display names, and can shuffle everyone waiting. Calling the next four keeps the remaining queue in order and splits recent teammates where possible. The Player board QR opens a live scoreboard and waiting queue. A scorekeeper link grants access to one court for that session, and staff can replace or revoke it. Players who finish a game can be requeued at the back. Keep any payments or reservations in the existing booking and POS flows.

Apply `202611110018_gcash_payment_review.sql` after 017, then deploy the app. In **Staff → Reservations → GCash review**, unresolved references appear oldest first across all booking dates and are flagged after 30 minutes. Older submissions use their original hold deadline when the submission time is unknown. Staff must check the GCash account before rejecting a reference. Rejection cancels the unpaid booking, releases its availability, and records the reference and reason in the POS audit log. The queue does not automatically release reservations under review.

Apply `202611130020_expense_tracker.sql` after 019 before deploying **Staff → Finance → Expenses**. Managers and owners can record expenses and void entries with a reason. Front desk staff can record and view expenses paid from their own register shift. Register expenses reduce expected cash at shift closing. Voids are excluded from expense totals, and closed shifts retain the cash reconciliation saved when they closed.

Apply `202611140021_paddle_stack_skill_levels.sql` after 020 before deploying skill levels. At check-in, staff can choose Beginner, Intermediate, Advanced, or Unrated. The first player in line always plays next. If three more players share their skill level, the system calls the earliest three of that level. Otherwise it calls the first four in line. It balances the two teams by skill and uses recent teammates and results to break ties. Players without a saved level are unrated.

Apply `202611140022_paddle_stack_auto_requeue.sql` after 021 to return all four players to the back of the queue when staff or a scorekeeper saves the final score. Use **Sit out** and **Requeue** to manage breaks.

Apply `202612050050_paddle_stack_pick_players.sql` to add the court-call support for manual lineups.

Apply `202612050051_paddle_stack_queue_stats.sql` to show each waiting player’s last finished match, opponents, and series points on the staff board. Players earn one point per win in the current session.

Apply `202612060052_paddle_stack_drag_queue.sql` before deploying the queue controls. Staff can drag players between **Up next** and **Sitting out**. Owners and managers can reorder the waiting list directly. Reordering sets the first four waiting players for the next court call. Starting a game or shuffling the queue restores skill-based matching.

Apply `202612060054_open_play_rankings.sql` before deploying session rankings. Staff can open **Rankings** for the selected Paddle Stack session. Signed-in players can follow **View rankings** from the active Open play session. Players qualify after three scored matches and are ranked by win rate, then wins, then point differential.

Apply `202612060055_paddle_stack_reopen.sql` to let owners and managers reopen a closed Paddle Stack session before its scheduled end. The original queue and standings are restored. Assign a new scorekeeper link after reopening.

Apply `202612290077_open_play_attendance.sql` after migration 076 to show live headcounts for today's open sessions on the staff schedule, court calendar, and booking pages. The public query returns the date, session hours, capacity, and check-in count. It excludes players who left and includes players waiting, playing, or sitting out. Reservations and check-ins can overlap, so the two counts are displayed separately. Reservation limits still use booked passes.

Apply `202612060056_paddle_stack_fair_rotation.sql` before deploying the updated rotation. The first **Call next 4** shuffles everyone waiting and calls the first four from that order. Later calls use the first four in line. Late arrivals, players returning from a break, and players finishing a game join the back by default. Teams are balanced by skill, with fewer repeat partners and opponents across each player's last three games preferred when skill is evenly matched.

Apply [migration 079](supabase/migrations/202612300079_paddle_stack_buddy_lock.sql) after 078 to enable **Buddy Lock**. In an open Paddle Stack session, a manager or owner can choose **Set up**, select **Limited** or **Unlimited**, then **Save mode**. Each new session starts with Buddy Lock off. The limit counts pairs, including those playing or sitting out.

Select two waiting players and choose **Lock buddies**. The earlier player moves back to join the later player. The opening shuffle treats each pair as one entry. A call with buddies near the front uses the earliest four players who can play without splitting a pair. Sitting out and rejoining affect both players. Custom matches require both buddies on one team. Unlock between games to move or select one player independently. Checking out either player or closing the session clears the pairing. Scores and rankings remain individual.

### Dashboard and court insights

Apply [migration 080](supabase/migrations/202612300080_dashboard_insights.sql) after 079. No backfill or scheduled task is required. Deploy the matching app after the migration.

- Player Home uses account-linked scored matches. The graph covers six Philippine calendar months. Partner and opponent records cover one session. **Book again** suggests the next occurrence of the last confirmed booking’s weekday, with availability and price checked again. Active members can open their QR card. Scanning takes signed-in staff to the reviewed membership for verification.
- Private court availability markers cover today and the next 30 days. The selected day is checked separately. Alternative prices are court rates before membership discounts and equipment.
- The staff overview uses net collections by payment time in Philippine time, with refunds subtracted when recorded. The comparison covers the selected month through the selected date and the equivalent period of the prior month. Managers and owners can set one daily target for the venue. Zero clears the target. Private utilization divides confirmed hours by scheduled private hours after blocks.
- Paddle Stack shows approximate waits only for complete groups, using recent game durations when available and a 15-minute assumption otherwise. The opening shuffle, staff calls, breaks, and scoring can change the wait. Victory screens appear only for a game the viewer saw live.

### Ascent Club

Apply [migration 081](supabase/migrations/202612300081_ascent_club.sql) after 080, then deploy the matching app. It reads existing games, court payments and pickup sales. No background worker or backfill is required.

Players can open **Ascent Club** from Home, Profile or Open Play. Staff use **Ascent Club** in the workspace sidebar.

- **Player card and achievements** use account-linked Paddle Stack games with a recorded score. Ascent Rating starts at 1,000 and changes by 10 plus the score margin capped at 5, up on wins and down on losses. Ties are neutral. The rating is independent of DUPR. Home and the player card show three highlights. **View all** opens 100 achievements across games, wins, best streaks, days played, sessions, team points, court time, partnerships, session titles and kudos. Scored games count retroactively. Partnership goals use the most games with a single partner. The six title goals use the six recent titles available from the recognition function. Kudos use its lifetime total. These badges have no effect on redeemable points.
- **Card animations** on staff and player screens follow the system reduced-motion preference. Both account types can pause the particles under Account settings on this device. Only visible cards animate. They share a clock capped at 30 fps, or 20 fps with more than three cards in view.
- **Achievement popups** group newly earned badges on player screens. The first visit establishes a silent baseline for each account in that browser. Seen thresholds stay on that device, so clearing browser data resets the baseline. Reduced motion skips the animation.
- **Wrapped** uses the selected Philippine calendar month or year. Players can save a 1080 × 1350 PNG of their card or recap. Supported browsers also record a silent 10-second vertical MP4 or WebM. The browser creates the files locally. The player’s photo or initials appear on the export and partner names stay private.
- **Partners** is opt-in. Members share a nickname and skill level, filter by level and invite a player for a date within 30 days. Both players book separately. Hiding the listing withdraws active invitations. Blocking someone removes existing invitations and hides both listings from each other.
- **Competitions** support 2–16 teams. A captain registers a team name or a manager adds it at the desk. Managers and owners close registration, publish the draw in registration order and confirm final scores. Scores are permanent. Single elimination advances winners automatically. Round robin and weekly leagues pair each team once. Standings use wins, point difference, points scored and registration order. Reserve the courts separately.
- **Coaching** requires a manager or owner to publish a coach, time and fee. A player can reserve one lesson inside a confirmed private booking. The desk collects the coach fee separately. Cancelling the booking automatically releases the coach.
- **Rewards** earn one point per ₱100 of combined eligible spend from fully paid confirmed bookings after play and paid account-linked pickup purchases, net of refunds. Managers and owners publish rewards and set their point costs. A claim reserves the points until cancelled or collected. Staff verify the player’s pickup code. A refund can reduce the available balance and prevent collection.

### Player Home and installation

Apply `202612060053_player_profiles.sql` before deploying the player profile editor. Supabase stores each profile and its resized photo in an account-owned row, which is removed with the account. Existing customers can use Player Home without filling out a profile. Personal match history requires linking Paddle Stack results to player accounts.

Apply `202612060057_player_cover_photo.sql` to enable cover photos. Players can change or remove their cover in **Edit profile**. Player Home and Profile use the default court photo when a player hasn’t saved a cover.

Customers can install Ascent from a supported browser’s menu. The installed app opens to `/my-bookings`. Bookings, availability, account data, and payments are fetched from the network.

Apply `202611140023_cashier_walk_ins.sql` after 022 before deploying front desk access to **Court calendar**. The Front Desk Staff role is stored as `cashier` in `public.staff_members`. Front desk staff can record private walk-ins and open-play passes with cash on their open register shift or with a manually verified GCash reference. For online payment reviews and remaining balances, use **Reservations**. Court blocks, venue settings, inventory edits, and Booking Finance require a manager or owner.

Apply `202611140024_account_roles.sql` after 023 for **Access** in the admin sidebar. Owners can assign Player, Front Desk Staff, Manager, and Owner. Managers can switch accounts between Player and Front Desk Staff. The account must confirm its email before receiving staff access. Switch an account to Player to remove staff permissions while preserving its bookings. Staff must close any open register shift first. If the project has only managers and no owner, use the Supabase Table Editor to set your confirmed staff account’s `public.staff_members.role` to `owner` once. The migration preserves existing roles.

Apply `202611140025_account_pages.sql` after 024 to show 10 accounts per page in **Access**. Page controls keep the current email search.

Apply `202611140026_cashier_assignments.sql` after 025. In **Overview** or **Court calendar**, select a date and use **Staff on duty** to assign one confirmed Front Desk Staff account. Managers and owners can replace or clear an assignment. Staff can see who was assigned and who opened a shift that day. Use **Front desk register** to open a shift with the starting cash or close it with the counted cash. Expected cash includes register expenses as well as cash collections and refunds.

Apply `202611140027_overview_trends.sql` after 026 to enable the **Overview** metric charts. Collections, reservations, and retail sales use seven days ending on the selected Philippine date. Booking balances show outstanding amounts by play date from the selected date through 30 days ahead.

Apply `202611140028_account_names.sql` after 027 to show saved full names in **Access** and search by name or email. Accounts without a saved name use their email address.

Apply `202611270049_account_deletion.sql` after 048 before deploying account deletion. Signed-in users can delete their own accounts in **Account settings**. Managers can delete Player and Front Desk Staff accounts from **Access**, and owners can also delete Manager and Owner accounts. Keep at least one owner if the venue has one, and close any open shift before deleting its operator. Bookings, membership records, and the payment ledger are retained. Outstanding pickup orders are cancelled and their stock is released.

Apply `202611140029_cashier_display_names.sql` after 028 to show saved staff names in the assignment controls and Overview’s **On duty** card. The card follows the selected report date. Opening Overview without a report date follows the current Philippine date.

Apply `202611150030_cashier_duty_access.sql` after 029. A staff assignment for the current Philippine date gives the assigned person exclusive access among Front Desk Staff accounts. Managers and owners retain access, and all front desk staff can access staff tools when the date is unassigned. Off-duty staff use **My bookings** and can record the closing count for their own open drawer during a handover.

Apply `202611150031_membership_details.sql` after 030 and `202611150032_membership_plans.sql` after 031. Managers and owners can publish plan details under **Venue settings → Membership**. Migration 032 adds the six-month plan and preserves the published annual plan.

Apply `202611150033_membership_applications.sql` after 032. Signed-in customers choose a plan, pay using the configured GCash details, and submit a reference. Authorized staff review payments under **Memberships**. Approved memberships start on the Philippine date of verification. Customers can see the status and dates in **Account settings**.

Apply `202611150034_membership_rate_limits.sql` after 033 and deploy the matching app. Membership starts, payment submissions, and cancellations each allow five attempts per account in a rolling ten-minute window. The database counts rejected requests and restricts customer mutations to the rate-limited entry point.

Apply `202611150035_private_booking_member_discounts.sql` after 034 for online private court discounts. The database saves the discount with the booking and checks the quoted total before creating the hold.

Apply [migration 084](supabase/migrations/202701010084_hourly_member_court_discounts.sql) after 083 for hourly private court discounts on new online and account-linked walk-in reservations. Both plans use the configured discount per hour, prorated for half hours. The standard ₱30 discount starts at one hour. At ₱200 per hour, a two-hour booking costs ₱340 before equipment.

## Main routes

| Route             | Purpose                                                                             |
| ----------------- | ----------------------------------------------------------------------------------- |
| `/`               | Responsive venue website, both courts, FAQs, directions when configured             |
| `/book`           | Public availability and reservation flow                                            |
| `/membership`     | Annual and six-month membership plans, benefits, and enrollment contact             |
| `/membership/apply` | Signed-in membership application and GCash submission                              |
| `/court-rules`    | Court time, capacity, equipment, etiquette, and safety rules                          |
| `/login`          | Sign up, log in, password recovery                                                  |
| `/account`        | Signed-in customers and staff: change password after verifying the current password |
| `/my-bookings`    | Your reservations and statuses                                                      |
| `/booking/[id]`   | Booking details, GCash QR, payment reference, unpaid cancellation                   |
| `/staff`          | Overview, point of sale, reservations, inventory, transactions, collections report |
| `/staff/expenses` | Monthly expense log, totals, and cash drawer expenses                               |
| `/staff/memberships` | Staff membership payment verification and application history                     |
| `/admin`          | Staff calendar, GCash reviews, confirmed walk-ins, maintenance blocks               |
| `/admin/settings` | Editable venue details, rates/hours, QR upload, booking toggle                      |
| `/admin/finance`  | Daily log, monthly sales/hours, payment methods, private staff notes, CSV downloads |
| `/privacy`        | Basic notice covering the implemented data collection                               |

## Reservation behavior

- A database exclusion constraint prevents overlapping court reservations even when requests arrive together. Adjacent bookings and bookings on the other court remain valid.
- Open-play passes cover one selected session, with 1–20 players per reservation. Each session has its own optional player limit; leaving it blank allows unlimited players. A database lock protects capacity and prevents private bookings or maintenance blocks from conflicting with active passes.
- Rates, time blocks, session capacity, and private-court player limits are saved together with **Save schedule**. The equipment price, rental ball count, default private capacity, and unpaid hold duration retain individual **Apply** buttons. These defaults are separate from the limits saved in existing schedule rows. Native clock pickers accept whole and half hours, including midnight at the end of a day.
- Membership plans default to ₱500 per year and ₱300 for six months. The quoted fee and GCash destination are saved before payment. Staff verify payments. Eligible online private bookings show the member discount in the booking summary, and staff arrange other perks.
- Rental ball counts are saved per booking. Existing rental reservations retain the previously advertised 2 balls; new reservations use the configured ball count. Capacity and equipment inclusions appear on the homepage, court rules, and booking flow. Full court rules are linked from the booking agreements and footer.
- Passes use the same GCash reference, hold, confirmation, cancellation, and account pages as court bookings. Staff can record paid walk-in passes in the calendar. Prices and session times are saved on each reservation, preserving past totals when settings change.
- Existing court reservations are preserved. If one overlaps an open-play session, pass sales for that session stay unavailable until staff resolves the conflict. Schedule changes are prevented while future active reservations depend on the existing hours.
- Database functions calculate prices from saved venue settings, enforce Philippine Time, validate future dates/opening hours, and limit each player to two pending reservations.
- New reservations start `awaiting_payment` with a configurable deadline (30 minutes by default).
- A submitted GCash reference moves the reservation to `awaiting_verification`; it is not payment verification. References cannot be reused across bookings. Staff must check incoming transactions in their own GCash app.
- Customers can choose a **50% reservation fee** or **full payment** for courts and open play. The fee is half of the entire saved total, including selected equipment, rounded to the nearest centavo. Full payment is the default. Verifying a fee confirms the reservation and records only that fee as paid; the remaining balance is due at the venue before play. Staff records the collected balance from the court calendar or finance log, choosing its actual payment method. The database calculates the exact balance and rejects duplicate settlement and reused references. Existing bookings retain full-payment terms.
- Holds with no submitted payment reference expire on availability reads, booking attempts, or account/calendar views. A background scheduler is not required for correctness: availability always cleans stale holds first. Pending verification does not expire automatically, protecting players who have submitted payment details.
- If a customer pays after a hold expires, they must contact the venue; do not silently reconfirm a released slot. Staff can resolve the payment manually and create another reservation if a court is available.
- Players can cancel only unpaid reservations. Staff handles changes to paid bookings and refunds manually. Staff walk-ins are recorded as confirmed, so payment should be collected before saving.
- Row Level Security hides player details from the public, isolates each player's reservations, and limits staff membership and settings changes. QR uploads accept only PNG, JPEG, and WebP up to 2 MB. Only staff can upload them.
- No confirmation email service is configured. Booking status updates are shown in the account and booking pages. Supabase handles authentication emails.

## Finance reports

The Finance tab follows the supplied daily rental log and monthly summary. It reads existing bookings automatically. **Verified collections are grouped by Philippine play date**, including future confirmed reservations; this is not a cash-receipt-date or profit statement. Confirmed booking value and unpaid balances appear separately from collections. A verified 50% fee contributes only the amount received. Pending, cancelled, expired, and blocked bookings do not contribute to collections. Open-play collections and player counts are separate from private court collections and booked hours.

Managers can record Cash, Bank transfer, Card, or Other for paid walk-ins, and can also record GCash for balances with a verified reference. These labels describe payments collected externally. Online initial payments use GCash. Older walk-ins without a saved method appear as **Not recorded**. Managers can add private reservation notes from the daily log. A payment method is locked once it is recorded in the POS ledger. Worker on duty and manager notes are saved per day and are visible only to managers and owners.

Booking finance downloads daily and monthly Excel workbooks. The export endpoint also accepts `format=csv`. The daily download includes all records for that date, regardless of the displayed page. Monthly totals cover the actual calendar month, including leap years, and are aggregated in Postgres rather than being truncated at an API row limit. Equipment collections are allocated proportionally to the verified amount, rounded to centavos; court/pass collections receive the remainder so totals reconcile. Saved hourly averages exclude equipment and use the full saved booking value. Exports include payment terms, collections, and unpaid balances. Expenses and refunds are outside these reports. A cancelled paid booking is excluded from collections; refunds must still be handled separately.

## Checks

```powershell
npm run typecheck
npm test
npm run build
```

The database suite runs the **actual migrations** in an isolated PGlite Postgres database with minimal Supabase auth/storage fixtures. It checks RLS, overlapping slots, staff permissions, reference ownership/reuse, expiration, tiered pricing, preservation of existing totals, weekend session boundaries, shared passes, capacity, and the booking lifecycle without writing test records to your live Supabase project. Production Supabase migrations must be applied separately.

## Design and launch notes

The homepage uses a wide venue photo hero with its headline, description, booking links, and venue caption. The caption's circled arrow is removed. Decorative starbursts use SVGs so they render consistently across desktop and mobile platforms.

The green and lime palette, wordmark, and original SVG court illustrations are starter branding and artwork. Replace the illustrations with venue photography when available. The privacy notice describes implemented behavior; update venue contact details and business policies before opening reservations. Hosting and a domain have not been provisioned; the app can be deployed to any compatible Next.js Node host with the two public environment variables configured.
