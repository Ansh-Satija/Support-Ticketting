const mongoose = require('mongoose');

function getMongoUri() {
  const rawUri = process.env.MONGODB_URI || process.env.ATLAS_DB_URL;
  if (!rawUri) {
    throw new Error('Set MONGODB_URI or ATLAS_DB_URL in the server environment.');
  }

  return rawUri
    .replace('<username>', encodeURIComponent(process.env.ATLAS_DB_USERNAME || ''))
    .replace('<password>', encodeURIComponent(process.env.ATLAS_DB_PASSWORD || ''));
}

async function connectDatabase() {
  await mongoose.connect(getMongoUri());
}

module.exports = { connectDatabase, getMongoUri };
