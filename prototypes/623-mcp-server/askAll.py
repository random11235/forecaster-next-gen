#!/usr/bin/env python3
# PROTOTYPE (#623), throwaway: asks every question in QUESTIONS.md, each in a fresh client session, and keeps a
# trimmed transcript of each under transcripts/<model>/: the question, each tool call and its result, and the answer.
# The client's raw stream is not kept: its first event lists this computer's paths and plugins.
# Usage: [ONLY=5,12] askAll.py [model]
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

here = os.path.dirname(os.path.abspath(__file__))
model = sys.argv[1] if len(sys.argv) > 1 else ''
rows = [line.split('|') for line in open(f'{here}/QUESTIONS.md') if re.match(r'\| \d', line)]
questions = [(int(row[1]), row[2].strip()) for row in rows]
if os.environ.get('ONLY'):
    questions = [numbered for numbered in questions if str(numbered[0]) in os.environ['ONLY'].split(',')]


def ask(numbered):
    number, question = numbered
    env = {**os.environ, **({'MODEL': model} if model else {})}
    raw = subprocess.run([f'{here}/ask.sh', question], capture_output=True, text=True, env=env).stdout
    events = [json.loads(line) for line in raw.splitlines() if line.startswith('{')]
    used, steps, answer = '', [], ''
    for event in events:
        if event.get('type') == 'system' and event.get('subtype') == 'init':
            used = event.get('model', '')
        elif event.get('type') in ('assistant', 'user'):
            for part in event['message']['content']:
                if part.get('type') == 'text' and event['type'] == 'assistant':
                    steps.append({'says': part['text']})
                elif part.get('type') == 'tool_use':
                    steps.append({'calls': part['name'].split('__')[-1], 'with': part['input']})
                elif part.get('type') == 'tool_result':
                    text = ''.join(piece.get('text', '') for piece in part['content']) if isinstance(part['content'], list) else str(part['content'])
                    try:
                        text = json.loads(text)
                    except ValueError:
                        pass
                    steps.append({'result': text})
        elif event.get('type') == 'result':
            answer = event.get('result', '')
    folder = f'{here}/transcripts/{used or model or "unknown"}'
    os.makedirs(folder, exist_ok=True)
    with open(f'{folder}/q{number:02}.md', 'w') as out:
        out.write(f'# Q{number}: {question}\n\nPROTOTYPE (#623) transcript. Client: Claude Code headless (`ask.sh`), model `{used}`, a fresh session.\n\n')
        for step in steps:
            if 'calls' in step:
                out.write(f"## Tool call: `{step['calls']}`\n\n```json\n{json.dumps(step['with'], indent=1)}\n```\n\n")
            elif 'result' in step:
                body = json.dumps(step['result'], indent=1) if not isinstance(step['result'], str) else step['result']
                out.write(f'<details><summary>Tool result</summary>\n\n```json\n{body}\n```\n\n</details>\n\n')
            elif step['says'] != answer:
                out.write(f"## Said before the answer\n\n{step['says']}\n\n")
        out.write(f'## Answer\n\n{answer}\n')
    return number, used, bool(answer)


with ThreadPoolExecutor(4) as pool:
    for done in pool.map(ask, questions):
        print(*done)
