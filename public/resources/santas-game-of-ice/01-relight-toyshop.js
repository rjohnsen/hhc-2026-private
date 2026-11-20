/* Santa's Game of Ice - 01: Relight the Toyshop (training)
 * Run on the game's page, in the browser DevTools console.
 * Start the training assignment in the UI first.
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
    a => a.assignment_key === 'relight-the-toyshop-training'
  );
  if (overview.training_recorded || assignment?.completed) {
    console.log('[ICE] Training is already registered.');
    return;
  }
  if (!assignment?.latest_attempt_id) {
    throw new Error('Start Relight the Toyshop in the game first.');
  }

  const base = `/api/attempts/${encodeURIComponent(assignment.latest_attempt_id)}`;
  let state = await api(base);
  const a = state.attempt;
  if (a.generation !== 0 || a.board_fingerprint !== 'ff51181f4d01') {
    throw new Error('Unexpected starting board. No pulses sent.');
  }

  const moves = [
    { x: 5, y: 8, alive: true },
    { x: 7, y: 8, alive: false },
    { x: 4, y: 4, alive: true },
    null,
    null
  ];

  for (const [i, move] of moves.entries()) {
    await api(`${base}/pulse`, {
      revision: state.attempt.revision,
      ...(move ? { edit: move } : {})
    });
    state = await api(base);
    const goal = state.attempt.goal;
    console.log(`[ICE] Training pulse ${i + 1}`, {
      generation: state.attempt.generation,
      lights: goal.habitat_population,
      stable: goal.stable,
      qualified: goal.qualified
    });
  }

  const goal = state.attempt.goal;
  if (!goal.stable || !goal.habitat_ok || !goal.qualified) {
    throw new Error(`Training objective not met: ${JSON.stringify(goal)}`);
  }
  await api(`${base}/record-training`, { revision: state.attempt.revision });
  const updated = await api('/api/overview');
  if (!updated.training_recorded) throw new Error('Server has not registered training.');
  console.log('[ICE] TRAINING RECORDED:', updated.training_recorded);
  console.table(updated.assignments);
})();
