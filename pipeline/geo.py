"""Shared local coordinate frame. x = east, z = SOUTH (three.js), y = up, metres."""
import math
LAT0, LON0 = 29.39, 76.97
_p = math.radians(LAT0)
M_LAT = 111132.954 - 559.822*math.cos(2*_p) + 1.175*math.cos(4*_p)
M_LON = 111412.84*math.cos(_p) - 93.5*math.cos(3*_p) + 0.118*math.cos(5*_p)
def to_xz(lat, lon): return (lon-LON0)*M_LON, -(lat-LAT0)*M_LAT
def to_ll(x, z): return LAT0 - z/M_LAT, LON0 + x/M_LON
