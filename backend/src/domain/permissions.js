function canActOnTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (user.role === 'supervisor') return true;
  if (user.role !== 'agent') return false;

  const userId = String(user.id || user._id);
  const assigneeId = ticket.assignee ? String(ticket.assignee._id || ticket.assignee) : null;
  const collaborators = ticket.collaborators || [];
  return assigneeId === userId || collaborators.some((id) => String(id._id || id) === userId);
}

module.exports = { canActOnTicket };
