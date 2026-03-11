# TypeScript Service - Design Notes

## Part B Implementation: Candidate Document & Summary Workflow

This document explains design decisions made during the implementation of the candidate document intake and async LLM summary generation system.

---

## Architecture Decisions

### 1. Entity Design: Separate Document & Summary Tables

**Decision:** Created two separate entities (`CandidateDocument` and `CandidateSummary`) rather than embedding documents in summary or vice versa.

**Rationale:**

- **Immutability:** Documents are immutable once uploaded. Summaries can be regenerated multiple times as prompts/providers improve.
- **Relationship clarity:** One-to-many relationship (candidate → many documents, candidate → many summaries) is explicit.
- **Performance:** Separate queries for documents and summaries avoid fetching large text blobs unnecessarily.
- **Scalability:** Future enhancement could move document storage to S3/blob storage, keeping only metadata in the database.

**Schema Highlights:**

```sql
candidate_documents:
  - id (uuid primary key)
  - candidate_id (foreign key → sample_candidates)
  - document_type, file_name, storage_key, raw_text
  - uploaded_at
  - Index on candidate_id for fast lookups

candidate_summaries:
  - id (uuid primary key)
  - candidate_id (foreign key → sample_candidates)
  - status (pending | completed | failed)
  - score, strengths, concerns, summary, recommended_decision
  - provider, prompt_version (for A/B testing)
  - error_message (for failed jobs)
  - created_at, updated_at
  - Index on candidate_id, Index on status (for worker queries)
```

**CASCADE DELETE:** Both entities use `CASCADE` on candidate deletion to automatically clean up related data.

---

### 2. Async Workflow: Queue + Background Worker Pattern

**Decision:** Summary generation returns `202 Accepted` immediately and processes asynchronously via background worker.

**Rationale:**

- **Avoid HTTP timeouts:** LLM API calls can take 5-30+ seconds. Blocking the HTTP request would timeout or freeze the UI.
- **Better UX:** User gets immediate feedback ("summary queued") and can check status later.
- **Retry capability:** Failed jobs can be retried without user intervention.
- **Scalability:** Worker pattern scales horizontally (multiple workers can process queue concurrently).
- **Monitoring:** Status field (`pending`/`completed`/`failed`) provides observability.

**Implementation Details:**

- `QueueService.enqueue({ summaryId, candidateId })` adds job to in-memory queue
- `CandidateSummaryWorker` polls queue every **2 seconds**
- Worker fetches job, processes via `CandidatesService.processSummaryGeneration()`, updates status
- If provider throws error, status transitions to `failed` and `errorMessage` is populated

**Why 2-second polling?**

- Balance between responsiveness and database load
- Fast enough for demo/assessment (user sees result quickly)
- In production: Replace with Redis queue + event-driven workers (no polling)

---

### 3. Access Control: Service-Layer Workspace Validation

**Decision:** Access control enforced in service layer (`verifyCandidateAccess()`) rather than database views or controller guards.

**Rationale:**

- **Consistency:** All business logic in service layer. Controller just delegates.
- **Testability:** Easy to mock repository in unit tests and verify access checks.
- **Clarity:** Explicit `NotFoundException` and `ForbiddenException` messages explain why access is denied.
- **Follows starter pattern:** Sample module uses same pattern (`verifySampleCandidateAccess()`).

**Flow:**

1. Controller extracts `@CurrentUser()` (via fake auth guard)
2. Service calls `verifyCandidateAccess(candidateId, workspaceId)`
3. Service queries `sample_candidates` to check `workspace_id` match
4. If candidate doesn't exist → `404 Not Found`
5. If workspace mismatch → `403 Forbidden`
6. Otherwise → proceed with operation

**Why not use database row-level security (RLS)?**

- TypeORM doesn't have native RLS support
- Explicit service-layer checks are more transparent and easier to debug
- Assessment starter doesn't use RLS, so matching pattern is consistent

---

### 4. LLM Provider Abstraction

**Decision:** Created `SummarizationProvider` interface with fake implementation. Real Gemini provider left unimplemented.

**Rationale:**

- **Testability:** Tests use fake provider with deterministic output (no API calls, no API key management).
- **Flexibility:** Easy to swap providers (Gemini, OpenAI, Claude) by implementing interface.
- **No secrets in tests:** Fake provider eliminates need for API keys in CI/CD.
- **Assessment scope:** Starter included fake provider pattern, extending it was natural.

**Interface:**

```typescript
interface SummarizationProvider {
  generateCandidateSummary(
    documents: CandidateDocument[],
  ): Promise<LLMSummaryResult>;
}
```

**Fake Provider Behavior:**

