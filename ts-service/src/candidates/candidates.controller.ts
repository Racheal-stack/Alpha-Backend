import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/auth-user.decorator';
import { AuthUser } from '../auth/auth.types';
import { FakeAuthGuard } from '../auth/fake-auth.guard';
import { CandidatesService } from './candidates.service';
import {
  CandidatesControllerDocs,
  GenerateSummaryDocs,
  GetSummaryDocs,
  ListSummariesDocs,
  UploadDocumentDocs,
} from './candidates.swagger';
import { DocumentResponseDto } from './dto/document-response.dto';
import { GenerateSummaryResponseDto } from './dto/generate-summary-response.dto';
import { SummaryResponseDto } from './dto/summary-response.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';

@Controller('candidates')
@UseGuards(FakeAuthGuard)
@CandidatesControllerDocs()
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Post(':candidateId/documents')
  @HttpCode(HttpStatus.CREATED)
  @UploadDocumentDocs()
  async uploadDocument(
    @CurrentUser() user: AuthUser,
    @Param('candidateId') candidateId: string,
    @Body() dto: UploadDocumentDto,
  ): Promise<DocumentResponseDto> {
    return this.candidatesService.uploadDocument(user, candidateId, dto);
  }

  @Post(':candidateId/summaries/generate')
  @HttpCode(HttpStatus.ACCEPTED)
  @GenerateSummaryDocs()
  async generateSummary(
    @CurrentUser() user: AuthUser,
    @Param('candidateId') candidateId: string,
  ): Promise<GenerateSummaryResponseDto> {
    return this.candidatesService.generateSummary(user, candidateId);
  }

  @Get(':candidateId/summaries')
  @ListSummariesDocs()
  async getSummaries(
    @CurrentUser() user: AuthUser,
    @Param('candidateId') candidateId: string,
  ): Promise<SummaryResponseDto[]> {
    return this.candidatesService.getSummaries(user, candidateId);
  }

  @Get(':candidateId/summaries/:summaryId')
  @GetSummaryDocs()
  async getSummary(
    @CurrentUser() user: AuthUser,
    @Param('candidateId') candidateId: string,
    @Param('summaryId') summaryId: string,
  ): Promise<SummaryResponseDto> {
    return this.candidatesService.getSummary(user, candidateId, summaryId);
  }
}
