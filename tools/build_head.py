"""Sculpts Ophelia's head as a closed surface and writes src/assets/head.json.

The face passes through 478 landmarks measured on the painting, so eyes, nose, mouth
and jaw sit where Millais put them. The part of the skull he hid is an ellipsoid with
average proportions, and the far side of the face mirrors the near one. The surface is a radius over directions from the centre of the
head: rings around the face axis, denser on the face.

    pip install numpy scipy && python tools/build_head.py
"""
import base64, json, pathlib
import numpy as np
from scipy.interpolate import RBFInterpolator, RegularGridInterpolator
from scipy.ndimage import gaussian_filter
from scipy.optimize import minimize
from scipy.spatial import ConvexHull

root = pathlib.Path(__file__).resolve().parent
P = np.array(json.load(open(root / 'face-landmarks.json'))['points'])
unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)

right = unit(P[454] - P[234])
up = unit(P[10] - P[152])
up = unit(up - right * (up @ right))
fwd = np.cross(right, up)
if fwd @ (P[1] - (P[234] + P[454]) / 2) < 0: fwd = -fwd
face = np.linalg.norm(P[10] - P[152])
width = np.linalg.norm(P[454] - P[234])
local = lambda p: np.stack([(p - C) @ right, (p - C) @ up, (p - C) @ fwd], -1)

C = (P[234] + P[454]) / 2 + up * face * 0.10 + fwd * face * 0.06
L = local(P)

# Hidden skull: crown, back of the head and the start of the neck.
rng = np.linspace(0, 1, 900, endpoint=False)
golden = np.pi * (3 - 5 ** 0.5)
y = 1 - 2 * (np.arange(900) + 0.5) / 900
ang = golden * np.arange(900)
D = np.c_[np.cos(ang) * np.sqrt(1 - y * y), y, np.sin(ang) * np.sqrt(1 - y * y)]
def skull(d):
    c = np.array([0, face * 0.16, -face * 0.06])
    r = np.array([width * 0.515, np.where(True, face * 0.60, 0), face * 0.66])
    a = ((d / r) ** 2).sum(-1); b = -2 * (d * c / r ** 2).sum(-1); k = (c ** 2 / r ** 2).sum() - 1
    return (-b + np.sqrt(b * b - 4 * a * k)) / (2 * a)
Lu = unit(L)
near = (D @ Lu.T).max(1)
keep = near < np.cos(np.radians(17))
S, Sr = D[keep], skull(D[keep])

F = np.delete(np.arange(468), [])           # iris points are used apart
X = np.r_[Lu[F], S]
R = np.r_[np.linalg.norm(L[F], axis=1), Sr]
X, idx = np.unique(np.round(X, 5), axis=0, return_index=True)
R = R[idx]
f = RBFInterpolator(X, R, kernel='thin_plate_spline', smoothing=2e-4)

RINGS, SIDES = 170, 224
t = np.linspace(0, 1, RINGS + 1)
alpha = np.pi * (0.55 * t + 0.45 * t ** 2.4)
beta = np.linspace(0, 2 * np.pi, SIDES, endpoint=False)
A, B = np.meshgrid(alpha, beta, indexing='ij')
dirs = np.stack([np.sin(A) * np.cos(B), np.sin(A) * np.sin(B), np.cos(A)], -1)
radius = f(dirs.reshape(-1, 3)).reshape(A.shape)

def polygon(ids):
    q = L[ids]; return q[:, :2] / q[:, 2:]          # central projection on the face plane
