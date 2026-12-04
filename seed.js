// ============================================================================
// seed.js - Seed Script
// Delegated to init-db.js for unified database initialization and seeding
// ============================================================================

const { runSeed } = require('./init-db.js');

runSeed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
