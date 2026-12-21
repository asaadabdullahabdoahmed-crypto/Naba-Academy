// Isolate ordinary Jest tests from external databases.
// PostgreSQL integration tests must use a separate,
// explicitly configured isolated database.

process.env.NODE_ENV = 'test';

process.env.DATABASE_URL =
  'postgresql://test_user:test_password@127.0.0.1:5432/naba_test';

process.env.DATABASE_SSL = 'false';
process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'true';
