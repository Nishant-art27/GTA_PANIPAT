# Speaks our lines on this Mac with an open model (Maya 2 Native of Maya Research, Apache-2.0; codec Kyutai Mimi, CC-BY-4.0): one fixed voice for every role, whole sentences, nothing leaves the Mac, no credits.
#   python3.11 with mlx-audio:  python tools/audio/local.py [seconds at most] [step: -1 story, 0 first four lines of every situation, 0.5 customers and radio, 1 more, 1.5 names, 2 all]     goes on where it stopped
#   the list comes from  LOCAL=1 node tools/audio/record.mjs jobs ;  python tools/audio/local.py small <folder of the model>  makes the small model (2.7 GB, 8 bit) once;  MAYA=<that folder> uses it
# One step of the model costs nearly the same for one line as for 40, so 40 are spoken together. Every clip is looked at at once: too long, too short, broken off, a hole where no comma stands -> another take; the best of four is kept.
# How well it is understood: tools/audio/hear_lines.py local. It gives way: it waits while tools/.locks/owner says that the owner plays, and while the memory of the Mac is nearly full (tests of the others).
import json, os, re, subprocess, sys, time, wave
os.environ.setdefault('HF_HUB_OFFLINE', '1'); os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
import numpy as np, mlx.core as mx, mlx_audio.tts.models.maya2.maya2 as M2
from mlx_audio.codec.models.mimi import MimiStreamingDecoder
from mlx_audio.lm.models.cache import BatchKVCache
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); H = ROOT + '/data/work/team/awaaz/local/'; CACHE = H + 'cache/'; RATE = 24000; T0 = time.time(); BITS = 8 # 4 bit was tried: 84 instead of 94 % understood, the pitch trembles
def bits(path):  # 2.7 instead of 5 GB, as clear as the whole model
    return {'group_size': 64, 'bits': BITS} if path.startswith('backbone.lm.') else {'group_size': 64, 'bits': 8} if path.startswith(('depth.groups.', 'depth.cross')) else False
M2.Model.model_load_quant_predicate = lambda self, path, module: bits(path)
def small(out):
    import mlx_audio.convert as C
    C.build_quant_predicate = lambda model, name=None: lambda p, m: hasattr(m, 'weight') and hasattr(m, 'to_quantized') and m.weight.shape[-1] % 64 == 0 and bits(p)
    C.convert(hf_path='maya-research/maya2-native', mlx_path=out, quantize=True, q_bits=BITS)
def speak(m, J, seed, temp=.5, deep=.45, topk=64):
    """J = [(words, voice)] -> [samples]: all lines at once, the shorter prompts filled up at the left; the rules for the end of a line are those of the model's own generate()"""
    E = [m.compose_inputs(M2.pack_prompt(m._tokenizer, t, 'hi', v))[0] for t, v in J]; n = max(e.shape[0] for e in E); pad = [n - e.shape[0] for e in E]
    x = mx.stack([mx.concatenate([mx.zeros((p, e.shape[1]), e.dtype), e]) if p else e for p, e in zip(pad, E)]); cache = [BatchKVCache(pad) for _ in m.backbone.lm.model.layers]; mx.random.seed(seed)
    mem = m.depth.speaker_memory(None); eos = m.config.codebook_size; out = [[] for _ in J]; over = np.zeros(len(J)); live = list(range(len(J))); most = [int(30 + 1.9 * len(t)) for t, _ in J]; h, lg = m(x, cache); k = 0; no = lambda a: mx.concatenate([a[:, :eos], mx.full((a.shape[0], 1), -mx.inf), a[:, eos + 1:]], axis=-1)
    while live:
        raw = lg[:, -1].astype(mx.float32); pen = np.zeros(raw.shape, np.float32)
        for r, j in enumerate(live):
            for c in {int(o[0]) for o in out[j][-12:]}: pen[r, c] = .8
        s = raw / temp - mx.array(pen); s = mx.where(s < mx.sort(s, axis=-1)[:, -topk:][:, :1], -mx.inf, s); p = mx.softmax(s, axis=-1); q = no(s); first = mx.random.categorical(mx.where(mx.any(mx.isfinite(q), axis=-1, keepdims=True), q, no(raw))); codes = m.depth.generate(h[:, -1], first, mem, deep, 64); end = p[:, eos]; top = mx.argmax(p, axis=-1); mx.eval(codes, end, top); P, A, C = np.array(end), np.array(top), np.array(codes); keep = []
        for r, j in enumerate(live):
            if k >= 2: over[j] = 1 - (1 - over[j]) * (1 - P[r])
            if k >= 2 and (A[r] == eos or P[r] >= .35 or over[j] >= .6) or len(out[j]) >= most[j]: continue
            out[j].append(C[r]); keep.append(r)
        if not keep: break
        if len(keep) < len(live):
            i = mx.array(keep); codes = codes[i]; live = [live[r] for r in keep]
            for c in cache: c.filter(i)
        h, lg = m(m.audio_in.frames(codes)[:, None], cache); k += 1
    del cache, h, lg; res = []; cd = m._load_codec()
    for o in out:  # to sound in pieces of 0.8 s: a quarter of the memory
        d = MimiStreamingDecoder(cd); q = mx.array(np.array(o).T[None]); w = []
        for i in range(0, q.shape[2], 10): a = d.decode_frames(q[:, :, i:i + 10]).reshape(-1).astype(mx.float32); mx.eval(a); w.append(np.array(a))
        d.reset(); res.append(np.concatenate(w))
    return res