- If documents exist → score 72, decision "hold", mock strengths/concerns
- If no documents → score 40, decision "reject", warning message
- Returns instantly (no async delay)

**Implementing Real Gemini Provider:**

1. Install `@google/generative-ai` package
2. Create `src/llm/gemini-summarization.provider.ts`
3. Use structured output request with JSON schema
4. Parse response, validate, map to `LLMSummaryResult`
5. Handle API errors (map to `errorMessage` field)
6. Update `LlmModule` provider config

---

### 5. Status Transitions & Error Handling

**Decision:** Summary status follows state machine: `pending` → `completed` OR `failed`. Errors stored in `errorMessage` field.

**Rationale:**

- **User visibility:** Recruiters can see if summary failed and why.
- **Debugging:** Error messages help diagnose provider issues (rate limits, invalid responses, etc.).
- **No silent failures:** Every job either succeeds or explicitly fails.
- **Idempotency:** Completed summaries are not reprocessed. Pending summaries can be retried (future enhancement).

**Error Scenarios:**

- No documents uploaded → Summary fails with "No documents found"
- LLM API error → Summary fails with provider error message
- Candidate deleted during processing → Worker handles gracefully (catch, log, mark failed)
- Network timeout → Caught and stored in `errorMessage`

**Enhanced Error Handling (Future):**

- Retry logic for transient errors (rate limits, timeouts)
- Dead-letter queue for permanently failed jobs
- Alerting/monitoring integration

---

### 6. Document Storage Strategy

**Decision:** Store document text in `raw_text` column. Generate `storage_key` path but don't implement actual S3 upload.

**Rationale:**

- **Assessment scope:** Assessment instructions said "assume files saved to cloud storage". Path generation demonstrates understanding.
- **Simplicity:** Storing text in database avoids S3 setup/credentials for demo.
- **Future-ready:** `storage_key` field is placeholder for real S3 path. Service can be extended to upload files and store only path.

**Storage Key Format:**

```
candidates/{candidateId}/{timestamp}-{uuid}.{extension}
Example: candidates/candidate-1/1736000000000-abc123.pdf
```

**Production Enhancement:**

- Upload `rawText` to S3/Azure Blob using `storage_key` as path
- Store only metadata in database (id, candidate_id, storage_key, file_name)
- Retrieve text from storage when generating summary
- Benefits: Reduced database size, separation of concerns, cheaper storage

---

### 7. DTO Design & Validation

**Decision:** Separate DTOs for request (`UploadDocumentDto`) and responses (`DocumentResponseDto`, `SummaryResponseDto`, `GenerateSummaryResponseDto`).

**Rationale:**

- **Validation:** Request DTOs use `class-validator` decorators to enforce constraints.
- **Security:** Response DTOs exclude sensitive fields (e.g., internal IDs).
- **API clarity:** Clear contract for what clients send vs. receive.
- **Transformation:** Response DTOs can format dates, filter null fields, etc.

**Request Validation:**

```typescript
class UploadDocumentDto {
  @IsEnum(["resume", "cover_letter", "portfolio", "other"])
  documentType: string;

  @IsNotEmpty()
  fileName: string;

  @IsString()
  @IsNotEmpty()
  rawText: string;
}
```

**Response Formatting:**

- `DocumentResponseDto`: Excludes `rawText` (can be large)
- `SummaryResponseDto`: Includes all fields (score, strengths, concerns, etc.)
- `GenerateSummaryResponseDto`: Returns `summaryId`, `status`, `message` for async acknowledgment

---

### 8. Testing Strategy

**Decision:** Unit tests use mocked repositories and providers. No integration tests for LLM API.

**Rationale:**

- **Speed:** Tests run in milliseconds (no external API calls).
- **Determinism:** Fake provider returns predictable output. No flaky tests.
- **Isolation:** Tests verify service logic without depending on external systems.
- **Assessment scope:** Assessment evaluates code structure, not API integration details.

**Test Coverage:**

- `uploadDocument()`: Success, candidate not found, forbidden access
- `generateSummary()`: Queueing, access control, error handling
- `processSummaryGeneration()`: Successful completion, failure scenarios
- `getSummaries()`, `getSummary()`: Access control, empty results

**Mocking Approach:**

```typescript
const mockRepository = {
  findOne: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockProvider = {
  generateCandidateSummary: jest.fn().mockResolvedValue({ score: 85, ... }),
};
```

**E2E Tests (Not Implemented):**

- Would require running database + migrations
- Would test full HTTP request → response cycle
- Valuable for production but out of scope for assessment

---

### 9. Migration Design

**Decision:** Single migration file creates both tables with indexes and foreign keys.

**Rationale:**

- **Atomic operation:** Both tables created together (rollback if either fails).
- **Clear relationships:** Foreign keys defined at creation time.
- **Performance:** Indexes on `candidate_id` and `status` created upfront.

