# Can one understand every recorded line? A speech recogniser on this Mac (mlx-whisper, large-v3-turbo; nothing goes out) writes down what it hears, the share of the letters that are right is kept: data/work/team/awaaz/clarity.json {file: 0..1}.
# record.mjs pack takes lines under 0.6 only when there is nothing else. Clips are joined with pauses to pieces of 27 s and heard together, never the same words twice in one piece (it would drop them). Run again to go on.
# 'local': the voices made on this Mac (local.py). 'again': lines under 0.7 are heard once more, each by itself (in a joined piece the recogniser now and then leaves a whole line out); the better result counts.
#   python with mlx-whisper and numpy:  python tools/audio/hear_lines.py [seconds at most] [again]
import json, os, re, subprocess, sys, tempfile, time, unicodedata
import numpy as np, mlx_whisper
LOCAL = 'local' in sys.argv; H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/work/team/awaaz/' + ('local/' if LOCAL else '')); SMALL = H + ('small/' if LOCAL else 'small44/'); MODEL = 'mlx-community/whisper-large-v3-turbo'; MOST = float(sys.argv[1]) if len(sys.argv) > 1 else 60; T0 = time.time()
DROP = str.maketrans({'ँ': None, 'ं': None, '़': None, 'ः': None, 'न': None})
ONES = 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split()
def number(n):  # the recogniser writes 40,000 where चालीस हज़ार was said
    for k, w in ((10000000, 'करोड़'), (100000, 'लाख'), (1000, 'हज़ार'), (100, 'सौ')):
        if n >= k: return number(n // k) + ' ' + w + (' ' + number(n % k) if n % k else '')
    return ONES[n]
def letters(t):  # Haryanvi is written in many ways: long and short vowels, nasals and sibilants count as the same
    t = re.sub(r'\d[\d,]*', lambda m: ' ' + number(int(m[0].replace(',', ''))) + ' ' if len(m[0]) < 12 else '', t)
    t = ''.join(re.findall('[ऀ-ॣ]', unicodedata.normalize('NFD', t).translate(DROP)))
    for a, b in (('ी', 'ि'), ('ू', 'ु'), ('ै', 'े'), ('ौ', 'ो'), ('ई', 'इ'), ('ऊ', 'उ'), ('ऐ', 'ए'), ('औ', 'ओ'), ('ण', ''), ('श', 'स'), ('ष', 'स')): t = t.replace(a, b)
    return t
def load(f):
    w = tempfile.mktemp('.wav'); subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', f, w], check=True); b = open(w, 'rb').read(); os.remove(w); i = b.index(b'data') + 8; x = np.frombuffer(b[i:len(b) - ((len(b) - i) & 1)], dtype=np.int16).astype(np.float32) / 32768; return x[:12 * 16000]
def align(a, b):
    n, m = len(a), len(b); D = np.zeros((n + 1, m + 1), dtype=np.int32); D[:, 0] = range(n + 1); D[0, :] = range(m + 1); B = np.array(list(b))
    for i in range(1, n + 1):
        c = np.minimum(D[i - 1, 1:] + 1, D[i - 1, :-1] + (B != a[i - 1])); r = D[i]
        for j in range(1, m + 1): r[j] = min(c[j - 1], r[j - 1] + 1)
    i, j = n, m; ok = [False] * n
    while i and j:
        if D[i, j] == D[i - 1, j - 1] + (a[i - 1] != b[j - 1]): ok[i - 1] = a[i - 1] == b[j - 1]; i -= 1; j -= 1
        elif D[i, j] == D[i - 1, j] + 1: i -= 1
        else: j -= 1
    return ok
F = H + 'clarity.json'; done = json.load(open(F)) if os.path.exists(F) else {}; L = [q for q in json.load(open(H + 'heard.json')) if q['f'] not in done]; pad = np.zeros(9600, np.float32); n = 0
seen = set(); L = [q for q in L if not (q['f'] in seen or seen.add(q['f']))]
if 'again' in sys.argv:
    A = H + 'clarity_again.json'; twice = json.load(open(A)) if os.path.exists(A) else []; Q = {q['f']: q for q in json.load(open(H + 'heard.json'))}
    for f in [f for f, v in done.items() if v < .7 and f not in twice and f in Q]:
        if time.time() - T0 > MOST: break
        k = letters(Q[f]['say']); h = letters(mlx_whisper.transcribe(np.concatenate([pad, load(SMALL + f + '.m4a'), pad]), path_or_hf_repo=MODEL, language='hi', temperature=0, condition_on_previous_text=False)['text']); done[f] = max(done[f], round(sum(align(k, h)) / max(1, len(k)), 2) if h else 0); twice.append(f); n += 1
    json.dump(done, open(F, 'w')); json.dump(twice, open(A, 'w')); L = []
while L and time.time() - T0 < MOST:
    g, rest, words, size = [], [], set(), 0
    for q in L:
        if size > 24 * 16000 or len(g) > 11: rest.append(q); continue
        k = letters(q['say'])
        if k in words: rest.append(q); continue
        x = load(SMALL + q['f'] + '.m4a')
        if g and size + len(x) > 27 * 16000: rest.append(q); size = 1e9; continue
        g.append((q, x, k)); words.add(k); size += len(x) + len(pad)
    hyp = letters(mlx_whisper.transcribe(np.concatenate([np.concatenate([x, pad]) for _, x, _ in g]), path_or_hf_repo=MODEL, language='hi', temperature=0, condition_on_previous_text=False)['text']); ok = align(''.join(k for _, _, k in g), hyp) if hyp else [False] * 9999; p = 0
    for q, _, k in g: done[q['f']] = round(sum(ok[p:p + len(k)]) / max(1, len(k)), 2); p += len(k); n += 1
    L = rest; json.dump(done, open(F, 'w'))
if LOCAL: subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'halts.mjs')])
v = list(done.values()); print('heard', n, 'left', len(L), '| all', len(v), 'mean %.3f' % np.mean(v), 'under 0.8: %.1f%%' % (100 * np.mean([x < .8 for x in v])), 'under 0.6:', sum(x < .6 for x in v), '%.0f s' % (time.time() - T0))
