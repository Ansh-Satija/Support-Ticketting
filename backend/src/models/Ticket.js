const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    requester: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ['urgent', 'high', 'medium', 'low'],
      required: true,
      default: 'medium',
    },
    category: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['new', 'open', 'pending', 'resolved', 'closed'],
      default: 'new',
      required: true,
    },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    archived: { type: Boolean, default: false, index: true },
    closedAt: { type: Date, default: null },
    slaConsumedMs: { type: Number, default: 0, min: 0 },
    slaRunningSince: { type: Date, default: Date.now },
    slaAlertAcknowledgedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ticketSchema.index({ status: 1, archived: 1, updatedAt: -1 });
ticketSchema.index({ priority: 1, archived: 1, createdAt: -1 });
ticketSchema.index({ assignee: 1, archived: 1, createdAt: -1 });
ticketSchema.index({ collaborators: 1, archived: 1, createdAt: -1 });
ticketSchema.index({ archived: 1, status: 1, slaAlertAcknowledgedAt: 1 });
ticketSchema.index({ subject: 'text', description: 'text' }, { name: 'ticket_subject_description_text' });

module.exports = mongoose.model('Ticket', ticketSchema);


