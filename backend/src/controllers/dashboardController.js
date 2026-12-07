const dashboardService = require('../services/dashboardService');

async function getDashboard(req, res, next) {
  try {
    return res.json(await dashboardService.getDashboard(req.user));
  } catch (error) {
    return next(error);
  }
}

async function getAlerts(req, res, next) {
  try {
    return res.json(await dashboardService.getAlerts(req.user));
  } catch (error) {
    return next(error);
  }
}

async function acknowledgeAlert(req, res, next) {
  try {
    const ticket = await dashboardService.acknowledgeAlert(req.user, req.params.id);
    return res.json({ acknowledged: true, ticketId: ticket.id, acknowledgedAt: ticket.slaAlertAcknowledgedAt });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getDashboard, getAlerts, acknowledgeAlert };
