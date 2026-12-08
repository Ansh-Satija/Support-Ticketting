const mongoose = require('mongoose');

const replySchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true, immutable: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    body: { type: String, required: true, trim: true, immutable: true },
    isInternal: { type: Boolean, required: true, default: false, immutable: true },
    fromCustomer: { type: Boolean, required: true, default: false, immutable: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

replySchema.index({ ticketId: 1, createdAt: 1 });

module.exports = mongoose.model('Reply', replySchema);

