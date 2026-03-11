export class SummaryResponseDto {
  id!: string;
  candidateId!: string;
  status!: string;
  score!: number | null;
  strengths!: string[] | null;
  concerns!: string[] | null;
  summary!: string | null;
  recommendedDecision!: string | null;
  provider!: string | null;
  errorMessage!: string | null;
  createdAt!: Date;
  updatedAt!: Date;
}
