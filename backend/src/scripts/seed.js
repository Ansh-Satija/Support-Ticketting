require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDatabase } = require('../config/database');
const User = require('../models/User');

const accounts = [
  { email: 'supervisor@example.com', role: 'supervisor' },
  { email: 'agent1@example.com', role: 'agent' },
  { email: 'agent2@example.com', role: 'agent' },
  { email: 'agent3@example.com', role: 'agent' },
];

async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password === 'replace-with-a-strong-demo-password') {
    throw new Error('Set SEED_PASSWORD to a strong password before seeding.');
  }

  await connectDatabase();
  const passwordHash = await bcrypt.hash(password, 12);
  for (const account of accounts) {
    await User.updateOne(
      { email: account.email },
      { $setOnInsert: { ...account, passwordHash } },
      { upsert: true }
    );
  }
  console.log(`Seeded ${accounts.length} accounts. The seed password comes from SEED_PASSWORD.`);
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
