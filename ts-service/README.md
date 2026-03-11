# TalentFlow TypeScript Service Starter

NestJS starter service for the backend assessment.

This service includes:

- Nest bootstrap with global validation
- TypeORM + migration setup
- Fake auth context (`x-user-id`, `x-workspace-id`)
- Tiny workspace-scoped sample module
- Queue abstraction module
- LLM provider abstraction with a fake summarization provider
- Jest test setup
- **Candidate document intake and async summary generation workflow (Part B implementation)**

## Prerequisites

- Node.js 22+
- npm
- PostgreSQL running from repository root:

```bash
docker compose up -d postgres
```

## Setup

```bash
cd ts-service
npm install
cp .env.example .env
```

## Environment

- `PORT` (default: 3000)
- `DATABASE_URL`
- `NODE_ENV`
- `GEMINI_API_KEY` (optional: for real LLM provider, currently using fake provider)

Do not commit API keys or secrets.

Candidates may create a free Gemini API key through Google AI Studio for the full assessment implementation.

## Run Migrations

```bash
cd ts-service
npm run migration:run
```

##Run Service

```bash
cd ts-service
npm run start:dev
```

The background worker for summary generation starts automatically with the service.

## Run Tests

```bash
cd ts-service
npm test
npm run test:e2e
```

## Fake Auth Headers

All endpoints are protected by a fake local auth guard.
Include these headers in requests:

- `x-user-id`: any non-empty string (example: `user-1`)
- `x-workspace-id`: workspace identifier used for scoping (example: `workspace-1`)

**Important:** Candidates can only access data in their own workspace. Cross-workspace access is blocked.

## Part B Implementation: Candidate Document & Summary API

### Features Implemented

1. **Document Upload** - Store candidate documents with validation
2. **Async Summary Generation** - Queue-based background processing
3. **Workspace-based Access Control** - Enforce recruiter workspace boundaries
4. **Provider Abstraction** - Clean LLM integration with fake provider for testing

### API Endpoints

#### 1. Upload Candidate Document

```http
POST /candidates/:candidateId/documents
Headers:
  x-user-id: user-1
  x-workspace-id: workspace-1
  Content-Type: application/json
Body:
{
  "documentType": "resume",
  "fileName": "john_doe_resume.pdf",
  "rawText": "Resume content here..."
}
```

**Response (201):**

```json
{
  "id": "doc-uuid",
  "candidateId": "candidate-1",
  "documentType": "resume",
  "fileName": "john_doe_resume.pdf",
  "storageKey": "candidates/candidate-1/timestamp-uuid.pdf",
  "uploadedAt": "2026-03-09T..."
}
```

#### 2. Generate Candidate Summary

```http
POST /candidates/:candidateId/summaries/generate
Headers:
  x-user-id: user-1
  x-workspace-id: workspace-1
```

**Response (202):**

```json
{
  "summaryId": "summary-uuid",
  "status": "pending",
  "message": "Summary generation has been queued"
}
```

#### 3. List Candidate Summaries

```http
GET /candidates/:candidateId/summaries
Headers:
  x-user-id: user-1
  x-workspace-id: workspace-1
```

**Response (200):**

```json
[
  {
    "id": "summary-uuid",
    "candidateId": "candidate-1",
    "status": "completed",
    "score": 85,
    "strengths": ["Strong communication", "Relevant experience"],
    "concerns": ["Limited system design exposure"],
    "summary": "Strong candidate overall...",
    "recommendedDecision": "advance",
    "provider": "fake-provider",
    "errorMessage": null,
    "createdAt": "2026-03-09T...",
    "updatedAt": "2026-03-09T..."
  }
]
```

#### 4. Get Single Summary

```http
GET /candidates/:candidateId/summaries/:summaryId
Headers:
  x-user-id: user-1
  x-workspace-id: workspace-1
```

**Response (200):** Same as individual summary object above

### Data Models

#### CandidateDocument

- `id` (uuid)
- `candidateId` (references sample_candidates)
- `documentType` (resume | cover_letter | portfolio | other)
- `fileName`
- `storageKey` (generated path)
- `rawText` (document content)
- `uploadedAt`

#### CandidateSummary

- `id` (uuid)
- `candidateId` (references sample_candidates)
- `status` (pending | completed | failed)
- `score` (0-100, nullable)
- `strengths` (array, nullable)
- `concerns` (array, nullable)
- `summary` (text, nullable)
- `recommendedDecision` (advance | hold | reject, nullable)
- `provider` (LLM provider name)
- `promptVersion`
- `errorMessage` (nullable)
- `createdAt`, `updatedAt`

### Access Control