def signed(poly, p):
    d = np.full(len(p), 1e9); inside = np.zeros(len(p), bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        e = b - a; w = p - a
        h = np.clip((w @ e) / (e @ e), 0, 1)
        d = np.minimum(d, np.linalg.norm(w - h[:, None] * e, axis=1))
        c = ((a[1] > p[:, 1]) != (b[1] > p[:, 1])) & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
        inside ^= c
    return np.where(inside, d, -d)
step = lambda a, b, v: (lambda s: s * s * (3 - 2 * s))(np.clip((v - a) / (b - a), 0, 1))
front = dirs[..., 2] > 0.2
plane = dirs[front][:, :2] / dirs[front][:, 2:]

LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
EYES = {468: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
        473: [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]}
add = np.zeros(front.sum())
m = signed(polygon(LIPS), plane)
add -= 0.10 * face * step(0.0, 0.05, m)              # the open mouth, down to the teeth
for iris, ids in EYES.items():
    e = signed(polygon(ids), plane)
    centre = L[iris, :2] / L[iris, 2]
    ball = np.exp(-(((plane - centre) ** 2).sum(1)) / 0.012)
    add += step(-0.004, 0.02, e) * face * (-0.020 + 0.018 * ball)     # lids stand over the eyeball
    add += 0.006 * face * np.exp(-((e + 0.012) / 0.012) ** 2)          # thickness of the lids
radius[front] += add
radius[0] = radius[0].mean()

# Between the landmarks of the brows and the hidden skull the surface sinks. A forehead only swells:
# from the ridge of the brows to the crown it takes the convex shape that wraps it.
BROW = L[[105, 334, 66, 296], 1].mean()
def filled(radius):
    p = dirs * radius[..., None]
    planes = ConvexHull(np.r_[p[p[..., 1] > BROW - 0.02 * face], [[0, -1, 0], [1, -1, -1], [-1, -1, -1]]]).equations       # normals and offsets, looking outwards
    towards = np.maximum(dirs.reshape(-1, 3) @ planes[:, :3].T, 1e-6)
    hull = np.maximum(-planes[:, 3] / towards, 0).min(1).reshape(radius.shape)
    grown = np.maximum(hull, radius) / radius
    share = step(BROW - 0.02 * face, BROW + 0.03 * face, p[..., 1]) * step(-0.1, 0.25, dirs[..., 2])
    grown = 1 + (grown - 1) * share
    soft = gaussian_filter(grown, (4, 5), mode=('nearest', 'wrap'))
    return radius * (1 + (soft - 1) * step(BROW - 0.05 * face, BROW + 0.05 * face, p[..., 1]))
radius = filled(radius)

# The head may not leave the outline Millais painted (hair included).
OUTLINE = (np.array([(75, 640), (85, 500), (140, 385), (215, 290), (300, 240), (440, 196), (520, 186), (600, 178), (700, 192),
    (760, 208), (850, 213), (960, 216), (1060, 262), (1150, 318), (1250, 353), (1310, 395), (1340, 470), (1343, 560), (1318, 690),
    (1240, 850), (1120, 960), (900, 985), (650, 960), (430, 900), (250, 830), (130, 740)], float) / 2 + [1450, 2650]) / 3.5435
def outside(r):
    q = C + (dirs[..., :1] * right + dirs[..., 1:2] * up + dirs[..., 2:] * fwd) * r[..., None]
    return -signed(OUTLINE, q[..., :2].reshape(-1, 2)).reshape(r.shape)
def clamp(radius):
    factor = np.ones_like(radius)
    for _ in range(60):
        factor = np.where(outside(radius * factor) > 0, factor * 0.985, factor)
    soft = gaussian_filter(factor, (3, 4), mode=('nearest', 'wrap'))
    return radius * (np.minimum(factor, soft) * 0.5 + soft * 0.5)
def chin(radius):
    """Pushes the rim of the chin out to the painted one, which is rounder than the landmarks."""
    q = (dirs[..., :1] * right + dirs[..., 1:2] * up + dirs[..., 2:] * fwd)[..., :2] * radius[..., None]
    around, away = np.arctan2(q[..., 1], q[..., 0]), np.linalg.norm(q, axis=-1)
    turns = np.linspace(-np.pi, np.pi, 180, endpoint=False)
    apart = lambda t: (around - t + np.pi) % (2 * np.pi) - np.pi
    rim = np.array([away[np.abs(apart(t)) < 0.05].max() for t in turns])
    reach = np.linspace(20, 160, 700)
    painted = np.array([reach[signed(OUTLINE, C[:2] + reach[:, None] * [np.cos(t), np.sin(t)]) > 0].max() for t in turns])
    painted = gaussian_filter(painted, 2, mode='wrap')
    share = step(-1.0, -0.6, turns) * step(0.62, 0.2, turns)
    grow = gaussian_filter((np.clip(painted / rim, 1, 1.12) - 1) * share, 3, mode='wrap')
    at = np.interp(around, np.r_[turns, np.pi], np.r_[rim, rim[0]])
    return radius * (1 + np.interp(around, np.r_[turns, np.pi], np.r_[grow, grow[0]]) * step(0.2, 1.0, away / at))
radius = clamp(chin(radius))
print('outside the painted outline: %.1f px at most' % outside(radius).max())

# The painter hid most of the far side, so the near one is repeated there across the plane of
# symmetry of the face: the plane that best swaps paired landmarks and holds the midline.
PAIRS = np.array([(33, 263), (246, 466), (161, 388), (160, 387), (159, 386), (158, 385), (157, 384), (173, 398), (133, 362), (155, 382), (154, 381), (153, 380),
    (145, 374), (144, 373), (163, 390), (7, 249), (70, 300), (63, 293), (105, 334), (66, 296), (107, 336), (55, 285), (65, 295), (52, 282), (53, 283), (46, 276),
    (50, 280), (234, 454), (61, 291), (185, 409), (40, 270), (39, 269), (37, 267), (146, 375), (91, 321), (181, 405), (84, 314)])
MIDLINE = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 164, 0, 11, 12, 13, 14, 15, 16, 17, 18, 200, 199, 175, 152]
near_side, far_side = L[PAIRS[:, 0]], L[PAIRS[:, 1]]
def misfit(v):
    n = unit(v[:3])
    swapped = near_side - 2 * (near_side @ n - v[3])[:, None] * n
    return (np.linalg.norm(swapped - far_side, axis=1) ** 1.2).sum() + 2 * (np.abs(2 * (L[MIDLINE] @ n - v[3])) ** 1.2).sum()
