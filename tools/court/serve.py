"""Turns one recorded serve into the joints that frontend/src/components/court/motion.ts plays.

    python tools/court/serve.py 4D_66.mat frontend/src/components/court/serve.json      (needs numpy and scipy)

The recording is not in this repository. It is 4D_66.mat of the dataset for "Exploratory Proof-of-Concept: Predicting the
Outcome of Tennis Serves Using Motion Capture and Deep Learning", by G. Durlind, U. Martinez-Hernandez and T. Assaf,
University of Bath (2025), https://doi.org/10.15125/BATH-01454, CC BY 4.0.

Joint centres are functional: the point that both rigid segments agree on over the whole movement.
"""
import json
import sys

import numpy as np
import scipy.io as sio

# Markers of each body segment.
SEGMENTS = dict(
    head=[3, 4, 5, 6], chest=[7, 9, 10, 27, 44], uaR=range(28, 37), faR=[37, 38, 39], haR=[40, 41, 42, 43], uaL=range(11, 18), faL=range(18, 27),
    pelvis=range(45, 51), thR=range(51, 56), shR=range(56, 62), thL=[63, 64, 65, 66], shL=range(67, 72),
)
SEGMENTS = {name: list(markers) for name, markers in SEGMENTS.items()}
JOINTS = dict(
    shR=("chest", "uaR"), elR=("uaR", "faR"), shL=("chest", "uaL"), elL=("uaL", "faL"),
    hiR=("pelvis", "thR"), knR=("thR", "shR"), hiL=("pelvis", "thL"), knL=("thL", "shL"),
)
ORDER = ["pelvis", "neck", "head", "shR", "elR", "haR", "shL", "elL", "haL", "hiR", "knR", "anR", "toR", "hiL", "knL", "anL", "toL", "tip"]  # J in figure.ts
FPS = 180


def rigid(markers):
    """Rotation of a segment in every frame, against its mean shape, and its centre."""
    p = markers.transpose(2, 0, 1)
    ref = p[0] - p[0].mean(0)
    for _ in range(3):
        turns = []
        for q in p:
            u, _, vt = np.linalg.svd(ref.T @ (q - q.mean(0)))
            turns.append(vt.T @ np.diag([1, 1, np.sign(np.linalg.det(vt.T @ u.T))]) @ u.T)
        ref = np.mean([(r.T @ (q - q.mean(0)).T).T for r, q in zip(turns, p)], 0)
    return np.array(turns), p.mean(1)


def joint(a, b, guess, weight=0.02):
    """The point fixed to both segments, pulled a little towards the guess."""
    (ra, ca), (rb, cb) = a, b
    n, w = len(ra), weight * np.sqrt(len(ra))
    m, y = np.zeros((3 * n + 6, 6)), np.zeros(3 * n + 6)
    for i in range(n):
        m[3 * i:3 * i + 3, :3], m[3 * i:3 * i + 3, 3:], y[3 * i:3 * i + 3] = ra[i], -rb[i], cb[i] - ca[i]
    m[3 * n:3 * n + 3, :3], y[3 * n:3 * n + 3] = np.eye(3) * w, w * (ra[0].T @ (guess - ca[0]))
    m[3 * n + 3:, 3:], y[3 * n + 3:] = np.eye(3) * w, w * (rb[0].T @ (guess - cb[0]))
    s = np.linalg.lstsq(m, y, rcond=None)[0]
    return (np.einsum("nij,j->ni", ra, s[:3]) + ca + np.einsum("nij,j->ni", rb, s[3:]) + cb) / 2


def joints(path):
    a = sio.loadmat(path)["Serves3D"]
    turns = {name: rigid(a[markers]) for name, markers in SEGMENTS.items()}
    frames = lambda markers: a[markers].transpose(2, 0, 1)

    def nearest(s, t):
        """Halfway between the two closest markers of both segments, in the first frame."""
        p, q = a[SEGMENTS[s]][:, :, 0], a[SEGMENTS[t]][:, :, 0]
        i, k = np.unravel_index((d := np.linalg.norm(p[:, None] - q[None], axis=2)).argmin(), d.shape)
        return (p[i] + q[k]) / 2

    j = {name: joint(turns[s], turns[t], nearest(s, t)) for name, (s, t) in JOINTS.items()}
    j["head"], j["haR"] = frames(SEGMENTS["head"]).mean(1), frames(SEGMENTS["haR"]).mean(1)
    j["pelvis"], j["neck"] = (j["hiR"] + j["hiL"]) / 2, (j["shR"] + j["shL"]) / 2
    arm = frames(SEGMENTS["faL"])  # the left hand has no markers: the far end of the forearm
    j["haL"] = arm[:, np.argsort(-np.linalg.norm(arm - j["elL"][:, None], axis=2).mean(0))[:3]].mean(1)
    for side in "RL":
        shank = frames(SEGMENTS[f"sh{side}"])
        j[f"an{side}"] = shank[:, np.argsort(shank[0, :, 2])[:2]].mean(1)
    j["toR"] = a[62].T
    foot = frames([72, 73, 74])
    j["toL"] = foot[:, np.argmax(np.linalg.norm(foot[0] - j["anL"][0], axis=1))]
    j["tip"] = frames([0, 1, 2]).mean(1)
    shin = j["anL"] - j["knL"]  # its lowest markers sit half way down
    j["anL"] = j["knL"] + shin / np.linalg.norm(shin, axis=1)[:, None] * 416
    return j


def main(source, target):
    j = joints(source)
    contact = int(j["tip"][:, 2].argmax())
    # The player's own frame: forward to the net, up, right. Metres, for a person of 1.85 m.
    forward = (j["tip"][contact + 4] - j["tip"][contact - 4]) * [1, 1, 0]
    forward /= np.linalg.norm(forward)
    up = np.array([0, 0, 1.0])
    p = np.stack([j[name] for name in ORDER], 1) / 1000
    origin = p[0, 0] * [1, 1, 0]
    local = np.stack([(p - origin) @ forward, (p - origin) @ up, (p - origin) @ np.cross(forward, up)], -1)
    local *= 1.85 / (local[0, 2, 1] + 0.13)
    local[..., 1] -= min(local[0, 12, 1], local[0, 16, 1]) - 0.03
    # Seconds to the contact: few samples to load the legs, many around the hit.
    t = np.concatenate([np.arange(-1.44, -0.36, 1 / 15), np.arange(-0.36, 0.205, 1 / 60)])
    at = np.clip(contact + t * FPS, 0, len(local) - 1)
    poses = [local[int(i)] * (1 - i % 1) + local[min(len(local) - 1, int(i) + 1)] * (i % 1) for i in at]
    with open(target, "w") as f:
        json.dump(dict(t=[round(float(x), 4) for x in t], p=[[int(round(c * 100)) for c in pose.ravel()] for pose in poses]), f, separators=(",", ":"))


main(*sys.argv[1:])
