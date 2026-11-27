"""HHC 2026 Whetstone solver and evidence collector. Python 3.10+."""
import argparse
import json
import time
from urllib.parse import urlparse
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, Error

ROOT = Path(__file__).resolve().parent / 'evidence'
DB = ROOT / 'answers.json'
HOST = 'whetstone.2026.holidayhackchallenge.com'


def save(path, data):
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding='utf-8')
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--learn-only', action='store_true')
    parser.add_argument('--cdp', default='http://127.0.0.1:9222')
    args = parser.parse_args()
    ROOT.mkdir(exist_ok=True)
    answers = json.loads(DB.read_text(encoding='utf-8')) if DB.exists() else {}
    run = ROOT / datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    run.mkdir()
    records, seen = {}, set()
    result = None

    def report():
        save(run / 'questions.json', records)
        save(DB, answers)
        def cell(v):
            return str('—' if v is None else v).replace('|', '\\|').replace('\n', ' ')
        lines = ['# Whetstone — Match evidence', '']
        if result:
            lines += [f"**Result:** {'Won' if result.get('won') else 'Lost'}",
                      f"**Correct:** {result.get('humanCorrect')}/{result.get('totalQuestions')}",
                      f"**Score:** {result.get('humanScore')} — top bot: {result.get('highestBotScore')}", '']
        lines += ['| # | Scenario | Command | Correct answer | Submitted | Result | Reaction (ms) | Source |',
                  '|---|---|---|---|---|---|---|---|']
        for i, r in sorted(records.items()):
            a = r.get('yourAnswer') or {}
            correct = 'Correct' if a.get('correct') is True else 'Wrong' if a.get('correct') is False else '—'
            vals = [i, r.get('scenario'), r.get('commandTemplate'), r.get('answer'), a.get('answer'), correct, a.get('reactionTime'), r.get('source')]
            lines.append('| ' + ' | '.join(map(cell, vals)) + ' |')
        lines += ['', '## Question evidence', '']
        for i, r in sorted(records.items()):
            lines += [f'### Question {i}', '', r.get('scenario', ''), '', '```text', r.get('commandTemplate', ''), '```', '',
                      'Options: ' + ', '.join(f'`{x}`' for x in r.get('options', [])), '',
                      f"Correct answer: `{r.get('answer', 'Unknown')}`", '', r.get('explanation', ''), '']
            for phase in ('prompt', 'reveal'):
                name = f'question-{i:02d}-{phase}.png'
                if (run / name).exists():
                    lines += [f'![Question {i} — {phase}]({name})', '']
        if (run / 'final-result.png').exists():
            lines += ['## Final result', '', '![Final result](final-result.png)', '']
        (run / 'report.md').write_text('\n'.join(lines), encoding='utf-8')

    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp(args.cdp)
        print(f'[+] Connected. {len(answers)} saved answers. Waiting for match...')
        page = None
        frame = None
        announced = set()
        last_status = 0
        try:
            while frame is None:
                for context in browser.contexts:
                    for candidate in context.pages:
                        for child in candidate.frames:
                            url = child.url
                            if url not in announced:
                                parsed = urlparse(url)
                                print(f'[DISCOVERY] {parsed.scheme}://{parsed.netloc}{parsed.path}', flush=True)
                                announced.add(url)
                            parsed = urlparse(url)
                            if parsed.hostname == HOST and '/gravel-pit/' in parsed.path:
                                page, frame = candidate, child
                                break
                        if frame is not None:
                            break
                    if frame is not None:
                        break
                if frame is None:
                    if time.monotonic() - last_status >= 5:
                        print('[WAIT] No Whetstone match frame found', flush=True)
                        last_status = time.monotonic()
                    pages = [pg for ctx in browser.contexts for pg in ctx.pages if not pg.is_closed()]
                    if pages:
                        pages[0].wait_for_timeout(250)
                    else:
                        time.sleep(.25)
            print('[+] Match frame found; waiting for JavaScript runtime', flush=True)
            frame.wait_for_function('typeof currentState !== "undefined"', timeout=30000)
            previous = frame.evaluate('''() => { try { return JSON.parse(localStorage.getItem('whetstone_answers') || '{}'); } catch { return {}; } }''')
            if isinstance(previous, dict):
                answers.update(previous)
            save(DB, answers)
            print(f'[+] Match found. {len(answers)} known answers.')
            def capture(name):
                try:
                    page.screenshot(path=str(run / name), timeout=2000, animations='allow')
                except Error as e:
                    print(f'[!] Screenshot failed: {e}')
            last_phase = None
            last_status = 0
            while not page.is_closed() and not frame.is_detached():
                state = frame.evaluate('() => typeof currentState !== "undefined" ? currentState : null')
                if not state:
                    if time.monotonic() - last_status >= 5:
                        print("[WAIT] Runtime found; waiting for server state", flush=True)
                        last_status = time.monotonic()
                    page.wait_for_timeout(50)
                    continue
                phase = state.get('phase')
                if phase != last_phase:
                    print(f'[PHASE] {phase}', flush=True)
                    last_phase = phase
                if phase == 'FINAL':
                    result = state.get('challengeResult')
                    save(run / 'result.json', {'challengeResult': result, 'scores': state.get('scores')})
                    capture('final-result.png')
                    print('[FINAL]', result)
                    break
                q = state.get('question') or {}
                i = q.get('index')
                if i is None or (i, phase) in seen:
                    page.wait_for_timeout(50)
                    continue
                seen.add((i, phase))
                r = records.setdefault(i, {})
                for k, v in q.items():
                    if v is not None and (k != 'options' or v):
                        r[k] = v
                r.setdefault('timestamps', {})[phase] = datetime.now(timezone.utc).isoformat()
                key = q['scenario'] + '|' + q['commandTemplate']
                if phase == 'PROMPT':
                    print(f'\n[Q{i}] {q["scenario"]}\n{q["commandTemplate"]}')
                    capture(f'question-{i:02d}-prompt.png')
                elif phase == 'ANSWER':
                    options = q.get('options') or []
                    answer = answers.get(key)
                    if not args.learn_only and answer in options:
                        choice = options.index(answer)
                        ok = frame.evaluate('''({index, choice}) => {
                            if (currentState?.phase !== 'ANSWER' || currentState.question?.index !== index || submittedAnswer !== null || currentState.yourAnswer || socket?.readyState !== WebSocket.OPEN) return false;
                            submitAnswer(choice); return true;
                        }''', {'index': i, 'choice': choice})
                        if ok:
                            r['source'] = 'knowledge database'
                            r['attemptedAnswer'] = answer
                            print('[AUTO]', answer)
                    else:
                        print('[MANUAL]', options)
                elif phase == 'REVEAL':
                    answer = q.get('answer')
                    if answer is not None:
                        answers[key] = answer
                    r['yourAnswer'] = state.get('yourAnswer')
                    r.setdefault('source', 'manual or other client' if r['yourAnswer'] else 'unanswered')
                    capture(f'question-{i:02d}-reveal.png')
                    print(f'[REVEAL] {answer} | {r["yourAnswer"]} | DB: {len(answers)}')
                    report()
                page.wait_for_timeout(50)
        except Error as e:
            print(f'[!] Playwright error: {e}', flush=True)
        except KeyboardInterrupt:
            print('[*] Stopped by user')
        finally:
            report()
            print(f'[+] Evidence: {run}')


if __name__ == '__main__':
    main()
