import { randomUUID } from 'crypto';

import { Injectable } from '@nestjs/common';

export interface EnqueuedJob<TPayload = unknown> {
  id: string;
  name: string;
  payload: TPayload;
  enqueuedAt: string;
}

@Injectable()
export class QueueService {
  private readonly jobs: EnqueuedJob[] = [];

  enqueue<TPayload>(name: string, payload: TPayload): EnqueuedJob<TPayload> {
    const job: EnqueuedJob<TPayload> = {
      id: randomUUID(),
      name,
      payload,
      enqueuedAt: new Date().toISOString(),
    };

    this.jobs.push(job);
    return job;
  }

  getQueuedJobs(): readonly EnqueuedJob[] {
    return this.jobs;
  }

  dequeueByName<TPayload = unknown>(name: string): EnqueuedJob<TPayload> | null {
    const jobIndex = this.jobs.findIndex((job) => job.name === name);
    if (jobIndex === -1) {
      return null;
    }

    const [job] = this.jobs.splice(jobIndex, 1);
    return job as EnqueuedJob<TPayload>;
  }
}
