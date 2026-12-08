const express = require('express');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const userController = require('../controllers/userController');

const router = express.Router();
router.use(authenticate, requireRole('supervisor'));
router.get('/agents', userController.listAgents);

module.exports = router;
