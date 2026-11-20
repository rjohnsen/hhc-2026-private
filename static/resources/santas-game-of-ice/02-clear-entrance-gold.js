/* Santa's Game of Ice - 02: Clear the Toyshop Entrance (Gold)
 * Run after starting the entrance assignment in the game UI.
 * Registers the legitimate Gold result in Official Records.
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
  if (!assignment?.latest_attempt_id) {
    throw new Error('Start Clear the Toyshop Entrance in the game first.');
  }

  const base = `/api/attempts/${encodeURIComponent(assignment.latest_attempt_id)}`;
  let state = await api(base);
  if (state.attempt.generation !== 0 ||
      state.attempt.board_fingerprint !== '5f46caec6343') {
    throw new Error('Unexpected starting board. No pulses sent.');
  }

  const moves = [
    { x: 6, y: 5, alive: true },
    { x: 7, y: 7, alive: false },
    ...Array(11).fill(null)
  ];

  for (const [i, move] of moves.entries()) {
    await api(`${base}/pulse`, {
      revision: state.attempt.revision,
      ...(move ? { edit: move } : {})
    });
    state = await api(base);
    console.log(`[ICE] Gold pulse ${i + 1}`, {
      generation: state.attempt.generation,
      edits: state.attempt.edits_used,
      clear: state.attempt.goal.entrance_clear,
      stable: state.attempt.goal.stable
    });
  }

  const attempt = state.attempt;
  if (!attempt.goal.entrance_clear || !attempt.goal.stable ||
      !attempt.goal.qualified || attempt.edits_used !== 2 ||
      attempt.earnable_grade !== 'Gold') {
    throw new Error(`Gold objective not met: ${JSON.stringify(attempt.goal)}`);
  }

  const existing = (state.official_records || []).some(
    r => r.target_attempt_id === attempt.id && r.grade === 'Gold'
  );
  if (!existing) {
    const qualified = await api(`${base}/qualify`, { revision: attempt.revision });
    if (!qualified.proof) throw new Error('Qualification returned no signed proof.');
    const recorded = await api(`${base}/official-record`, {
      revision: attempt.revision,
      proof: qualified.proof
    });
    console.log('[ICE] Gold record response:', recorded);
  }

  const confirmed = await api(base);
  const record = (confirmed.official_records || []).find(
    r => r.target_attempt_id === attempt.id && r.grade === 'Gold'
  );
  if (!record) throw new Error('Gold not present in Official Records.');
  console.log('[ICE] GOLD OFFICIALLY RECORDED', {
    attemptId: attempt.id,
    edits: attempt.edits_used,
    recordId: record.id
  });
})();
