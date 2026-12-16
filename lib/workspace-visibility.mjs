// B-26: a workspace is a shared space, said explicitly at invitation time.
// One hard boundary on top: a `reader` never reads another member's
// conversations (including legacy conversations with no recorded owner).
// Editors/admins/owner keep the shared view the invitation warning states.
export const INVITE_VISIBILITY_WARNING = 'Attention : cet espace est partagé. La personne invitée verra les projets, fichiers et créations de l’espace. Un membre en lecture seule ne voit pas les conversations des autres ; les rôles éditeur, approbateur et admin les voient.';
export function conversationHiddenFrom(resource, role, userId) {
  if (!resource || resource.kind !== 'conversation' || role !== 'reader') return false;
  const ownerId = resource.data && typeof resource.data === 'object' ? resource.data.ownerId : undefined;
  return ownerId !== userId;
}