plane_fit = minimize(misfit, np.r_[unit((far_side - near_side).mean(0)), 3], method='Nelder-Mead', options=dict(maxiter=8000, xatol=1e-6, fatol=1e-6)).x
normal, offset = unit(plane_fit[:3]), plane_fit[3]
at_radius = RegularGridInterpolator((np.arange(RINGS + 1), np.arange(SIDES + 1)), np.c_[radius, radius[:, :1]])
def surface(d):
    a = np.arccos(np.clip(d[..., 2], -1, 1)); b = np.arctan2(d[..., 1], d[..., 0]) % (2 * np.pi)
    return at_radius(np.stack([np.interp(a, alpha, np.arange(RINGS + 1)), b / (2 * np.pi) * SIDES], -1))
twin = radius.copy()
for _ in range(25):
    p = dirs * twin[..., None]
    m = p - 2 * (p @ normal - offset)[..., None] * normal
    twin = twin * 0.5 + 0.5 * twin * surface(unit(m)) / np.linalg.norm(m, axis=-1)
far = step(0.0, 5.0, dirs * radius[..., None] @ normal - offset)
radius = radius + (twin - radius) * far
# The two halves meet without a corner on the chin, which is plain skin.
below = step(L[17, 1] - 0.02 * face, L[17, 1] - 0.10 * face, dirs[..., 1] * radius) * step(-0.3, 0.1, dirs[..., 2])
radius = radius + (gaussian_filter(radius, (5, 8), mode=('nearest', 'wrap')) - radius) * below
radius = clamp(chin(radius))
# Following a flat outline leaves a crease along the jaw and the far cheek. Blurred twice, so that it smooths without shrinking.
once = gaussian_filter(radius, (6, 9), mode=('nearest', 'wrap'))
jaw = step(L[17, 1] + 0.04 * face, L[17, 1] - 0.08 * face, dirs[..., 1] * radius)
jaw = np.maximum(jaw, step(0.4, 0.62, dirs[..., 0]) * step(L[280, 1], L[280, 1] - 0.15 * face, dirs[..., 1] * radius)) * step(-0.35, 0.0, dirs[..., 2])
radius = radius + (2 * once - gaussian_filter(once, (6, 9), mode=('nearest', 'wrap')) - radius) * gaussian_filter(jaw, 3)
print('after the symmetry: %.1f px outside the painted outline at most' % outside(radius).max())