- All endpoints enforce workspace-level access control
- Recruiters can only access candidates in their workspace
- Cross-workspace requests return `403 Forbidden`
- Missing candidates return `404 Not Found`

### Async Workflow

1. POST `/candidates/:id/summaries/generate` creates pending summary record
2. Job is enqueued with `{ summaryId, candidateId }`
3. Background worker polls queue every 2 seconds
4. Worker fetches all candidate documents
5. Worker calls `SummarizationProvider.generateCandidateSummary()`
6. Summary record updated with results or error
7. Status transitions: `pending` → `completed` OR `failed`

### LLM Provider

The application supports two summarization providers:

#### 1. **Fake Provider** (Default, for testing)

- Used automatically when `GEMINI_API_KEY` is not set
- Returns deterministic scores (72 if docs exist, 40 otherwise)
- Returns mock strengths/concerns for testing
- Ideal for development, CI/CD, and automated tests
- No external API calls or rate limits

#### 2. **Gemini Provider** (Real LLM, for production)

Implements real candidate summarization using Google's Generative AI.

**Setup Instructions:**

1. **Obtain a free Gemini API key:**
   - Visit [Google AI Studio](https://aistudio.google.com/app/apikey)
   - Click "Get API Key" → "Create API Key in new project"
   - Copy the generated key

2. **Configure the key:**
   - Open `.env` in the `ts-service` directory
   - Set: `GEMINI_API_KEY=your_api_key_here`
   - The application automatically switches to GeminiSummarizationProvider

3. **Test the integration:**
   ```bash
   npm run start:dev
   # Upload documents and generate summary via API
   # Check application logs for LLM responses
   ```

**Model & Behavior:**

- **Model:** `gemini-2.0-flash` (fast, cost-effective)
- **Input:** Candidate documents (resume, cover letter, etc.)
- **Output:** Structured JSON with:
  - `score` (0-100): Overall candidacy rating
  - `strengths` (array): Key competencies identified
  - `concerns` (array): Gaps or areas needing clarification
  - `summary` (string): 1-2 sentence hiring recommendation
  - `recommendedDecision` (advance | hold | reject)

**Response Parsing & Validation:**

- Responses are JSON-parsed and validated
- Invalid responses gracefully fail with error message
- Malformed output logs details for debugging
- Failed summaries marked with status `failed` and error details

**Implementation File:** `src/llm/gemini-summarization.provider.ts`

**Limitations & Assumptions:**

- Requires active internet connection (API calls)
- Subject to Gemini API rate limits
- First request may take 2-5 seconds
- API key must be kept confidential (not committed to repo)
- Free tier allows limited API calls per month

**Cost Estimation:**

- Gemini API is free for reasonable usage (as of early 2026)
- Check [Google AI pricing](https://ai.google.dev/pricing) for current limits

### Layout Additions

- `src/candidates/`: full module implementation
  - `candidates.controller.ts` - REST endpoints
  - `candidates.service.ts` - business logic
  - `candidate-summary.worker.ts` - background processor
  - `dto/*.dto.ts` - request/response DTOs
  - `candidates.service.spec.ts` - unit tests
- `src/entities/candidate-document.entity.ts`
- `src/entities/candidate-summary.entity.ts`
- `src/migrations/1736000000000-AddCandidateDocumentsAndSummaries.ts`

### Testing

Tests use mocked repositories and providers to avoid external API calls.

Run tests:

```bash
npm test
```

Key test coverage:

- Document upload with workspace validation
- Summary generation queueing
- Background processing with provider
- Access control (403 for wrong workspace)
- Error handling (failed summaries)

## Layout Highlights

- `src/auth/`: fake auth guard, user decorator, auth types
- `src/entities/`: TypeORM entities
- `src/sample/`: tiny example module (controller/service/dto)
- `src/candidates/`: **Part B implementation (document & summary workflow)**
- `src/queue/`: in-memory queue abstraction
- `src/llm/`: provider interface + fake provider
- `src/migrations/`: TypeORM migration files

## Design Decisions

### Why separate Document and Summary entities?

- Documents are immutable after upload
- Summaries can be regenerated multiple times
- Clear separation of concerns

### Why background worker instead of direct processing?

- Summary generation can be slow (LLM API calls)
- Prevents HTTP timeout on generation endpoint
- Allows retry logic and monitoring
- Scalable pattern for production

### Why use fake provider for tests?

- Tests run fast and deterministically
- No external API dependencies
- No API key management in CI/CD
- Easy to simulate edge cases

### Access Control Strategy

- Service layer validates workspace ownership
- Guard ensures auth context exists
- Forbidden exception blocks cross-workspace access
- Follows starter's sample module pattern
