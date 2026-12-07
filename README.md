> Latest combined UI and functionality update: see [docs/FINAL_UI_UPDATE.md](docs/FINAL_UI_UPDATE.md). Apply the downloadable update with its guarded installer; keep your existing local environment and database.

# 🧠 AI Knowledge Workspace

> An AI-powered personal knowledge management platform — store, organise, and interact with your learning materials using AI.

![Status](https://img.shields.io/badge/Status-In%20Development-yellow?style=for-the-badge)
![Angular](https://img.shields.io/badge/Angular-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![AWS](https://img.shields.io/badge/AWS_S3-232F3E?style=for-the-badge&logo=amazon-aws&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_Haiku-D97757?style=for-the-badge&logo=anthropic&logoColor=white)

---

## 📌 Overview

**AI Knowledge Workspace** is a full-stack, production-style platform where users can:

- 📂 Create and manage personal **knowledge workspaces**
- 📄 Upload files (PDFs, images, links, notes) — stored securely in **AWS S3**
- 🤖 Use **AI tools** inside each workspace: summaries, Q&A, flashcards, and quizzes powered by **Claude Haiku**
- 🌍 Browse **public workspaces** without logging in
- 🔐 Access **private workspaces** securely via JWT authentication
- 📋 **Project managed with GitHub Projects** — [View AI Workspace Board →](https://github.com/users/haripriya91/projects/2)

---

## 📸 Screenshots

> 🚧 Actively in development — core screens below

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./screenshots/Application-overview.png" alt="Application Overview" width="100%"/>
      <br/><sub><b>🌍 Public Overview</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./screenshots/Workspace-Dashbord.png" alt="Workspace Dashboard" width="100%"/>
      <br/><sub><b>📊 Workspace Dashboard</b></sub>
    </td>
  </tr>
</table>

> 💡 **Live demo coming soon** — AI features (Q&A, summaries, flashcards) in Phase 2

---

## 🔄 How It Works

1️⃣ **Create a Workspace** — organise your learning by topic or project

2️⃣ **Upload Your Materials** — PDFs, notes, links, images → stored securely in AWS S3

3️⃣ **Backend Processes Content** — NestJS indexes and structures your data in PostgreSQL

4️⃣ **AI Analyses Your Workspace** — Claude Haiku reads your content with workspace-aware context

5️⃣ **Get AI Insights** — summaries, Q&A, flashcards and quizzes on demand

```mermaid
flowchart LR
    A[👤 User] -->|Upload files| B[☁️ AWS S3]
    A -->|Login / Signup| C[🔐 JWT Auth]
    B --> D[⚙️ NestJS Backend]
    C --> D
    D -->|Store metadata| E[(🗄️ PostgreSQL)]
    D -->|AI request| F[🤖 Claude Haiku\nAnthropic API]
    F -->|Summaries · Q&A\nFlashcards · Quizzes| G[💡 Workspace]
    G --> A
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────┐
│              Frontend (Angular)              │
│     TypeScript · Tailwind CSS · JWT Auth     │
└─────────────────┬───────────────────────────┘
                  │ HTTP / REST API
┌─────────────────▼───────────────────────────┐
│             Backend (NestJS API)             │
│  ┌──────────┐ ┌──────────┐ ┌─────────────┐  │
│  │   Auth   │ │Workspace │ │  AI Module  │  │
│  │  Module  │ │  Module  │ │  (Phase 2)  │  │
│  └──────────┘ └──────────┘ └─────────────┘  │
│  ┌──────────┐ ┌──────────┐                  │
│  │   User   │ │   File   │                  │
│  │  Module  │ │  Module  │                  │
│  └──────────┘ └──────────┘                  │
│              Prisma ORM                      │
└────────┬──────────────┬───────────────────┬─┘
         │              │                   │
┌────────▼───┐  ┌───────▼──────┐  ┌────────▼──────┐
│ PostgreSQL │  │   MongoDB    │  │    AWS S3     │
│  (Docker)  │  │  (AI logs)   │  │ (File Store)  │
└────────────┘  └──────────────┘  └───────────────┘
                                          │
                              ┌───────────▼──────────┐
                              │    Anthropic API      │
                              │  Claude Haiku Model  │
                              │ (claude-haiku-4-5)   │
                              └──────────────────────┘
```

---

## ⚙️ Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| Angular + TypeScript | SPA framework, component architecture |
| Tailwind CSS | Utility-first responsive styling |
| JWT + Angular Guards | Route protection & auth token management |
| Angular Interceptors | Automatic auth headers on API calls |

### Backend
| Technology | Purpose |
|---|---|
| NestJS | Modular, scalable Node.js framework |
| Prisma ORM | Type-safe database access layer |
| JWT (Access Tokens) | Stateless authentication |
| Class-validator | DTO validation & error handling |

### Data & Storage
| Technology | Purpose |
|---|---|
| PostgreSQL (Docker) | Primary relational database |
| MongoDB | AI logs & unstructured content |
| AWS S3 | Secure file storage (PDFs, images) |
| AWS IAM | Permission & access management |

### DevOps & Infrastructure
| Technology | Purpose |
|---|---|
| Docker + Docker Compose | Containerised local development |
| GitHub Actions | CI/CD pipeline automation |
| AWS | Cloud infrastructure & deployment |

### AI Layer *(Phase 2)*
| Technology | Purpose |
|---|---|
| Anthropic API | AI provider — Claude Haiku model |
| Claude Haiku (`claude-haiku-4-5`) | Fast, cost-efficient LLM for content generation |
| Prompt templates | Structured, consistent AI interactions |
| Workspace context | Personalised AI responses per user |

---

## 🔐 Access Control

```
┌──────────────────────┬──────────────┬──────────────────────┐
│ Feature              │ Logged Out   │ Logged In            │
├──────────────────────┼──────────────┼──────────────────────┤
│ Browse public spaces │     ✅       │         ✅           │
│ Create workspace     │     ❌       │         ✅           │
│ View private space   │     ❌       │  ✅ (owner/member)   │
│ Upload files         │     ❌       │         ✅           │
│ Use AI tools         │     ❌       │         ✅           │
└──────────────────────┴──────────────┴──────────────────────┘
```

---

## 🚀 Quick Start

```bash
# Clone and start
git clone https://github.com/haripriya91/ai-knowledge-workspace.git
docker-compose up -d

# Backend
cd backend && npm install && npm run start:dev

# Frontend
cd frontend && npm install && ng serve
```

> ⚙️ **Environment variables:** Set `ANTHROPIC_API_KEY` in your `.env` file to enable AI features.

---

## 📋 Project Management

This project is managed using **GitHub Projects** with a structured Agile board:

- 🗂️ Epics broken into user stories and tasks
- 📌 Backlog, In Progress, In Review, Done columns
- 🔗 Issues linked directly to code commits and PRs

[![GitHub Project Board](https://img.shields.io/badge/GitHub_Projects-View_Board-2088FF?style=for-the-badge&logo=github&logoColor=white)](https://github.com/users/haripriya91/projects/2/views/1)

---

## 📋 Development Roadmap

### Phase 1 — Core Platform *(In Progress)*
- [x] Angular frontend — routing, layout, auth UI
- [x] Public workspace browsing
- [x] Private dashboard & workspace management UI
- [ ] NestJS backend — Auth, Workspace, File modules
- [ ] PostgreSQL schema with Prisma migrations
- [ ] AWS S3 file upload integration
- [ ] Docker Compose full setup
- [ ] GitHub Actions CI/CD pipeline

### Phase 2 — AI Features
- [ ] Anthropic Claude Haiku API integration
- [ ] Document summarisation
- [ ] AI-powered Q&A on uploaded content
- [ ] Flashcard & quiz generation
- [ ] Workspace-aware AI context (RAG pipeline)

### Phase 3 — Polish & Scale
- [ ] Refresh token support
- [ ] Real-time collaboration
- [ ] Advanced search across workspaces
- [ ] Performance monitoring & optimisation

---

## 👩‍💻 Author

**Haripriya Pushpamangalam Kesavan**
Fullstack Developer · Munich, Germany 🇩🇪

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=flat&logo=linkedin&logoColor=white)](https://linkedin.com/in/haripriya-pk)
[![GitHub](https://img.shields.io/badge/GitHub-100000?style=flat&logo=github&logoColor=white)](https://github.com/haripriya91)

---

## 📄 License

This project is for portfolio and learning purposes.

---

> *Built with ❤️ to demonstrate real-world fullstack + cloud + AI engineering skills*