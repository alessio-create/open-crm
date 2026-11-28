<img src="docs/media/banner.svg" width="100%" alt="Open CRM: the open-source CRM your AI agents can work in. MCP server with 9 tools, React + Supabase, MIT.">

# Open CRM

An open-source sales CRM you can fork and run on your own Supabase project, with a
built-in MCP server so an AI agent (Claude or any MCP client) can read and update
your pipeline on your behalf.

Every installation has its own database. Nothing is shared, nothing phones home.

> **The UI is in Italian.** Menus, labels and messages are written in Italian (for
> example *Trattative* = deals, *Aziende* = companies, *Da fare* = tasks), and so
> are most code comments and the MCP tool descriptions. `GLOSSARIO.md` maps the
> English CRM terms to the words used in the interface, which is a good starting
> point if you want to translate it.

## Tour

Everything below is recorded from the app running locally, filled with made-up demo data
(fictional companies and people, `@example.com` addresses). Click a section's animation
to open a full-size screenshot.

### A quick look around

A pass through every section, in the order of the sidebar.

![A pass through every section of the app](docs/media/00-overview.gif)

### Dashboard

Deal count, pipeline value, win rate, recent activity and what closes or falls
due this week, filtered by period; the bell holds your in-app notifications.

[![Dashboard: switching period and opening notifications](docs/media/01-dashboard.gif)](docs/media/01-dashboard.png)

### Pipeline

Drag a deal to another stage to move it, then click it to open its panel with
value, probability, expected close, tasks, quick activity logging and history.

[![Pipeline: dragging a deal to a new stage and opening it](docs/media/02-pipeline.gif)](docs/media/02-pipeline.png)

### Contacts

Search the address book and open a contact to see their details, tags, open
tasks and logged activities, with a button to email them.

[![Contacts: searching and opening a contact](docs/media/03-contacts.gif)](docs/media/03-contacts.png)

### Companies

Each company keeps its sector, website and the list of contacts who work there.

[![Companies: opening a company and its contacts](docs/media/04-companies.gif)](docs/media/04-companies.png)

### Activities

Every call, email, meeting and note the team logs, filterable by type, with a
dialog to log a new one against a deal or a contact.

[![Activities: filtering by type and logging a new one](docs/media/05-activities.gif)](docs/media/05-activities.png)

### Tasks and calendar

Tasks with priority and due date move to *Completati* when ticked; the calendar
shows each day's activities, expected closings and tasks due
([calendar screenshot](docs/media/07-calendar.png)).

[![Tasks: completing one, then the calendar](docs/media/06-tasks.gif)](docs/media/06-tasks.png)

### Forecast and reports

Expected revenue month by month, weighted by each deal's probability, then
charts of deals and value per stage and won versus lost
([reports screenshot](docs/media/09-reports.png)).

[![Forecast: monthly bars, then the reports page](docs/media/08-forecast.gif)](docs/media/08-forecast.png)

### MCP connection for AI agents

In Settings > *Integrazioni* each user turns on their own MCP connection, copies
the server URL into Claude or another MCP client, and sees which tools the agent
gets and whether each one reads or writes.

[![Settings > Integrazioni: the MCP server URL and its tools](docs/media/10-mcp.gif)](docs/media/10-mcp.png)

## What it does

- **Pipeline**: a Kanban board of deals you drag between stages, with filters,
  bulk actions and a deal detail panel (company, contact, value, probability,
  expected close date, owner, activity history and an audit log of changes).
  Stages can be added, renamed, recolored and removed in Settings.
- **Contacts and companies**: an address book with detail panels (contacts can
  be tagged) and the activities linked to each record.
- **Activities**: log calls, emails, meetings and notes against a deal or a
  contact. Saved email templates can be used to send an email to a contact.
- **Tasks** (*Da fare*): to-dos with due date and priority, linked to deals or
  contacts, plus a **calendar** view.
- **Dashboard, forecast and reports**: a pipeline overview, deals closing soon,
  recent activity, a month-by-month forecast weighted by probability, average
  sales cycle, and charts of deals and value per stage, won vs lost.
