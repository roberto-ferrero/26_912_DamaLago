"""Models Ophelia's hands as blended capsules and writes src/assets/hands.json.

Joints were traced over the painting; their depth comes from MediaPipe Hands.

    pip install numpy scikit-image && python tools/build_hands.py
"""
import base64, json, pathlib
import numpy as np
from skimage.measure import marching_cubes

root = pathlib.Path(__file__).resolve().parent
SCALE = 700 / 900 / 3.5435          # tracing units to pixels of the 2000x1360 reference

# Chains of (x, y, z, radius); z away from the viewer. `k` softens the joins.
LEFT = dict(origin=(930 - 350 / 3.5435, 800 - 350 / 3.5441), chains=[
    [(368, 478, -40, 50), (366, 410, -80, 42), (398, 362, -112, 30), (432, 312, -142, 20)],
    [(425, 452, -112, 30), (468, 390, -160, 24), (466, 335, -188, 21), (447, 296, -200, 15)],
    [(480, 462, -105, 30), (512, 392, -152, 24), (504, 322, -170, 21), (474, 264, -176, 15)],
    [(533, 466, -92, 29), (560, 405, -128, 23), (547, 345, -135, 20), (521, 296, -136, 15)],
    [(570, 452, -82, 27), (605, 408, -108, 21), (603, 360, -112, 18), (581, 318, -112, 13)],
    [(340, 445, -30, 58), (400, 485, -40, 66), (480, 480, -52, 52), (540, 474, -62, 38)],
    [(388, 505, -10, 84), (365, 620, 30, 84), (330, 740, 80, 84), (270, 880, 150, 88)],
])
RIGHT = dict(origin=(705 - 350 / 3.5435, 985 - 350 / 3.5441), chains=[
    [(272, 328, -62, 20), (232, 420, -80, 28), (226, 495, -52, 30), (262, 545, -10, 32)],
    [(314, 338, -66, 19), (290, 412, -88, 27), (290, 492, -58, 29), (312, 552, -12, 30)],
    [(350, 348, -62, 18), (344, 420, -84, 26), (346, 498, -56, 28), (372, 556, -10, 29)],
    [(388, 356, -54, 17), (394, 430, -72, 24), (404, 500, -48, 26), (428, 552, -6, 28)],
    [(425, 400, -34, 34), (480, 440, -36, 44), (522, 505, -20, 42)],
    [(330, 480, 20, 62), (430, 480, 18, 74), (520, 478, 12, 72), (600, 480, 26, 54), (662, 494, 80, 38), (690, 505, 170, 32)],
])

def capsule(p, a, b, ra, rb):
    ab = b - a
    h = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * ab, axis=-1) - (ra + (rb - ra) * h)

def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4

def sculpt(hand, step=7.5):
    pts = np.array([q for c in hand['chains'] for q in c], float)
    lo, hi = (pts[:, :3] - pts[:, 3:]).min(0) - 15, (pts[:, :3] + pts[:, 3:]).max(0) + 15
    axes = [np.arange(l, h, step) for l, h in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    total = None
    for i, chain in enumerate(hand['chains']):
        q = np.array(chain, float); d = None
        for a, b in zip(q, q[1:]):
            s = capsule(grid, a[:3], b[:3], a[3], b[3])
            d = s if d is None else smin(d, s, 10)
        total = d if total is None else smin(total, d, 12 if i < 5 else 26)
    v, f, _, _ = marching_cubes(total, 0, spacing=(step,) * 3)
    v = v + lo
    out = np.c_[hand['origin'][0] + v[:, 0] * SCALE, hand['origin'][1] + v[:, 1] * SCALE, v[:, 2] * SCALE]
    a, b, c = out[f[:, 0]], out[f[:, 1]], out[f[:, 2]]
    volume = np.einsum('ij,ij->i', a, np.cross(b, c)).sum()
    if volume < 0: f = f[:, ::-1]            # image axes are mirrored (y down, z away)
    low, size = out.min(0), np.ptp(out, axis=0)
    pack = lambda x: base64.b64encode(np.ascontiguousarray(x).astype('<u2').tobytes()).decode()
    print(len(out), 'vertices', len(f), 'triangles')
    return dict(low=low.round(3).tolist(), size=size.round(3).tolist(), position=pack(np.round((out - low) / size * 65535)), index=pack(f))

json.dump({'left': sculpt(LEFT), 'right': sculpt(RIGHT)}, open(root.parent / 'src/assets/hands.json', 'w'))
