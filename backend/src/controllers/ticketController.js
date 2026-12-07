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
const update = handle((req) => ticketService.updateTicket(req.user, req.params.id, req.body || {}));
const changeStatus = handle((req) => ticketService.changeStatus(req.user, req.params.id, (req.body || {}).status));
const archive = handle((req) => ticketService.setArchived(req.user, req.params.id, true));
const restore = handle((req) => ticketService.setArchived(req.user, req.params.id, false));

module.exports = { create, list, myTickets, getOne, update, changeStatus, addCollaborator, removeCollaborator, archive, restore };


