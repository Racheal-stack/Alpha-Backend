import { Injectable, Logger } from '@nestjs/common';

import { EnqueuedJob, QueueService } from '../queue/queue.service';
import { CandidatesService } from './candidates.service';

interface SummaryGenerationPayload {
  summaryId: string;
  candidateId: string;
}

@Injectable()
export class CandidateSummaryWorker {
  private readonly logger = new Logger(CandidateSummaryWorker.name);
  private intervalId: NodeJS.Timeout | null = null;

  constructor(
    private readonly candidatesService: CandidatesService,
    private readonly queueService: QueueService,
  ) {}

  startProcessing(intervalMs = 2000): void {
    if (this.intervalId) {
      this.logger.warn('Worker already running');
      return;
    }

    this.logger.log(`Starting worker with ${intervalMs}ms interval`);

    this.intervalId = setInterval(() => {
      void this.processNextJob();
    }, intervalMs);
  }

  stopProcessing(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.logger.log('Worker stopped');
    }
  }

  private async processNextJob(): Promise<void> {
    const summaryJob =
      this.queueService.dequeueByName<SummaryGenerationPayload>(
        'generate-candidate-summary',
      );

    if (!summaryJob) {
      return;
    }

    await this.processSummaryJob(summaryJob);
  }

  private async processSummaryJob(
    job: EnqueuedJob<SummaryGenerationPayload>,
  ): Promise<void> {
    const { summaryId, candidateId } = job.payload;

    this.logger.log(
      `Processing summary generation for candidate ${candidateId}, summary ${summaryId}`,
    );

    try {
      await this.candidatesService.processSummaryGeneration(summaryId);
      this.logger.log(`Successfully processed summary ${summaryId}`);
    } catch (error) {
      this.logger.error(
        `Failed to process summary ${summaryId}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
