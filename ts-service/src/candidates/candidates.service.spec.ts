import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuthUser } from '../auth/auth.types';
import { CandidateDocument } from '../entities/candidate-document.entity';
import { CandidateSummary } from '../entities/candidate-summary.entity';
import { SampleCandidate } from '../entities/sample-candidate.entity';
import {
  CandidateSummaryResult,
  SUMMARIZATION_PROVIDER,
  SummarizationProvider,
} from '../llm/summarization-provider.interface';
import { QueueService } from '../queue/queue.service';
import { CandidatesService } from './candidates.service';

describe('CandidatesService', () => {
  let service: CandidatesService;
  let candidateRepository: jest.Mocked<Repository<SampleCandidate>>;
  let documentRepository: jest.Mocked<Repository<CandidateDocument>>;
  let summaryRepository: jest.Mocked<Repository<CandidateSummary>>;
  let queueService: jest.Mocked<QueueService>;
  let summarizationProvider: jest.Mocked<SummarizationProvider>;

  const mockUser: AuthUser = {
    userId: 'user-1',
    workspaceId: 'workspace-1',
  };

  const mockCandidate: SampleCandidate = {
    id: 'candidate-1',
    workspaceId: 'workspace-1',
    fullName: 'John Doe',
    email: 'john@example.com',
    createdAt: new Date(),
    workspace: {} as any,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CandidatesService,
        {
          provide: getRepositoryToken(SampleCandidate),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(CandidateDocument),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(CandidateSummary),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: QueueService,
          useValue: {
            enqueue: jest.fn(),
          },
        },
        {
          provide: SUMMARIZATION_PROVIDER,
          useValue: {
            providerName: 'fake-summarization',
            generateCandidateSummary: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CandidatesService>(CandidatesService);
    candidateRepository = module.get(getRepositoryToken(SampleCandidate));
    documentRepository = module.get(getRepositoryToken(CandidateDocument));
    summaryRepository = module.get(getRepositoryToken(CandidateSummary));
    queueService = module.get(QueueService);
    summarizationProvider = module.get(SUMMARIZATION_PROVIDER);
  });

  describe('uploadDocument', () => {
    it('should upload document for valid candidate in same workspace', async () => {
      candidateRepository.findOne.mockResolvedValue(mockCandidate);

      const mockDocument: CandidateDocument = {
        id: 'doc-1',
        candidateId: 'candidate-1',
        documentType: 'resume',
        fileName: 'resume.pdf',
        storageKey: 'candidates/candidate-1/123-uuid.pdf',
        rawText: 'Resume content',
        uploadedAt: new Date(),
        candidate: mockCandidate,
      };

      documentRepository.create.mockReturnValue(mockDocument as any);
      documentRepository.save.mockResolvedValue(mockDocument);

      const result = await service.uploadDocument(mockUser, 'candidate-1', {
        documentType: 'resume',
        fileName: 'resume.pdf',
        rawText: 'Resume content',
      });

      expect(result.id).toBe('doc-1');
      expect(result.documentType).toBe('resume');
    });

    it('should throw NotFoundException when candidate does not exist', async () => {
      candidateRepository.findOne.mockResolvedValue(null);

      await expect(
        service.uploadDocument(mockUser, 'candidate-999', {
          documentType: 'resume',
          fileName: 'resume.pdf',
          rawText: 'Content',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for candidate in different workspace', async () => {
      const otherWorkspaceCandidate = { ...mockCandidate, workspaceId: 'workspace-2' };
      candidateRepository.findOne.mockResolvedValue(otherWorkspaceCandidate);

      await expect(
        service.uploadDocument(mockUser, 'candidate-1', {
          documentType: 'resume',
          fileName: 'resume.pdf',
          rawText: 'Content',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('generateSummary', () => {
    it('should queue summary generation and return pending status', async () => {
      candidateRepository.findOne.mockResolvedValue(mockCandidate);

      const mockSummary: CandidateSummary = {
        id: 'summary-1',
        candidateId: 'candidate-1',
        status: 'pending',
        score: null,
        strengths: null,
        concerns: null,
        summary:null,
        recommendedDecision: null,
        provider: 'fake-summarization',
        promptVersion: 'v1.0',
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        candidate: mockCandidate,
      };

      summaryRepository.create.mockReturnValue(mockSummary as any);
      summaryRepository.save.mockResolvedValue(mockSummary);
      queueService.enqueue.mockReturnValue({} as any);

      const result = await service.generateSummary(mockUser, 'candidate-1');

      expect(result.summaryId).toBe('summary-1');
      expect(result.status).toBe('pending');
      expect(queueService.enqueue).toHaveBeenCalledWith('generate-candidate-summary', {
        summaryId: 'summary-1',
        candidateId: 'candidate-1',
      });
    });
  });

  describe('processSummaryGeneration', () => {
    it('should complete summary using documents and provider', async () => {
      const mockSummary: CandidateSummary = {
        id: 'summary-1',
        candidateId: 'candidate-1',
        status: 'pending',
        score: null,
        strengths: null,
        concerns: null,
        summary: null,
        recommendedDecision: null,
        provider: 'fake-summarization',
        promptVersion: 'v1.0',
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        candidate: mockCandidate,
      };

      const mockDocs: CandidateDocument[] = [
        {
          id: 'doc-1',
          candidateId: 'candidate-1',
          documentType: 'resume',
          fileName: 'resume.pdf',
          storageKey: 'storage/doc-1',
          rawText: 'Resume text',
          uploadedAt: new Date(),
          candidate: mockCandidate,
        },
      ];

      const mockResult: CandidateSummaryResult = {
        score: 85,
        strengths: ['Strong communication', 'Relevant experience'],
        concerns: ['Limited system design exposure'],
        summary: 'Strong candidate overall',
        recommendedDecision: 'advance',
      };

      summaryRepository.findOne.mockResolvedValue(mockSummary);
      documentRepository.find.mockResolvedValue(mockDocs);
      summarizationProvider.generateCandidateSummary.mockResolvedValue(mockResult);
      summaryRepository.save.mockResolvedValue({
        ...mockSummary,
        status: 'completed',
        ...mockResult,
      });

      await service.processSummaryGeneration('summary-1');

      expect(summarizationProvider.generateCandidateSummary).toHaveBeenCalledWith({
        candidateId: 'candidate-1',
        documents: ['Resume text'],
      });

      expect(summaryRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          score: 85,
          recommendedDecision: 'advance',
        }),
      );
    });

    it('should mark summary as failed on error', async () => {
      const mockSummary: CandidateSummary = {
        id: 'summary-1',
        candidateId: 'candidate-1',
        status: 'pending',
        score: null,
        strengths: null,
        concerns: null,
        summary: null,
        recommendedDecision: null,
        provider: 'fake-summarization',
        promptVersion: 'v1.0',
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        candidate: mockCandidate,
      };

      summaryRepository.findOne.mockResolvedValue(mockSummary);
      documentRepository.find.mockResolvedValue([]);

      summaryRepository.save.mockResolvedValue(mockSummary);

      // Failure is persisted to DB gracefully — worker should NOT crash
      await service.processSummaryGeneration('summary-1');

      expect(summaryRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'failed',
          errorMessage: 'No documents found for candidate',
        }),
      );
    });
  });
});