# Fit check: how far the surface is from each landmark, in painting pixels.
err = np.abs(f(Lu[:468]) - np.linalg.norm(L[:468], axis=1))
print('landmark error px: median %.2f  p95 %.2f  max %.2f' % (np.median(err), np.percentile(err, 95), err.max()))
print('face height px %.1f  width %.1f  centre %s' % (face, width, C.round(1)))

# Own colours, used wherever the painting does not cover the head.
srgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
skin, blush, lip, white, irisc, dark, tooth, brow, hair = map(srgb, ('#d2a981', '#cf8a70', '#b0605a', '#a99a86', '#4d5450', '#3a1512', '#cdbb98', '#8f6238', '#3a2014'))
N = dirs.reshape(-1, 3)
colour = np.tile(skin, (len(N), 1))
def blend(c, w):
    global colour
    colour = colour * (1 - w[:, None]) + c * w[:, None]
near_dir = lambda i, spread: np.exp(-((1 - N @ Lu[i]) / spread))
blend(blush, 0.5 * np.maximum(near_dir(50, 0.06), near_dir(280, 0.06)) + 0.25 * near_dir(4, 0.004))
W = np.full(len(N), -1.0); full = np.zeros((len(N), 2)); ff = front.reshape(-1); full[ff] = plane
def region(ids, a, b):
    w = np.zeros(len(N)); w[ff] = step(a, b, signed(polygon(ids), plane)); return w
OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]]
blend(lip, 0.85 * region(OUTER, -0.01, 0.015))
for b in BROWS: blend(brow, 0.45 * region(b, -0.02, 0.03))
blend(dark, region(LIPS, -0.005, 0.02))
upper = L[13, 1] / L[13, 2]; lower = L[14, 1] / L[14, 2]
blend(tooth, region(LIPS, 0.0, 0.02) * (full[:, 1] > upper + (lower - upper) * 0.45))
for iris, ids in EYES.items():
    e = region(ids, -0.002, 0.008); centre = L[iris, :2] / L[iris, 2]
    r = np.linalg.norm(full - centre, axis=1); size = np.linalg.norm(L[iris + 1, :2] / L[iris + 1, 2] - centre)
    blend(white, e); blend(irisc, e * step(1.1, 0.9, r / size)); blend(dark * 0.4, e * step(0.5, 0.38, r / size))
    blend(dark, 0.5 * np.exp(-((np.abs(e - 0.35)) / 0.2) ** 2) * (e > 0.02))
crown = N[:, 1] * 0.95 - N[:, 2] * 0.75
scalp = np.maximum(step(0.34, 0.52, crown), step(0.12, -0.02, N[:, 2]) * step(-0.75, -0.6, N[:, 1]))
blend(hair, scalp)

peak = radius.max()
data = base64.b64encode(np.round(radius / peak * 65535).astype('<u2').tobytes()).decode()
json.dump({'rings': RINGS, 'sides': SIDES, 'peak': round(float(peak), 3), 'centre': C.round(3).tolist(),
           'right': right.round(5).tolist(), 'up': up.round(5).tolist(), 'forward': fwd.round(5).tolist(),
           'mirror': [*normal.round(5).tolist(), round(float(offset), 3)], 'iris': [L[468].round(2).tolist(), L[473].round(2).tolist()],
           'mouth': L[[13, 14, 78, 308]].round(2).tolist(), 'radius': data,
           'colour': base64.b64encode(np.clip(colour, 0, 255).round().astype('u1').tobytes()).decode()}, open(root.parent / 'src/assets/head.json', 'w'))
