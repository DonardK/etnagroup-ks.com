"""Where each block's source model stands on the site, in ArchiCAD master metres (the A file's frame, Z up).

master = R(rot) * source + shift, with rot in degrees about Z, applied first.

A: the A file holds the building turned 90 degrees and away from its plot (both of its copies). Its place comes from
the site plan printed on the Elsa sales PDFs (vector outline, fitted to B, C and D to 1 m) and the project's aerial
render: on its own plot in front of B (+x), its long side on the street, its +y wall on the garage ramp walls of the
BCD file (y 84.4), the penthouse towards C.
B, C, D: the BCD file has its storeys 8 m lower than A's (the note on A's plan: A's ground floor is level with
basement -2 of B, C, D, which is at -8 in the BCD file).
"""
import math

PLACE = {   # block: (rot, dx, dy, dz)
    "A": (-90.0, 588.81, 945.195, 0.0),
    "B": (0.0, 0.0, 0.0, 8.0),
    "C": (0.0, 0.0, 0.0, 8.0),
    "D": (0.0, 0.0, 0.0, 8.0),
}


def _cs(b):
    r = math.radians(PLACE[b][0])
    return round(math.cos(r), 12), round(math.sin(r), 12)


def vec(b, dx, dy):
    """A direction from the source file to master."""
    c, s = _cs(b)
    return c * dx - s * dy, s * dx + c * dy


def xy(b, x, y):
    """A point from the source file to master."""
    vx, vy = vec(b, x, y)
    return vx + PLACE[b][1], vy + PLACE[b][2]


def dz(b):
    return PLACE[b][3]


assert all(abs(u - v) < 1e-9 for u, v in zip(xy("A", 860.97, 61.3), (650.11, 84.225)))   # A's back corner
