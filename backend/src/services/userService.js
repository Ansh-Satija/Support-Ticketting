const User = require('../models/User');

async function listAgents() {
  return User.find({ role: 'agent' }).select('_id email').sort({ email: 1 }).lean();
}

module.exports = { listAgents };
