import re
import sys

d = sys.argv[1]
txt = open(d, encoding='utf-8').read()
i = txt.find('# Error details')
print(txt[i:i+500])
m = txt.find('# Test source')
seg = txt[m:]
lines = seg.splitlines()
for idx, line in enumerate(lines):
    if re.search(r'\|\s*(const|expect|await|let)', line):
        pass
print('=== lines with puts ===')
for idx, line in enumerate(lines):
    if re.match(r'\s*1(9[0-9][0-9])\s*\|', line):
        print(line)
