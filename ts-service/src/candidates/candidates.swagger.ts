import { applyDecorators } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';

import { DocumentResponseDto } from './dto/document-response.dto';
import { GenerateSummaryResponseDto } from './dto/generate-summary-response.dto';
import { SummaryResponseDto } from './dto/summary-response.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';

export function CandidatesControllerDocs(): ClassDecorator {
  return applyDecorators(ApiTags('candidates'), ApiSecurity('x-workspace-id'), ApiSecurity('x-user-id'));
}

export function UploadDocumentDocs(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: '⬆ STEP 1 — Upload candidate document',
      description:
        'Upload a resume, cover letter, or other document for a candidate. Run this first before generating a summary.',
    }),
    ApiCreatedResponse({
      description: 'Document uploaded successfully',
      type: DocumentResponseDto,
    }),
    ApiParam({
      name: 'candidateId',
      required: true,
      example: 'candidate-1',
      description: 'Candidate ID (must exist in your workspace)',
    }),
    ApiBody({
      type: UploadDocumentDto,
      examples: {
        resumeSample: {
          summary: 'Resume upload example',
          value: {
            documentType: 'resume',
            fileName: 'john_resume.pdf',
            rawText: 'Senior Backend Engineer with 5 years experience in Node.js and NestJS.',
          },
        },
      },
    }),
    ApiNotFoundResponse({ description: 'Candidate not found' }),
    ApiForbiddenResponse({ description: 'Access denied to this candidate (different workspace)' }),
  );
}

export function GenerateSummaryDocs(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: '⚙ STEP 2 — Generate candidate summary',
      description:
        'Queue async LLM-based summary generation. Returns a summaryId in the response — copy it for use in STEP 4. Processing takes ~2-3 seconds in the background.',
    }),
    ApiAcceptedResponse({
      description: 'Summary generation queued',
      type: GenerateSummaryResponseDto,
    }),
    ApiParam({
      name: 'candidateId',
      required: true,
      example: 'candidate-1',
      description: 'Candidate ID to generate summary for',
    }),
    ApiNotFoundResponse({ description: 'Candidate not found' }),
    ApiForbiddenResponse({ description: 'Access denied to this candidate (different workspace)' }),
  );
}

export function ListSummariesDocs(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: '📋 STEP 3 — List candidate summaries',
      description:
        'Retrieve all summaries for a candidate. Wait 2-3 seconds after STEP 2, then call this to confirm status changed from pending → completed. Copy a summaryId from the response to use in STEP 4.',
    }),
    ApiOkResponse({
      description: 'List of summaries',
      type: [SummaryResponseDto],
    }),
    ApiParam({
      name: 'candidateId',
      required: true,
      example: 'candidate-1',
      description: 'Candidate ID to list summaries for',
    }),
    ApiNotFoundResponse({ description: 'Candidate not found' }),
    ApiForbiddenResponse({ description: 'Access denied to this candidate (different workspace)' }),
  );
}

export function GetSummaryDocs(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: '🔍 STEP 4 — Get single summary',
      description:
        'Retrieve full details of a specific summary. Use the summaryId returned from STEP 2 (generate response) or copied from STEP 3 (list response). Do NOT use the placeholder — it will always return 404.',
    }),
    ApiOkResponse({
      description: 'Summary details',
      type: SummaryResponseDto,
    }),
    ApiParam({
      name: 'candidateId',
      required: true,
      example: 'candidate-1',
      description: 'Candidate ID',
    }),
    ApiParam({
      name: 'summaryId',
      required: true,
      description:
        '⚠ Paste the real summaryId from STEP 2 generate response or STEP 3 list response. The Swagger placeholder is not a real ID.',
    }),
    ApiNotFoundResponse({ description: 'Candidate or summary not found' }),
    ApiForbiddenResponse({ description: 'Access denied to this candidate (different workspace)' }),
  );
}