const ticketService = require('../services/ticketService');

function handle(handler) {
  return async (req, res, next) => {
    try {
      const ticket = await handler(req);
      return res.status(req.method === 'POST' && req.path === '/' ? 201 : 200).json({ ticket });
    } catch (error) {
      return next(error);
    }
  };
}

const create = handle((req) => ticketService.createTicket(req.user, req.body || {}));
const list = async (req, res, next) => {
  try {
    return res.json(await ticketService.listTickets(req.user, req.query));
  } catch (error) {
    return next(error);
  }
};
const myTickets = async (req, res, next) => {
  try {
    return res.json(await ticketService.listTickets(req.user, req.query, true));
  } catch (error) {
    return next(error);
  }
};
const addCollaborator = handle((req) => ticketService.addCollaborator(req.user, req.params.id, (req.body || {}).userId));
const removeCollaborator = handle((req) => ticketService.removeCollaborator(req.user, req.params.id, req.params.userId));
const getOne = handle((req) => ticketService.getTicket(req.user, req.params.id));
const getSla = async (req, res, next) => {
  try {
    return res.json(await ticketService.getTicketSla(req.user, req.params.id));
  } catch (error) {
    return next(error);
  }
};
const update = handle((req) => ticketService.updateTicket(req.user, req.params.id, req.body || {}));
const changeStatus = handle((req) => ticketService.changeStatus(req.user, req.params.id, (req.body || {}).status));
const previewStatus = async (req, res, next) => {
  try {
    const result = await ticketService.previewStatusChange(req.user, req.params.id, (req.body || {}).status);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};
const archive = handle((req) => ticketService.setArchived(req.user, req.params.id, true));
const restore = handle((req) => ticketService.setArchived(req.user, req.params.id, false));


const bulkReassign = async (req, res, next) => {
  try {
    const results = await ticketService.bulkReassign(req.user, (req.body || {}).ticketIds, (req.body || {}).assignee);
    return res.json(results);
  } catch (error) {
    return next(error);
  }
};
const bulkClose = async (req, res, next) => {
  try {
    const results = await ticketService.bulkClose(req.user, (req.body || {}).ticketIds);
    return res.json(results);
  } catch (error) {
    return next(error);
  }
};
const bulkPreview = async (req, res, next) => {
  try {
    const body = req.body || {};
    const results = await ticketService.previewBulk(req.user, body.action, body.ticketIds, body.assignee);
    return res.json(results);
  } catch (error) {
    return next(error);
  }
};

function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const exportCsv = async (req, res, next) => {
  try {
    const tickets = await ticketService.exportTickets(req.user, req.query);
    const columns = [
      ['id', (ticket) => ticket._id],
      ['subject', (ticket) => ticket.subject],
      ['description', (ticket) => ticket.description],
      ['requester', (ticket) => ticket.requester],
      ['priority', (ticket) => ticket.priority],
      ['category', (ticket) => ticket.category],
      ['status', (ticket) => ticket.status],
      ['assignee', (ticket) => ticket.assignee],
      ['collaborators', (ticket) => (ticket.collaborators || []).join(';')],
      ['createdAt', (ticket) => ticket.createdAt],
      ['updatedAt', (ticket) => ticket.updatedAt],
    ];
    const rows = [columns.map(([name]) => csvCell(name)).join(',')];
    for (const ticket of tickets) {
      rows.push(columns.map(([, getValue]) => csvCell(getValue(ticket))).join(','));
    }
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="tickets.csv"');
    return res.send(rows.join('\r\n'));
  } catch (error) {
    return next(error);
  }
};
module.exports = { create, list, myTickets, exportCsv, bulkReassign, bulkClose, bulkPreview, getOne, getSla, update, changeStatus, previewStatus, addCollaborator, removeCollaborator, archive, restore };



