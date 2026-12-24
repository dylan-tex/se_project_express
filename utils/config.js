const { NODE_ENV, JWT_SECRET: environmentSecret } = process.env;

if (NODE_ENV === 'production' && !environmentSecret) {
  throw new Error('JWT_SECRET must be set in production');
}

// For local development and the course tests only. Use an environment secret in production.
const JWT_SECRET =
  environmentSecret || 'wtwr-development-only-jwt-secret-not-for-production';

module.exports = {
  JWT_SECRET,
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/wtwr_db',
};
