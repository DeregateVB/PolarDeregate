#!/usr/bin/env python3
"""Update the script stored in the browser without retyping the whole file.

The browser keeps localStorage['plaAdvisor.src'] = every line of the userscript stripped,
without blank lines and lines starting with //, joined by newlines.
Usage: python3 tools/deploy-ops.py [git-rev the browser currently has, default HEAD]
Prints [[from, to, newLines], ...] and the SHA-256 the browser copy must have afterwards.
"""
import difflib, hashlib, json, subprocess, sys

FILE = 'polarlogix-dispatch-advisor.user.js'

def strip(text):
    return [l.strip() for l in text.split('\n') if l.strip() and not l.strip().startswith('//')]

rev = sys.argv[1] if len(sys.argv) > 1 else 'HEAD'
old = strip(subprocess.check_output(['git', 'show', rev + ':' + FILE], text=True))
new = strip(open(FILE, encoding='utf-8').read())
ops = [[i1, i2, new[j1:j2]] for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes() if tag != 'equal']
print(json.dumps(ops, ensure_ascii=False, separators=(',', ':')))
print('sha256', hashlib.sha256('\n'.join(new).encode()).hexdigest(), file=sys.stderr)
