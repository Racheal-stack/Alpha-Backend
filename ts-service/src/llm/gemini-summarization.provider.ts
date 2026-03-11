import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenerativeAI } from '@google/generative-ai';

import {
  CandidateSummaryInput,
  CandidateSummaryResult,
  SummarizationProvider,
} from './summarization-provider.interface';

@Injectable()
export class GeminiSummarizationProvider implements SummarizationProvider {
  readonly providerName = 'gemini-2.0-flash';
  private readonly logger = new Logger(GeminiSummarizationProvider.name);
  private readonly genAI: GoogleGenerativeAI;
  private readonly model = 'gemini-2.0-flash';

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY environment variable is required for GeminiSummarizationProvider',
      );
    }
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async generateCandidateSummary(
    input: CandidateSummaryInput,
  ): Promise<CandidateSummaryResult> {
    try {
      const model = this.genAI.getGenerativeModel({ model: this.model });

      const prompt = this.buildPrompt(input);
      const result = await model.generateContent(prompt);
      const responseText = result.response.text();

      return this.parseResponse(responseText, input.candidateId);
    } catch (error) {
      this.logger.error(
        `Failed to generate summary for candidate ${input.candidateId}:`,
        error,
      );
      throw error;
    }
  }

  private buildPrompt(input: CandidateSummaryInput): string {
    const documentContent = input.documents.join('\n---\n');

    return `You are an expert HR recruiter analyzing candidate documents. Based on the following documents for candidate ${input.candidateId}, provide a structured JSON analysis with these exact fields:

{
  "score": <number 0-100 representing overall candidacy>,
  "strengths": [<array of 2-3 key strengths as strings>],
  "concerns": [<array of 1-2 concern areas as strings>],
  "summary": "<1-2 sentence summary of candidate fit>",
  "recommendedDecision": "<one of: 'advance', 'hold', or 'reject'>"
}

CANDIDATE DOCUMENTS:
${documentContent}

IMPORTANT:
- Return ONLY valid JSON, no markdown or extra text
- Score should reflect overall qualifications (0-100)
- Strengths should highlight key competencies
- Concerns should note any gaps or areas needing clarification
- recommendedDecision should be 'advance' for strong candidates, 'hold' for borderline, 'reject' for poor fit
- All fields are mandatory`;
  }

  private parseResponse(
    responseText: string,
    candidateId: string,
  ): CandidateSummaryResult {
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      if (
        typeof parsed.score !== 'number' ||
        !Array.isArray(parsed.strengths) ||
        !Array.isArray(parsed.concerns) ||
        typeof parsed.summary !== 'string' ||
        !['advance', 'hold', 'reject'].includes(parsed.recommendedDecision)
      ) {
        throw new Error('Invalid response structure');
      }

      return {
        score: Math.min(100, Math.max(0, parsed.score)),
        strengths: parsed.strengths.slice(0, 5),
        concerns: parsed.concerns.slice(0, 5),
        summary: parsed.summary,
        recommendedDecision: parsed.recommendedDecision,
      };
    } catch (error) {
      this.logger.error(
        `Failed to parse Gemini response for candidate ${candidateId}:`,
        responseText,
      );
      throw new Error(
        `Invalid LLM response format: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}
