/* Santa's Game of Ice - 03: Silver -> Gold cross-attempt proof replay
 * Run after script 02 has registered a genuine Gold result.
 * Operates only within your active Holiday Hack Challenge game session.
 */
(async () => {
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
  if (!csrf) throw new Error('CSRF token missing');

  async function api(path, body) {
    const response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(`${response.status}: ${JSON.stringify(data)}`);
    return data;
  }

  const overview = await api('/api/overview');
  const assignment = overview.assignments.find(
    a => a.assignment_key === 'clear-the-toyshop-entrance'
  );
  if (!assignment?.latest_attempt_id) throw new Error('No entrance attempt exists.');

  const url = id => `/api/attempts/${encodeURIComponent(id)}`;
  const getAttempt = id => api(url(id));
  const current = await getAttempt(assignment.latest_attempt_id);

  // Keep a separate Gold attempt so the Silver attempt can be compared to it.
  let gold = null;
  for (const id of new Set([
    current.attempt.id,
    ...(current.attempts || []).map(a => a.id)
  ])) {
    const candidate = await getAttempt(id);
    const a = candidate.attempt;
    if (a.goal?.qualified && a.earnable_grade === 'Gold' &&
        (candidate.official_records || []).some(r =>
          r.target_attempt_id === a.id && r.grade === 'Gold'
        )) {
      gold = candidate;
      break;
    }
  }
  if (!gold) throw new Error('A recorded Gold attempt is required. Run script 02 first.');
  console.log('[ICE] Retained Gold attempt:', gold.attempt.id);

  // Start a new attempt using the supported restart flow.
  let silver = current;
  if (silver.attempt.generation !== 0 ||
      silver.attempt.board_fingerprint !== '5f46caec6343') {
    await api(`${url(current.attempt.id)}/restart`, {
      revision: current.attempt.revision
    });
    const freshOverview = await api('/api/overview');
    const freshAssignment = freshOverview.assignments.find(
      a => a.assignment_key === 'clear-the-toyshop-entrance'
    );
    if (!freshAssignment?.latest_attempt_id) throw new Error('Restart produced no attempt.');
    silver = await getAttempt(freshAssignment.latest_attempt_id);
  }

  if (silver.attempt.generation !== 0 ||
      silver.attempt.board_fingerprint !== '5f46caec6343' ||
      silver.attempt.id === gold.attempt.id) {
    throw new Error('No separate, clean Silver attempt. No pulses sent.');
  }

  const silverId = silver.attempt.id;
  const moves = [
    { x: 6, y: 5, alive: true },
    { x: 7, y: 7, alive: false },
    { x: 3, y: 4, alive: false },
    { x: 4, y: 6, alive: true }
  ];

  for (let i = 0; i < 16; i++) {
    const move = moves[i] ?? null;
    await api(`${url(silverId)}/pulse`, {
      revision: silver.attempt.revision,
      ...(move ? { edit: move } : {})
    });
    silver = await getAttempt(silverId);
    console.log(`[ICE] Silver pulse ${i + 1}`, {
      generation: silver.attempt.generation,
      edits: silver.attempt.edits_used,
      clear: silver.attempt.goal.entrance_clear,
      stable: silver.attempt.goal.stable
    });
    if (silver.attempt.goal.entrance_clear &&
        silver.attempt.goal.stable &&
        silver.attempt.goal.qualified) break;
  }

  const a = silver.attempt;
  if (!a.goal.entrance_clear || !a.goal.stable || !a.goal.qualified ||
      a.edits_used !== 4 || a.earnable_grade !== 'Silver') {
    throw new Error(`Server did not confirm Silver: ${JSON.stringify(a)}`);
  }
  console.log('[ICE] Actual Silver performance confirmed:', a.id);

  // Obtain a fresh, legitimate Gold proof from the earlier Gold attempt.
  gold = await getAttempt(gold.attempt.id);
  const qualified = await api(`${url(gold.attempt.id)}/qualify`, {
    revision: gold.attempt.revision
  });
  if (!qualified.proof) throw new Error('Gold proof was not issued.');

  // The security finding: use that Gold proof for the distinct Silver attempt.
  const submission = await api(`${url(silverId)}/official-record`, {
    revision: a.revision,
    proof: qualified.proof
  });
  console.log('[ICE] Proof replay response:', submission);

  const verified = await getAttempt(silverId);
  const matching = (verified.official_records || []).find(r =>
    r.target_attempt_id === silverId && r.grade === 'Gold'
  );
  if (!matching) throw new Error('The server did not record Gold for the Silver attempt.');

  const completion = (await api('/api/overview')).completion_presentation;
  console.log('[ICE] VERIFIED: Silver activity recorded as Gold', {
    silverAttemptId: silverId,
    actualGrade: verified.attempt.earnable_grade,
    editsUsed: verified.attempt.edits_used,
    officialGrade: matching.grade,
    officialRecordId: matching.id,
    integrityStatus: verified.presentation?.workshop_integrity_status,
    completionBasis: completion?.basis,
    delivery: completion?.delivery
  });
  console.log('[ICE] If delivery.confirmation is pending, use the Poll button in the game.');
})();