**Indexes Rationale:**

- `candidate_documents.candidate_id`: Fast lookup of all documents for a candidate (used by summary generation).
- `candidate_summaries.candidate_id`: Fast lookup of all summaries for a candidate (used by GET /summaries).
- `candidate_summaries.status`: Worker queries for `pending` summaries (would matter with multiple workers).

**Migration Down Strategy:**

- Drops tables in reverse order to avoid foreign key constraint errors
- Drops summaries first (has FK to candidates table)
- Then drops documents

---

### 10. Background Worker Lifecycle

**Decision:** Worker starts automatically with application bootstrap (`main.ts`). No separate process.

**Rationale:**

- **Simplicity:** Single process deployment. No worker orchestration needed.
- **Assessment demo:** Easy to test locally (start server → worker runs).
- **Stateful design:** Worker holds reference to service/queue. No inter-process communication.

**Bootstrap Code:**

```typescript
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // ... middleware, pipes, validation ...
  await app.listen(port);

  // Start background worker
  const worker = app.get(CandidateSummaryWorker);
  worker.startProcessing();
}
```

**Production Considerations:**

- Separate worker process (scale independently from web tier)
- Multiple worker instances for throughput
- Redis-based queue (shared across workers)
- Health checks for worker liveness (Kubernetes readiness probes)

---

## Alternative Approaches Considered

### Alternative 1: Synchronous Summary Generation

- **Approach:** Generate summary in POST request, return immediately.
- **Rejected because:** LLM calls too slow (5-30s), would timeout, poor UX.

### Alternative 2: Single "CandidateData" Entity

- **Approach:** Store documents and summaries as JSON columns in one table.
- **Rejected because:** Hard to query, update, and enforce schema. PostgreSQL JSONB could work but less type-safe.

### Alternative 3: Real-time WebSocket Updates

- **Approach:** Push summary completion events to client via WebSocket.
- **Rejected because:** Out of scope for assessment. Polling status endpoint is sufficient.

### Alternative 4: Controller-Level Access Control

- **Approach:** Custom guard that checks workspace ownership before controller method.
- **Rejected because:** Service layer already queries candidate. Duplicating query in guard is wasteful. Service-level check is sufficient.

### Alternative 5: Store Documents in S3, Not Database

- **Approach:** Upload to S3, store only URL in database.
- **Rejected for demo:** Requires S3 credentials/setup. `rawText` in database sufficient for assessment. Noted in `storage_key` field for future.

---

## Key Takeaways

1. **Separation of concerns:** Documents and summaries are distinct entities with different lifecycles.
2. **Async by default:** Long-running tasks belong in background jobs, not HTTP handlers.
3. **Access control first:** Workspace-level isolation prevents data leakage.
4. **Testable abstractions:** Provider interface allows testing without external dependencies.
5. **Production-ready patterns:** Status tracking, error handling, and retry-friendly design.

---

## Future Enhancements

- **Real Gemini Provider:** Implement `GeminiSummarizationProvider` with API integration.
- **Retry Logic:** Auto-retry failed summaries with exponential backoff.
- **Redis Queue:** Replace in-memory queue with Redis for horizontal scaling.
- **S3 Storage:** Upload documents to cloud storage, store only metadata in DB.
- **Webhook Notifications:** Notify frontend when summary is ready.
- **Prompt Versioning:** A/B test different prompts, track performance by `prompt_version`.
- **Rate Limiting:** Prevent abuse (e.g., max 10 summaries/hour per candidate).
- **Audit Logging:** Track who uploaded documents, when summaries were viewed.

---

## Files Created/Modified

### New Files

- `src/entities/candidate-document.entity.ts`
- `src/entities/candidate-summary.entity.ts`
- `src/migrations/1736000000000-AddCandidateDocumentsAndSummaries.ts`
- `src/candidates/candidates.module.ts`
- `src/candidates/candidates.controller.ts`
- `src/candidates/candidates.service.ts`
- `src/candidates/candidates.service.spec.ts`
- `src/candidates/candidate-summary.worker.ts`
- `src/candidates/dto/upload-document.dto.ts`
- `src/candidates/dto/document-response.dto.ts`
- `src/candidates/dto/summary-response.dto.ts`
- `src/candidates/dto/generate-summary-response.dto.ts`

### Modified Files

- `src/app.module.ts` (imported `CandidatesModule`)
- `src/main.ts` (added worker startup in bootstrap)
- `README.md` (updated with Part B documentation)

---

**Implementation Date:** January 2025  
**Assessment:** TalentFlow Backend - Part B  
**Status:** Complete (code implemented, awaiting migration run and testing)
