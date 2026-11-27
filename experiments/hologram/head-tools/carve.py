# Visual hull from the segmentation masks, then colours each surface point from the photo that faces it best.
# Output: JSON {count, stride: 8, data: base64 Float32 [x, y, z, nx, ny, nz, lum, edge] * count}, metres, head frame.
import base64, json, math, random, struct, sys
from PIL import Image, ImageFilter

photos_dir, cams_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
cams = json.load(open(cams_path))
HALF = 2  # work at half resolution: faster, and edges at a scale that reads as features

views = []
for f, c in cams.items():
    stem = f.rsplit(".", 1)[0]
    img = Image.open(f"{photos_dir}/{f}").convert("L")
    msk = Image.open(f"{photos_dir}/{stem}.mask.png").convert("L")
    W, H = img.width // HALF, img.height // HALF
    img, msk = img.resize((W, H)), msk.resize((W, H)).filter(ImageFilter.MaxFilter(9))  # grow ~6 mm so small fit errors don't shave the head
    th = math.radians(c["yaw"])
    views.append({
        "name": f, "W": W, "H": H, "lum": list(img.getdata()), "mask": list(msk.getdata()), "front": c["yaw"] == 0,
        "s": c["s"] / HALF, "tx": c["tx"] / HALF, "ty": c["ty"] / HALF,
        "cos": math.cos(th), "sin": math.sin(th), "dir": (math.sin(th), 0.0, math.cos(th)),
    })

def project(v, X, Y, Z):
    return v["s"] * (X * v["cos"] + Z * v["sin"]) + v["tx"], -v["s"] * Y + v["ty"]

def px(arr, v, u, w):
    ui, wi = int(u), int(w)
    if ui < 0 or wi < 0 or ui >= v["W"] or wi >= v["H"]: return None
    return arr[wi * v["W"] + ui]

# --- carve -------------------------------------------------------------------------------
VOX = 0.003
X0, X1, Y0, Y1, Z0, Z1 = -0.14, 0.14, -0.16, 0.24, -0.13, 0.19
nx, ny, nz = int((X1 - X0) / VOX), int((Y1 - Y0) / VOX), int((Z1 - Z0) / VOX)
occ = bytearray(nx * ny * nz)
idx = lambda i, j, k: (k * ny + j) * nx + i

def head_prior(X, Y, Z):
    if Y < -0.095 and X * X + (Z + 0.015) ** 2 > 0.055 ** 2: return False     # below the jaw keep only the neck, not the hoodie
    if Y < -0.14: return False
    if Z < 0 and (X / 0.1) ** 2 + ((Y - 0.03) / 0.17) ** 2 + (Z / 0.125) ** 2 > 1: return False  # the cameras never saw the back
    return True

for k in range(nz):
    Z = Z0 + (k + 0.5) * VOX
    for j in range(ny):
        Y = Y0 + (j + 0.5) * VOX
        for i in range(nx):
            X = X0 + (i + 0.5) * VOX
            if not head_prior(X, Y, Z): continue
            misses = 0
            for v in views:
                m = px(v["mask"], v, *project(v, X, Y, Z))
                if m is not None and m < 110: misses += 1
                if misses: break
            if not misses: occ[idx(i, j, k)] = 1   # every photo must agree

# --- surface, normals, colour ----------------------------------------------------------------
def sobel(v, u, w):
    g = lambda a, b: px(v["lum"], v, u + a, w + b) or 0
    gx = g(1, -1) + 2 * g(1, 0) + g(1, 1) - g(-1, -1) - 2 * g(-1, 0) - g(-1, 1)
    gy = g(-1, 1) + 2 * g(0, 1) + g(1, 1) - g(-1, -1) - 2 * g(0, -1) - g(1, -1)
    return min(1.0, math.hypot(gx, gy) / 255 * 1.4)

out = []
random.seed(7)
for k in range(1, nz - 1):
    for j in range(1, ny - 1):
        for i in range(1, nx - 1):
            if not occ[idx(i, j, k)]: continue
            n = [0.0, 0.0, 0.0]; empty = 0
            for dk in (-1, 0, 1):
                for dj in (-1, 0, 1):
                    for di in (-1, 0, 1):
                        if not occ[idx(i + di, j + dj, k + dk)]:
                            empty += 1; n[0] += di; n[1] += dj; n[2] += dk
            if empty == 0: continue
            L = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1
            n = [c / L for c in n]
            X, Y, Z = X0 + (i + 0.5) * VOX, Y0 + (j + 0.5) * VOX, Z0 + (k + 0.5) * VOX
            facing = max(0.0, n[2])
            for _ in range(2 + int(5 * facing ** 2)):                 # more particles where the face is
                px3 = X + (random.random() - 0.5) * VOX, Y + (random.random() - 0.5) * VOX, Z + (random.random() - 0.5) * VOX
                lum = edge = wsum = 0.0
                for v in views:
                    d = n[0] * v["dir"][0] + n[2] * v["dir"][2]
                    if d < 0.25: continue
                    u, w = project(v, *px3)
                    m, l = px(v["mask"], v, u, w), px(v["lum"], v, u, w)
                    if m is None or l is None or m < 110: continue
                    wt = d ** 6 * (3.0 if v["front"] else 1.0)          # the front photo leads wherever it can see
                    lum += wt * l / 255; edge += wt * sobel(v, u, w); wsum += wt
                if wsum > 0: lum /= wsum; edge /= wsum
                else: lum, edge = 0.16, 0.08                          # unseen (back of the head): hair
                out.extend([*px3, n[0], n[1], n[2], lum, edge])

count = len(out) // 8
blob = struct.pack(f"<{len(out)}f", *out)
json.dump({"count": count, "stride": 8, "data": base64.b64encode(blob).decode()}, open(out_path, "w"))
print(f"grid {nx}x{ny}x{nz}, occupied {sum(occ)}, particles {count}, {len(blob) // 1024} KB")
