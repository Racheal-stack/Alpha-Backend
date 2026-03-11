import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import { DocumentType } from '../../entities/candidate-document.entity';

export class UploadDocumentDto {
  @ApiProperty({
    example: 'resume',
    enum: ['resume', 'cover_letter', 'portfolio', 'other'],
    description: 'Type of candidate document',
  })
  @IsEnum(['resume', 'cover_letter', 'portfolio', 'other'])
  @IsNotEmpty()
  documentType!: DocumentType;

  @ApiProperty({
    example: 'john_resume.pdf',
    maxLength: 255,
    description: 'Original document file name',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @ApiProperty({
    example:
      'Senior Backend Engineer with 5 years experience in Node.js and NestJS.',
    description: 'Extracted or raw text content of the document',
  })
  @IsString()
  @IsNotEmpty()
  rawText!: string;
}
