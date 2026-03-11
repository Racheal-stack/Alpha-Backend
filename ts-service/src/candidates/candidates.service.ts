import { randomUUID } from 'crypto';
import { join } from 'path';

import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuthUser } from '../auth/auth.types';
import { CandidateDocument } from '../entities/candidate-document.entity';
import {
  CandidateSummary,
  SummaryStatus,
} from '../entities/candidate-summary.entity';
import { SampleCandidate } from '../entities/sample-candidate.entity';
import {
  SUMMARIZATION_PROVIDER,
  SummarizationProvider,
} from '../llm/summarization-provider.interface';
import { QueueService } from '../queue/queue.service';
import { DocumentResponseDto } from './dto/document-response.dto';
import { GenerateSummaryResponseDto } from './dto/generate-summary-response.dto';
import { SummaryResponseDto } from './dto/summary-response.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';

const PROMPT_VERSION = 'v1.0';

@Injectable()
export class CandidatesService {
  constructor(
    @InjectRepository(SampleCandidate)
    private readonly candidateRepository: Repository<SampleCandidate>,
    @InjectRepository(CandidateDocument)
    private readonly documentRepository: Repository<CandidateDocument>,
    @InjectRepository(CandidateSummary)
    private readonly summaryRepository: Repository<CandidateSummary>,
    private readonly queueService: QueueService,
    @Inject(SUMMARIZATION_PROVIDER)
    private readonly summarizationProvider: SummarizationProvider,
  ) {}

  async uploadDocument(
    user: AuthUser,
    candidateId: string,
    dto: UploadDocumentDto,
  ): Promise<DocumentResponseDto> {
    await this.verifyCandidateAccess(user, candidateId);

    const storageKey = this.generateStorageKey(candidateId, dto.fileName);

    const document = this.documentRepository.create({
      candidateId,
      documentType: dto.documentType,
      fileName: dto.fileName.trim(),
      storageKey,
      rawText: dto.rawText,
    });

    const saved = await this.documentRepository.save(document);

    return this.toDocumentResponse(saved);
  }

  async generateSummary(
    user: AuthUser,
    candidateId: string,
  ): Promise<GenerateSummaryResponseDto> {
    await this.verifyCandidateAccess(user, candidateId);

    const summary = this.summaryRepository.create({
      candidateId,
      status: 'pending' as SummaryStatus,
      score: null,
      strengths: null,
      concerns: null,
      summary: null,
      recommendedDecision: null,
      provider: this.summarizationProvider.providerName,
      promptVersion: PROMPT_VERSION,
      errorMessage: null,
    });

    const saved = await this.summaryRepository.save(summary);

    this.queueService.enqueue('generate-candidate-summary', {
      summaryId: saved.id,
      candidateId,
    });

    return {
      summaryId: saved.id,
      status: 'pending',
      message: 'Summary generation has been queued',
    };
  }

  async getSummaries(
    user: AuthUser,
    candidateId: string,
  ): Promise<SummaryResponseDto[]> {
    await this.verifyCandidateAccess(user, candidateId);

    const summaries = await this.summaryRepository.find({
      where: { candidateId },
      order: { createdAt: 'DESC' },
    });

    return summaries.map((s) => this.toSummaryResponse(s));
  }

  async getSummary(
    user: AuthUser,
    candidateId: string,
    summaryId: string,
  ): Promise<SummaryResponseDto> {
    await this.verifyCandidateAccess(user, candidateId);

    const summary = await this.summaryRepository.findOne({
      where: { id: summaryId, candidateId },
    });

    if (!summary) {
      throw new NotFoundException('Summary not found');
    }

    return this.toSummaryResponse(summary);
  }

  async processSummaryGeneration(summaryId: string): Promise<void> {
    const summary = await this.summaryRepository.findOne({
      where: { id: summaryId },
    });

    if (!summary) {
      throw new NotFoundException(`Summary ${summaryId} not found`);
    }

    try {
      const documents = await this.documentRepository.find({
        where: { candidateId: summary.candidateId },
        order: { uploadedAt: 'ASC' },
      });

      if (documents.length === 0) {
        throw new Error('No documents found for candidate');
      }

      const result = await this.summarizationProvider.generateCandidateSummary({
        candidateId: summary.candidateId,
        documents: documents.map((d) => d.rawText),
      });

      summary.status = 'completed';
      summary.score = result.score;
      summary.strengths = result.strengths;
      summary.concerns = result.concerns;
      summary.summary = result.summary;
      summary.recommendedDecision = result.recommendedDecision;
      summary.provider = this.summarizationProvider.providerName;
      summary.errorMessage = null;

      await this.summaryRepository.save(summary);
    } catch (error) {
      summary.status = 'failed';
      summary.errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      await this.summaryRepository.save(summary);
    }
  }

  private async verifyCandidateAccess(
    user: AuthUser,
    candidateId: string,
  ): Promise<void> {
    const candidate = await this.candidateRepository.findOne({
      where: { id: candidateId },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }

    if (candidate.workspaceId !== user.workspaceId) {
      throw new ForbiddenException('Access denied to this candidate');
    }
  }

  private generateStorageKey(candidateId: string, fileName: string): string {
    const timestamp = Date.now();
    const uuid = randomUUID();
    const ext = fileName.split('.').pop() || 'txt';
    return join('candidates', candidateId, `${timestamp}-${uuid}.${ext}`);
  }

  private toDocumentResponse(doc: CandidateDocument): DocumentResponseDto {
    return {
      id: doc.id,
      candidateId: doc.candidateId,
      documentType: doc.documentType,
      fileName: doc.fileName,
      storageKey: doc.storageKey,
      uploadedAt: doc.uploadedAt,
    };
  }

  private toSummaryResponse(summary: CandidateSummary): SummaryResponseDto {
    return {
      id: summary.id,
      candidateId: summary.candidateId,
      status: summary.status,
      score: summary.score,
      strengths: summary.strengths,
      concerns: summary.concerns,
      summary: summary.summary,
      recommendedDecision: summary.recommendedDecision,
      provider: summary.provider,
      errorMessage: summary.errorMessage,
      createdAt: summary.createdAt,
      updatedAt: summary.updatedAt,
    };
  }
}
