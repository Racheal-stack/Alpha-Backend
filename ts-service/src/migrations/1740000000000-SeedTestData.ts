import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedTestData1740000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO sample_workspaces (id, name, created_at)
      VALUES 
        ('workspace-1', 'Alpha Recruiting', NOW()),
        ('workspace-2', 'Beta Talent', NOW()),
        ('workspace-3', 'Gamma Staffing', NOW())
      ON CONFLICT (id) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO sample_candidates (id, workspace_id, full_name, email, created_at)
      VALUES 
        ('candidate-1', 'workspace-1', 'John Doe', 'john.doe@example.com', NOW()),
        ('candidate-2', 'workspace-1', 'Jane Smith', 'jane.smith@example.com', NOW()),
        ('candidate-3', 'workspace-2', 'Alice Johnson', 'alice.johnson@example.com', NOW()),
        ('candidate-4', 'workspace-2', 'Bob Wilson', 'bob.wilson@example.com', NOW()),
        ('candidate-5', 'workspace-3', 'Carol Martinez', 'carol.martinez@example.com', NOW())
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM sample_candidates 
      WHERE id IN ('candidate-1', 'candidate-2', 'candidate-3', 'candidate-4', 'candidate-5');
    `);

    await queryRunner.query(`
      DELETE FROM sample_workspaces 
      WHERE id IN ('workspace-1', 'workspace-2', 'workspace-3');
    `);
  }
}
