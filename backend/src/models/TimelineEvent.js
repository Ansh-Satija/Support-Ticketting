const mongoose = require('mongoose');

const timelineEventSchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true, immutable: true },
    type: { type: String, required: true, immutable: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    from: { type: mongoose.Schema.Types.Mixed, default: null, immutable: true },
    to: { type: mongoose.Schema.Types.Mixed, default: null, immutable: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: () => ({}), immutable: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

timelineEventSchema.index({ ticketId: 1, createdAt: 1 });

module.exports = mongoose.model('TimelineEvent', timelineEventSchema);
