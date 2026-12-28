"""Tiny binary container shared by the pipeline (Python) and the app (web/js/core/pack.js).
layout: b'PKR1' | u32 headerLen | header JSON (padded with spaces so data starts 8-byte aligned) | arrays"""
import json,struct,numpy as np
T={'f32':np.float32,'u32':np.uint32,'i32':np.int32,'u16':np.uint16,'i16':np.int16,'u8':np.uint8,'i8':np.int8}
R={np.dtype(v):k for k,v in T.items()}
def write_pack(path,arrays,meta=None):
    head={'meta':meta or {},'arrays':{}}; off=0; blobs=[]
    for k,a in arrays.items():
        a=np.ascontiguousarray(a).reshape(-1); b=a.tobytes(); head['arrays'][k]={'t':R[a.dtype],'o':off,'n':int(a.size)}
        pad=-len(b)%8; blobs.append(b+b'\0'*pad); off+=len(b)+pad
    h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-(8+len(h))%8)
    with open(path,'wb') as f: f.write(b'PKR1'+struct.pack('<I',len(h))+h); [f.write(b) for b in blobs]
def read_pack(path):
    b=open(path,'rb').read(); assert b[:4]==b'PKR1'; n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); base=8+n
    return {k:np.frombuffer(b,T[v['t']],v['n'],base+v['o']) for k,v in h['arrays'].items()},h['meta']
