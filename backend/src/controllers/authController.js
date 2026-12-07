const authService = require('../services/authService');

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const result = await authService.login(email, password);
    if (!result) return res.status(401).json({ message: 'Invalid email or password.' });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = { login };
