# Fits an orthographic camera (yaw, scale, offset) to each photo from Vision landmarks.
# Head frame: metres, origin at the centre of the head, y up, z towards the face.
import json, math, sys

TEMPLATE = {  # rough adult head
    "pupilL": (-0.031, 0.02, 0.082), "pupilR": (0.031, 0.02, 0.082),
    "nose": (0.0, -0.022, 0.108), "mouth": (0.0, -0.06, 0.09), "chin": (0.0, -0.1, 0.072),
}

def landmarks2d(e):
    lm = e["landmarks"]
    lips = lm["outerLips"]; contour = lm["faceContour"]
    return {
        "pupilL": lm["leftPupil"][0], "pupilR": lm["rightPupil"][0],
        "nose": lm["noseCrest"][3],  # index 3 is the tip; the last two are the nostril wings
        "mouth": [sum(p[0] for p in lips) / len(lips), sum(p[1] for p in lips) / len(lips)],
        "chin": contour[len(contour) // 2],
    }

def solve3(A, b):  # 3x3 linear solve (Cramer's rule)
    def det(m): return (m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]))
    d = det(A); out = []
    for i in range(3):
        m = [row[:] for row in A]
        for r in range(3): m[r][i] = b[r]
        out.append(det(m) / d)
    return out

def fit(e):
    pts = landmarks2d(e)
    best = None
    for deg in range(-90, 91):
        th = math.radians(deg)
        rows, rhs = [], []
        for k, (X, Y, Z) in TEMPLATE.items():
            u, v = pts[k]
            xr = X * math.cos(th) + Z * math.sin(th)
            rows.append((xr, 1, 0)); rhs.append(u)   # u = s*xr + tx
            rows.append((-Y, 0, 1)); rhs.append(v)   # v = -s*y + ty
        AtA = [[sum(r[i] * r[j] for r in rows) for j in range(3)] for i in range(3)]
        Atb = [sum(r[i] * y for r, y in zip(rows, rhs)) for i in range(3)]
        s, tx, ty = solve3(AtA, Atb)
        err = math.sqrt(sum((s * r[0] + tx * r[1] + ty * r[2] - y) ** 2 for r, y in zip(rows, rhs)) / len(rows))
        if s > 0 and (best is None or err < best["err"]):
            best = {"yaw": deg, "s": s, "tx": tx, "ty": ty, "err": err}
    return best

data = json.load(open(sys.argv[1]))
cams = {}
for e in data:
    c = fit(e); cams[e["file"]] = c
    print(f'{e["file"]}: yaw {c["yaw"]:+4d}°  scale {c["s"]:.0f}px/m  centre ({c["tx"]:.0f},{c["ty"]:.0f})  rms {c["err"]:.1f}px')
json.dump(cams, open(sys.argv[2], "w"), indent=1)