- **CSV import and export** for contacts and deals.
- **Team**: invite colleagues by email; the first person to sign up becomes the
  admin. Row Level Security keeps tasks and notifications personal.
- **Notifications**: an in-app bell, fed by database triggers (a deal assigned
  to you, a colleague logging an activity on your deal).
- **Realtime** updates on deals, activities and notifications.
- **Integrations** (Settings > *Integrazioni*):
  - **Resend** for sending email to contacts. The API key is stored encrypted
    (AES-GCM) in a table the browser cannot read.
  - **Inbound webhook** (`lead-in`): a token-protected endpoint that turns a POST
    (from n8n, Make, a website form, ad lead forms...) into a contact and a deal
    in the first stage of your pipeline.
  - **MCP connection** for AI agents (see below).
- Global search, onboarding wizard that creates your first pipeline, light and
  dark theme.

What it does not do (yet): no native Google, WhatsApp or spreadsheet sync, no
reminder emails when a task is due, no email notifications (they stay in the
bell), and notification preferences are not per type.

## Connect an AI agent (MCP)

The `mcp` Edge Function (`supabase/functions/mcp/`) is a remote MCP server using
the Streamable HTTP transport and OAuth 2.1, with Supabase Auth as the
authorization server.

**How it works**

1. Each user turns on their own connection in **Settings > Integrazioni** (it is
   off by default and can be revoked in one click). The app then shows the
   server URL: `https://<your-project-ref>.supabase.co/functions/v1/mcp`.
2. Add that URL as a custom connector in Claude (or any MCP client that supports
   OAuth). The client discovers the authorization server, registers itself,
   and sends you to the app's consent page (`/oauth/consenso`) to approve.
3. Every tool call runs **with that user's token**, never with the service role
   key, so the agent can only see and change what that user could see and
   change by hand. Row Level Security stays the only authority.

**Tools exposed**

| Tool | What it does | Writes |
|---|---|---|
| `list_deals` | List deals, filter by stage or by expected close date | no |
| `get_deal` | One deal in full: company, contact, stage, latest activities | no |
| `pipeline_summary` | Deals and value per stage, plus the probability-weighted forecast | no |
| `list_companies` | Search companies, optionally with their contacts | no |
| `list_tasks` | Tasks that are overdue, due today, this week, or all | no |
| `create_deal` | Open a new deal in the first stage | yes |
| `move_deal` | Move a deal to another stage by stage name | yes |
| `log_activity` | Log a call, email, meeting or note on a deal or contact | yes |
| `send_email` | Email a contact **already in the address book** (never an arbitrary address) via Resend. Disabled unless `AGENT_EMAIL_ENABLED=true` | yes |

**One-time Supabase setup for MCP.** The OAuth server must be enabled on your
project. With the Supabase Management API:

```bash
curl -X PATCH "https://api.supabase.com/v1/projects/<ref>/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"oauth_server_enabled": true,
       "oauth_server_allow_dynamic_registration": true,
       "oauth_server_authorization_path": "/oauth/consenso"}'
```

`supabase/config.toml` already sets `verify_jwt = false` for `mcp` and `lead-in`:
MCP discovery and webhook callers arrive without a Supabase JWT, so the functions
verify the token or webhook secret themselves.

## Stack

- React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), TanStack Query,
  React Router, Recharts
- Supabase: Postgres with Row Level Security, Auth, Realtime, Edge Functions (Deno)
- MCP: `@modelcontextprotocol/server` inside a Supabase Edge Function
- Tests: Vitest + Testing Library

## Quick start

