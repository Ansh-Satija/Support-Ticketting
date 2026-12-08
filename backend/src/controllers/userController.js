const userService = require('../services/userService');

async function listAgents(_req, res, next) {
  try {
    return res.json({ agents: await userService.listAgents() });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listAgents };
