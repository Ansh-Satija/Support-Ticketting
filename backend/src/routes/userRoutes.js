const express = require('express');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const userController = require('../controllers/userController');

const router = express.Router();
router.get('/agents', authenticate, userController.listAgents);
router.use(authenticate, requireRole('supervisor'));

module.exports = router;