1. **Fork** this repo and clone it.
2. **Create a Supabase project** at [supabase.com](https://supabase.com).
3. **Apply the schema** in `supabase/migrations/` and deploy the functions with
   the [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   supabase functions deploy mcp integrations team-invite email-send lead-in
   ```

4. **Set the function secrets** (once per project):

   ```bash
   supabase secrets set INTEGRATION_ENC_KEY=$(openssl rand -base64 32)
   supabase secrets set APP_URL=https://your-app-domain
   # optional
   supabase secrets set NOME_PRODOTTO="Open CRM"      # name shown to MCP clients
   supabase secrets set AGENT_EMAIL_ENABLED=true      # let the agent send email
   ```

   | Secret | Purpose |
   |---|---|
   | `INTEGRATION_ENC_KEY` | 32-byte base64 key that encrypts integration credentials and the webhook token. Without it no integration connects. Changing it later makes stored secrets unreadable. |
   | `APP_URL` | Where invited teammates land after accepting an invite. |
   | `AGENT_EMAIL_ENABLED` | Turns on the `send_email` MCP tool. Leave unset to keep it off. |
   | `NOME_PRODOTTO` | Product name the MCP server reports. Defaults to "Open CRM". |

   `SUPABASE_URL`, the publishable/anon key and `SUPABASE_SERVICE_ROLE_KEY` are
   provided to Edge Functions by Supabase automatically.

5. **Configure the frontend**:

   ```bash
   cp .env.example .env   # set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
   npm install
   npm run dev            # http://localhost:8080
   ```

6. **Auth settings** in the Supabase dashboard: add your URLs
   (`http://localhost:8080` and your production domain) under Authentication >
   URL Configuration. For a quick local trial you can turn off "Confirm email";
   for real use keep it on and configure your own SMTP sender, since the
   built-in one is rate limited. The first account to sign up becomes admin.

7. **Deploy** the frontend anywhere that serves a Vite SPA, for example
   [Vercel](https://vercel.com): import the repo, framework preset "Vite", and
   add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as environment
   variables. Add a rewrite of all routes to `/index.html` if your host does not
   do it for you.

The project was born on [Lovable](https://lovable.dev) and uses its usual stack.

### Check your setup

Two scripts check a live installation (comments and output are in Italian):

```bash
# Database tables, RLS, triggers, realtime, OAuth settings, secrets, deployed functions
SUPABASE_ACCESS_TOKEN=sbp_... npm run check -- <your-project-ref>

# Full OAuth + MCP round trip, as Claude would do it (uses Playwright's Chromium)
npm run check-mcp -- <your-project-ref> --app http://localhost:8080 \
  --email you@example.com --password '...'
```

`SUPABASE_ACCESS_TOKEN` is a personal access token from
supabase.com/dashboard/account/tokens.

## Security

Read this before you put your copy online.

- **One install is one team.** The database rules let every signed-in user read and edit every company, contact, deal and activity. That is right for a single team, and it is why sign-ups must be closed.
- **Close public sign-ups after your first account.** The first account created on a new database becomes the administrator, and colleagues join through invitations (Settings > Team). As soon as your own account exists, open the Supabase dashboard, go to Authentication > Sign In / Providers and turn off "Allow new users to sign up". Invitations keep working. If you skip this step, anyone who finds your URL can create an account and see your data.
- **Keys stay on the server.** The frontend only uses the publishable key, which is meant to be public. The service role key is read by the Supabase functions from their environment and never reaches the browser. Keep `.env` out of git (it already is in `.gitignore`).
- **AI access is per person and opt-in.** The MCP connection is off until a user turns it on for their own account, it goes through OAuth, and the agent acts with that user's permissions only.

## Make it yours

Branding lives in three places, and no component hard-codes a product name:

- `src/prodotto.ts`: product name, the letter in the logo, tagline, support email,
  footer credit.
- `src/marchio/*.css`: colors (HSL tokens for light and dark theme). See
  `src/marchio/LEGGIMI.md`.
- `.env` and `supabase/config.toml`: your Supabase project.

`npm run brand` writes all of them in one go, deriving the light and dark color
tokens from a single hex color:

```bash
npm run brand -- --nome "Acme CRM" --sigla A \
  --promessa "Il gestionale di Acme" --email info@acme.example \
  --ref <your-project-ref> --chiave sb_publishable_... --colore "#0f766e"
```

It writes `src/prodotto.ts`, a new `src/marchio/<slug>.css` (imported from
`src/main.tsx`), `.env`, `supabase/config.toml`, the package name and the
`<title>` in `index.html`.

## Development

```bash
npm run dev       # dev server
npm run build     # production build
npm test          # unit tests (Vitest)
npm run lint
```

## License

[MIT](LICENSE)

Built by Alessio D'Aleo ([github.com/alessio-create](https://github.com/alessio-create)) with Claude Code and Lovable.
