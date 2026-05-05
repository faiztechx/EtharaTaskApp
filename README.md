# Team Task Manager (Full-Stack)

A clean and simple full-stack web app where users can:
- Sign up and log in
- Create projects
- Add members with role-based access (`admin` / `member`)
- Create and assign tasks
- Track progress from a dashboard (status + overdue)

## Tech Stack
- **Backend:** Node.js, Express
- **Database:** MySQL (`mysql2`)
- **Auth:** JWT + bcrypt
- **Frontend:** HTML/CSS/Vanilla JS (served by Express)
- **Deployment:** Railway

## Features Implemented
- Authentication APIs (`signup`, `login`, `me`)
- Project management APIs
- Team member management with RBAC (`admin` required to add members)
- Task creation and status tracking
- Dashboard with:
  - total assigned tasks
  - status distribution (`todo`, `in_progress`, `done`)
  - overdue task count/list

## Database Relationships
- `users` 1..* `projects` (via creator)
- `users` *..* `projects` (via `project_members`)
- `projects` 1..* `tasks`
- `users` 1..* `tasks` (as assignee)

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Create env file:
   ```bash
   copy .env.example .env
   ```
3. Update `.env` with your MySQL settings.
4. Run app:
   ```bash
   npm run dev
   ```
5. Open:
   - [http://localhost:3000](http://localhost:3000)

## API Endpoints (Core)
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/projects`
- `GET /api/projects`
- `GET /api/projects/:id/members`
- `POST /api/projects/:id/members` (admin only)
- `POST /api/projects/:id/tasks`
- `GET /api/projects/:id/tasks`
- `PATCH /api/tasks/:id`
- `GET /api/dashboard`

## Railway Deployment (Mandatory)
1. Push this project to GitHub.
2. Go to [Railway](https://railway.app/) and create a new project from the GitHub repo.
3. Add environment variable:
   - `JWT_SECRET` = any strong random secret
4. Deploy (Railway uses `npm start`).
5. Open the generated live URL.

## Submission Checklist
- **Live URL:** `<your-railway-url>`
- **GitHub Repo:** `<your-github-repo-link>`
- **README:** (this file, update links)
- **2-5 min demo video:** show signup/login, create project, add member, create task, dashboard/overdue

## Demo Script Suggestion (2-5 min)
1. Sign up as Admin and create a project.
2. Sign up second user as Member.
3. Add member to project with admin account.
4. Create tasks and assign to member.
5. Change task status and show dashboard + overdue updates.

