# CV Evolution

A local CV evaluation dashboard for defining job requirements, uploading candidate CVs, evaluating and ranking candidates against those requirements, generating candidate-specific interview questions, and saving manager decisions.

## Stack

- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express
- Database: MongoDB (required)
- AI: OpenRouter chat completions API with criteria-based local scoring and question generation fallback

## Local development

### Backend

Start MongoDB and keep your existing `backend/.env` and `backend/uploads`. Only copy
`backend/.env.example` on first setup. The default database is `cvevolution`.

```bash
npm install
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

Vite reads the backend port from `backend/.env` (default 5000). If the port is busy, change `PORT` and restart both servers. Set `BACKEND_URL` to override the proxy target. For a separate API deployment, include `/api` in `VITE_API_URL`.

Check [database connectivity](http://localhost:5173/api/health) for `database: connected`.
Run `npm test` from the project root with local MongoDB running. The test uses a temporary database and local scoring, then removes its test data.

For OpenRouter-powered evaluation, candidate chat, and interview questions, set `OPENROUTER_API_KEY` in `backend/.env` and restart the backend. Optionally set `OPENROUTER_MODEL` (default: `openai/gpt-4o-mini`). The key stays server-side. Requests use OpenRouter's OpenAI-compatible chat completions API. Candidate chat history is saved by this application against its candidate and job. The Settings page reports whether the backend detected configuration; provider request failures are shown instead of silently switching providers.

The Settings page offers three workspace themes: Obsidian + Emerald (the default), Midnight + Violet, and Warm Ivory + Forest. The selected theme and desktop sidebar state are saved in browser local storage and apply across the dashboard and public job application pages.

## Company Gmail

Set a private, persistent `GMAIL_ENCRYPTION_KEY` on the backend before connecting accounts.
Use 32 random bytes encoded as 64 hexadecimal characters. Keep the same key across
restarts and backend instances. Losing the key requires reconnecting every sender.
Use HTTPS outside localhost and allow outbound TLS to smtp.gmail.com on port 465.

HR users with settings access can connect one sender per company under **Settings → Company Gmail**.
Enter the address and a [Google App Password](https://support.google.com/accounts/answer/185833),
then select **Verify & connect**. The backend verifies SMTP before replacing a saved
connection. **Disconnect** removes the stored credential. Revoke unused passwords in Google.

Under **Candidate Rankings → Profile**, check the sender and recipient before sending.
Without a connected sender, **Open email app** only prepares a draft. The separate
`SMTP_*` settings are for the public contact form.

## Render and Vercel

Deploy the repository root to Render with build command `npm ci`, start command
`npm start` and health check path `/api/health`. Set `MONGODB_URI` to a remote
MongoDB connection string and `FRONTEND_URL` to the exact Vercel production origin
without a trailing slash. Allow the Render service's outbound IP ranges in Atlas.
The default database name is `cvevolution` when omitted. A new database needs
an initial owner or an existing account migration before anyone can sign in.
Use the Atlas format `mongodb+srv://USER:PASSWORD@HOST/cvevolution` with URL-encoded
credentials. Keep secrets in Render's environment, including the same
`GMAIL_ENCRYPTION_KEY` used to store existing sender settings. Set `NODE_ENV=production`.
New uploads are persisted in MongoDB GridFS (bucket `uploads`). Legacy disk files
must be copied into this bucket with their original stored filenames before
moving to an ephemeral host. The health endpoint checks MongoDB with a ping.

Deploy `frontend` to Vercel with `VITE_API_URL` unset. The rewrites in
`frontend/vercel.json` forward API calls and uploads to Render on the same
browser origin. Update both destinations if the backend hostname changes.
Verify that `/login` serves the application and `/api/health` returns JSON
with `database: connected` on the frontend domain.

## Production-like setup

```bash
docker-compose up -d --build
```

## API base

- http://localhost:5173/api through Vite

## Core routes