def look(x, say):
    """-> (faults, x without the silence at its ends): seconds for its letters, holes inside a phrase, an end that is broken off"""
    m = 240; n = len(x) // m; r = np.sqrt((x[:n * m].reshape(n, m) ** 2).mean(1) + 1e-12); top = np.percentile(r, 98) if n else 0; on = np.flatnonzero(r > max(top * .035, 2e-4)) if n else []
    if top < 1e-3 or not len(on): return 99., x
    a, b = max(0, on[0] - 3), min(n, on[-1] + 9); y = x[a * m:b * m]; r = r[a:b]; letters = max(4, len(re.findall('[ऀ-ॣ]', say))); marks = len(re.findall('[,।?!]', say.rstrip('।?!, '))); quiet = np.append(r < top * .045, False); holes = []; k = 0
    for q in quiet:
        if q: k += 1
        else:
            if k >= 16: holes.append(k / 100)
            k = 0
    holes.sort(reverse=True); each = len(y) / RATE / letters; bad = 2.5 * sum(h > .2 for h in holes[marks:]) + sum(max(0, h - .7) * 5 for h in holes) + max(0, each - .13) * 60 + max(0, .042 - each) * 200 + (1.5 if len(r) > 8 and r[-6:].max() > top * .3 else 0)
    return float(bad), y
def full():
    try:
        if time.time() * 1000 < float(open(ROOT + '/tools/.locks/owner').read()): return True
    except Exception: pass
    s = subprocess.run(['memory_pressure', '-Q'], capture_output=True, text=True).stdout; p = re.search(r'percentage: (\d+)', s); return bool(p) and int(p[1]) < 22
def save(f, y):
    y = np.clip(y * min(1, .9 / (np.abs(y).max() + 1e-9)), -1, 1)
    with wave.open(f + '.tmp', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((y * 32767).astype('<i2').tobytes())
    os.rename(f + '.tmp', f)
if __name__ == '__main__':
    if sys.argv[1:2] == ['small']: small(sys.argv[2]); sys.exit()
    MOST = float(sys.argv[1]) if len(sys.argv) > 1 else 60; STEP = float(sys.argv[2]) if len(sys.argv) > 2 else 2; N = int(os.environ.get('LINES', 40)); os.makedirs(CACHE, exist_ok=True)
    from mlx_audio.tts.utils import load
    J = [q for q in json.load(open(H + 'jobs.json')) if q['step'] <= STEP]; todo = [q for q in J if not os.path.exists(CACHE + q['f'] + '.wav')]; todo = [q for i in range(0, len(todo), 8 * N) for q in sorted(todo[i:i + 8 * N], key=lambda q: len(q['say']))] # lines of one length together: nobody waits for a long one
    print(len(J), 'lines,', len(todo), 'to speak', flush=True); waited = 0
    if not todo: sys.exit()
    mx.set_cache_limit(int(3e8)); model = load(os.environ.get('MAYA', 'maya-research/maya2-native')); n = again = 0; sound = 0.; poor = []; best = {}; back = []
    while (todo or back) and time.time() - T0 < MOST:
        if full(): mx.clear_cache(); time.sleep(4); waited += 4; continue
        B = back[:N]; back = back[len(B):]; r = N - len(B); B += todo[:r]; todo = todo[r:]; B.sort(key=lambda q: len(q['say'])); tries = max(best.get(q['f'], (0, 0, 0))[2] for q in B); R = speak(model, [(q['say'], q['voice']) for q in B], 1526 + 7919 * tries + n + 31 * again)
        for q, x in zip(B, R):
            bad, y = look(x, q['say']); o = best.get(q['f']); t = (o[2] if o else 0) + 1; best[q['f']] = (bad, y, t) if o is None or bad < o[0] else (o[0], o[1], t); bad, y, t = best[q['f']]
            if bad >= .8 and t < 4: back.append(q); again += 1; continue
            save(CACHE + q['f'] + '.wav', y); del best[q['f']]; n += 1; sound += len(y) / RATE
            if bad >= .8: poor.append([q['key'], q['say'], round(bad, 1)])
    for q in back:
        if q['f'] in best and best[q['f']][0] < 90: save(CACHE + q['f'] + '.wav', best[q['f']][1]); n += 1
    print(json.dumps({'spoken': n, 'seconds of speech': round(sound), 'in': round(time.time() - T0), 'waited for others': waited, 'other takes': again, 'left': len(todo), 'not quite right': len(poor), 'memory GB': round(mx.get_peak_memory() / 1e9, 1)}), json.dumps(poor[:4], ensure_ascii=False)[:500], flush=True)
