// What goes when an account is erased; used by the admin page and by a restored copy.
const works = '(SELECT id FROM entregas_turma WHERE aluno_id=?1)';
export const ERASE = [
  // The teacher's notices carry the pupil's name. First, while the deliveries and the name are still there.
  `avisos WHERE (rota IN(SELECT '#/correcao/'||id FROM entregas_turma WHERE aluno_id=?1) OR rota='#/correcoes' AND titulo=(SELECT name FROM "user" WHERE id=?1)||' pediu um retorno')`,
  'ai_school_attempts WHERE delivery_id IN ' + works, 'ai_school_review_versions WHERE delivery_id IN ' + works,
  "versoes WHERE chave IN(SELECT 'correcao:'||id FROM entregas_turma WHERE aluno_id=?1)", // remarks quote the pupil's text
  ...['access_join_attempts', 'ai_reservations', 'ai_user_day', 'privacy_events', 'privacy_preferences', 'turma_membros', 'turma_pedidos', 'historico', 'vocabulario', 'rascunhos', 'uso_diario', 'professores'].map(t => t + ' WHERE user_id=?1'),
  'convites WHERE email=(SELECT email FROM "user" WHERE id=?1)',
  '"user" WHERE id=?1', // the rest cascades
  'privacy_requests WHERE user_id=?1' // last: the admin's condition reads it
];