- POST /api/jobs
- PUT /api/jobs/:jobId (update job details, branding, and application questions)
- POST /api/jobs/:jobId/logo (upload a company logo)
- POST /api/cvs/:jobId/upload (HR batch CV upload)
- POST /api/cvs/:jobId/apply (candidate application)
- DELETE /api/cvs/:jobId/candidates/:candidateId (delete applicant and associated records/documents)
- GET /api/jobs/:jobId/candidates/filtered
- POST /api/evaluations
- POST /api/evaluations/:jobId/analyze
- POST /api/evaluations/:jobId/match
- POST /api/evaluations/:jobId/questions
- GET, POST /api/evaluations/:jobId/candidates/:candidateId/chats (list/create chat threads)
- GET, POST /api/evaluations/:jobId/candidates/:candidateId/chats/:conversationId (load/send chat messages)
- DELETE /api/evaluations/:jobId/candidates/:candidateId/chats/:conversationId (delete a saved chat thread)
- POST /api/jobs/:jobId/image (optional JPEG, PNG, WebP, or GIF role image)
- GET /api/jobs/:jobId/ranking
- POST /api/feedback
- GET /api/jobs/:jobId/dashboard

Use the **Job Link** page to create or edit a job, set its location and type, format its description, add screening skills and qualifications, customize company branding, and build the application form. Jobs can be saved as drafts and published later; drafts are not visible to applicants and do not accept applications. Public `/apply/:jobId` links show the company and job details first, followed by the saved application form on the same page; the Job Link's copied URL opens `/apply/:jobId/form` and scrolls directly to that job's saved form. The form supports required or optional questions, dropdowns, and document uploads. Applicants' CVs will be evaluated and added to Rankings automatically. Existing jobs created before form customization keep the default name, contact, CV, certificate, and KUR fields.

The **Ranking Page** also supports HR batch CV upload and visibly coordinates requirement-based analysis and matching, ranking, and candidate-specific interview-question generation; it opens Results only after every step succeeds. Generated evaluations and interview questions are persisted against each job and candidate, so Results and Questions & Interviews can reload completed data without repeating analysis. HR can delete an applicant and their associated documents, evaluations, decisions, questions, and saved chats. Candidate-scoped chat history supports multiple saved conversations per job and applicant; suggested prompts and generated interview questions are saved in their chat thread, along with AI replies. Generated questions are presented as a document on Questions & Interviews, divided into Hard Questions and Interview Questions, with a downloadable copy for each candidate.

The **Job Link** builder saves the public job description and application fields together. The `/apply/:jobId` page renders the saved fields as the candidate's actual form using the active workspace theme, and open public pages refresh when a saved job is updated in another tab or when the page becomes active again.

## Owner and company workspaces

Company administration and authentication require a reachable MongoDB database; the legacy in-memory fallback is not used for accounts or sessions.

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `MONGODB_URI` to the database connection string. Optionally configure `OWNER_USERNAME` and an `OWNER_PASSWORD` of at least 6 characters to create the initial Super Admin account on startup.
3. Configure `OWNER_USERNAME` and `OWNER_PASSWORD` to create the initial Super Admin account. The login page is sign-in only; if credentials are not configured, create the initial owner through the protected deployment/bootstrap process before signing in.
4. Open `/login` and sign in with either the owner credentials or a company HR username/password. Owners are routed to `/owner`; HR users are routed to their own company dashboard.
5. Company HR accounts are created from the **HR users** section of the owner dashboard, with each HR account assigned to its own company workspace. Super Admins can change their own username and password under **My account**. Saving signs them out on all devices.

For `docker-compose`, set `MONGODB_URI=mongodb://mongodb:27017/cvevolution` in `backend/.env` so the backend uses the Compose MongoDB service rather than its own container's localhost.

Owner and HR sessions use separate, HttpOnly cookies backed by revocable database sessions. Sessions expire after 12 hours; production cookies require HTTPS. HR APIs check company ownership and the assigned permission set on every protected request. Job and candidate documents are served only to an authorized HR user from the owning workspace; public job images remain available for job pages.

The Owner Dashboard supports company creation and management, HR credential resets, account activation/suspension, permissions, system-wide activity/statistics, public application access, and the default job brand color. Deleting a company disables its HR account and revokes its sessions while retaining its historical recruitment records for audit purposes. If the database already contains unassigned legacy jobs, creating the first company assigns those jobs to its workspace.
