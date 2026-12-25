"""Sculpts Ophelia's head as a closed surface and writes src/assets/head.json.

The face passes through 478 landmarks measured on the painting, so eyes, nose, mouth
and jaw sit where Millais put them. The part of the skull he hid is an ellipsoid with
average proportions. The surface is a radius over directions from the centre of the
head: rings around the face axis, denser on the face.

    pip install numpy scipy && python tools/build_head.py
"""
import base64, json, pathlib
import numpy as np
from scipy.interpolate import RBFInterpolator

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

# The head may not leave the outline Millais painted (hair included).
OUTLINE = (np.array([(75, 640), (85, 500), (140, 385), (215, 290), (300, 240), (440, 196), (520, 186), (600, 178), (700, 192),
    (760, 208), (850, 213), (960, 216), (1060, 262), (1150, 318), (1250, 353), (1310, 395), (1340, 470), (1343, 560), (1318, 690),
    (1240, 850), (1120, 960), (900, 985), (650, 960), (430, 900), (250, 830), (130, 740)], float) / 2 + [1450, 2650]) / 3.5435
def outside(r):
    q = C + (dirs[..., :1] * right + dirs[..., 1:2] * up + dirs[..., 2:] * fwd) * r[..., None]
    return -signed(OUTLINE, q[..., :2].reshape(-1, 2)).reshape(r.shape)
factor = np.ones_like(radius)
for _ in range(60):
    factor = np.where(outside(radius * factor) > 0, factor * 0.985, factor)
from scipy.ndimage import gaussian_filter
soft = gaussian_filter(factor, (3, 4), mode=('nearest', 'wrap'))
radius *= np.minimum(factor, soft) * 0.5 + soft * 0.5
print('outside the painted outline: %.1f px at most' % outside(radius).max())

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
           'mouth': L[[13, 14, 78, 308]].round(2).tolist(), 'radius': data,
           'colour': base64.b64encode(np.clip(colour, 0, 255).round().astype('u1').tobytes()).decode()}, open(root.parent / 'src/assets/head.json', 'w'))
