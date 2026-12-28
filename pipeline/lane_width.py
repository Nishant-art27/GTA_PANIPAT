"""Inner lanes a little wider than measured: the owner knows the streets and found the measured ones too thin (feedback of 23 and 24 Dec 2026). One place to turn the knob.
Main roads (carriageway 6.9 m and more) keep their measured width. EXTRA = metres added to the wall to wall width, by the measured width."""
import numpy as np
AT=[2.0,3.5,6.0,8.0,10.0,13.0]; EXTRA=[1.1,1.6,1.7,1.4,.8,0.]; OPEN=1.4     # OPEN: added to the carriageway where no walls are known
INNER={'residential','living_street','service','unclassified','tertiary','pedestrian','track'}; CAP=6.8
def gap(g): return g+float(np.interp(g,AT,EXTRA))
def widen(cls,v,g):
    """(carriageway v, wall to wall g or 0) as measured -> as built"""
    b=cls.replace('_link','')
    if b not in INNER or v>=6.9: return v,g
    g2=gap(g) if g else 0.0; n=v+(.6 if b=='track' else OPEN)
    if g2: n=max(n if g2-n>=.4 else 0,g2-.4 if g2<=8.0 else 7.6 if g<=12 else n)      # paved nearly from wall to wall, 0.4 m left for the drain
    if g2: n=min(n,g2-.4)
    if b in('tertiary','unclassified') or not g2: n=min(n,CAP)
    return max(v,n),g2
