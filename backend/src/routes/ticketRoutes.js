const express = require('express');
const authenticate = require('../middleware/authenticate');
const ticketController = require('../controllers/ticketController');
const replyController = require('../controllers/replyController');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();
router.use(authenticate);
router.post('/', ticketController.create);
router.get('/', ticketController.list);
router.get('/export.csv', ticketController.exportCsv);
router.get('/alerts', dashboardController.getAlerts);
router.post('/bulk/preview', ticketController.bulkPreview);
router.post('/bulk/reassign', ticketController.bulkReassign);
router.post('/bulk/close', ticketController.bulkClose);
router.get('/my', ticketController.myTickets);
router.post('/:id/collaborators', ticketController.addCollaborator);
router.delete('/:id/collaborators/:userId', ticketController.removeCollaborator);
router.post('/:id/replies', replyController.addReply);
router.post('/:id/alerts/acknowledge', dashboardController.acknowledgeAlert);
router.get('/:id/replies', replyController.getReplies);
router.get('/:id/timeline', replyController.getTimeline);
router.get('/:id/sla', ticketController.getSla);
router.get('/:id', ticketController.getOne);
router.patch('/:id', ticketController.update);
router.post('/:id/status/preview', ticketController.previewStatus);
router.patch('/:id/status', ticketController.changeStatus);
router.post('/:id/archive', ticketController.archive);
router.post('/:id/restore', ticketController.restore);

module.exports = router;




