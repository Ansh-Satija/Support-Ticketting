const replyService = require('../services/replyService');

async function addReply(req, res, next) {
  try {
    const reply = await replyService.addReply(req.user, req.params.id, req.body || {});
    return res.status(201).json({ reply });
  } catch (error) {
    return next(error);
  }
}

async function getReplies(req, res, next) {
  try {
    const replies = await replyService.getReplies(req.user, req.params.id);
    return res.json({ replies });
  } catch (error) {
    return next(error);
  }
}

async function getTimeline(req, res, next) {
  try {
    const events = await replyService.getTimeline(req.user, req.params.id);
    return res.json({ events });
  } catch (error) {
    return next(error);
  }
}

module.exports = { addReply, getReplies, getTimeline };
