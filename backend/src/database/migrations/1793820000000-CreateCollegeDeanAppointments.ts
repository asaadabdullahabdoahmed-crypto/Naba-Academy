import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCollegeDeanAppointments1793820000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE college_dean_appointments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      college_id uuid NOT NULL REFERENCES colleges(id),
      user_id uuid NOT NULL REFERENCES users(id),
      appointed_by uuid NOT NULL REFERENCES users(id),
      appointed_at timestamptz NOT NULL DEFAULT now(),
      ended_at timestamptz,
      ended_by uuid REFERENCES users(id),
      end_reason text
    )`);
    await q.query('CREATE UNIQUE INDEX uq_dean_college_active ON college_dean_appointments(college_id) WHERE ended_at IS NULL');
    await q.query('CREATE UNIQUE INDEX uq_dean_user_active ON college_dean_appointments(user_id) WHERE ended_at IS NULL');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM college_dean_appointments) THEN RAISE EXCEPTION 'Dean appointment history exists'; END IF; END $$`);
    await q.query('DROP TABLE college_dean_appointments');
  }
}
