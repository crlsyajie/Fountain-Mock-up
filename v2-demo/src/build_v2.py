"""Build the V2 screen-guide demo: textures (higher res, V2 only) + compiled tower_v2.ts -> one standalone index.html."""
import base64, io, json, os, subprocess, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(HERE, "..", ".."))
CAP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "Screen-content", "01_Cap_LED1B_896x768.png")
def uri(path, size, q=88):
    im = Image.open(path).convert("RGB").resize(size, Image.LANCZOS); b = io.BytesIO(); im.save(b, "JPEG", quality=q, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
P = os.path.join(E, "Photo-cards")
tex = {
  "cream": [{"key": "V2", "title": "Photo, cream, gradient",
             "img": uri(os.path.join(E, "Cream-card", "Cream_V2_Photo-cream-gradient_1408x5888.png"), (704, 2944)), "thumb": ""}],
  "black": uri(os.path.join(E, "Black-card", "LED2B_black-card_1152x1024.png"), (576, 512)),
  "cap": uri(CAP, (448, 384)),
  "download": uri(os.path.join(E, "Download-panel", "LED4A_download-panel_1024x2304.png"), (512, 1152)),
  "stripTall": uri(os.path.join(E, "Black-strips", "LED5_black-strip_384x3328.png"), (192, 1664)),
  "stripShort": uri(os.path.join(E, "Black-strips", "LED5_black-strip_384x3072.png"), (192, 1536)),
  "photos": {k: uri(os.path.join(P, f), (1024, 1024), 85) for k, f in
             (("Discover", "Discover New Places_2304x2304.png"), ("Reward", "Get Rewarded_2304x2304.png"),
              ("Meal", "Every Meal_2304x2304.png"), ("Beach", "Beach Days_2304x2304.png"))},
}
# large previews for the click-to-enlarge viewer (long side 1800 px), keyed by guide number
C = os.path.join(HERE, "..", "Screen-content")
def preview(fn, long=1800, q=86):
    im = Image.open(os.path.join(C, fn)).convert("RGB"); sc = min(1, long / max(im.size))
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS); b = io.BytesIO()
    if fn.startswith("04_"): im.save(b, "PNG", optimize=True); return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
    im.save(b, "JPEG", quality=q, optimize=True); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
files = sorted(f for f in os.listdir(C) if f.endswith(".png"))
tex["content"] = {}
for f in files:
    tex["content"].setdefault(str(int(f[:2])), []).append(preview(f))

# content batches (per face: front, right, back, left): cream panel + photo card share one photo; V2 keeps the original cream on all faces
V = os.path.join(E, "Cream-card", "V2-photo-versions"); W = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "web-video")
def vid(path):
    return "data:video/mp4;base64," + base64.b64encode(open(path, "rb").read()).decode()
def thumb(path, long=1400, q=84):
    im = Image.open(path).convert("RGB"); sc = min(1, long / max(im.size)); im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=q, optimize=True); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
B1 = [("Discover New Places", "02_Discover"), ("Get Rewarded", "01_Get-Rewarded"), ("Every Meal", "03_Every-Meal"), ("Beach Days", "04_Beach-Days")]
B2 = [("2000+ Destinations", "05_Destinations"), ("Manage Education", "06_Education"), ("Your Next Staycation", "07_Staycation"), ("Find Your Next Home", "08_Home")]
def batch(rows, same_cream=False):
    sq = [os.path.join(P, f"{n}_2304x2304.png") for n, _ in rows]
    cr = [os.path.join(E, "Cream-card", "Cream_V2_Photo-cream-gradient_1408x5888.png")] if same_cream else [os.path.join(V, f"Cream_V2_{c}_1408x5888.png") for _, c in rows]
    content = {"3": [thumb(p, 1800) for p in cr]}
    for i, p in enumerate(sq): content[str(5 + i)] = [thumb(p)]
    return {"cream": [uri(p, (704, 2944)) for p in cr], "square": [uri(p, (1024, 1024), 85) for p in sq], "names": [n for n, _ in rows], "content": content, "sameCream": same_cream}
if W:
    tex["batches"] = {"images": [batch(B1), batch(B2), batch(B1, True)],
                      "videos": {"cream": [vid(os.path.join(W, f"cr{i}.mp4")) for i in range(1, 5)], "square": [vid(os.path.join(W, f"sq{i}.mp4")) for i in range(1, 5)],
                                 "names": ["Discover → Destinations", "Get Rewarded → Education", "Every Meal → Staycation", "Beach → Home"]}}
tsc = "/Users/carlosfetizanan/video-projects/my-remotion/node_modules/typescript/bin/tsc"
subprocess.run(["node", tsc, os.path.join(HERE, "tower_v2.ts"), "--target", "ES2019", "--lib", "ES2019,DOM,DOM.Iterable",
                "--strict", "--noUnusedLocals", "--outDir", os.path.join(HERE, "build")], check=True)
js = open(os.path.join(HERE, "build", "tower_v2.js")).read()
page = open(os.path.join(HERE, "page_template_v2.html")).read()
assert "/*__TOWER_JS__*/" in page and "/*__TEX_INLINE__*/" in page
page = page.replace("/*__TEX_INLINE__*/", "window.__TEX__ = " + json.dumps(tex) + ";").replace("/*__TOWER_JS__*/", js)
out = os.path.join(HERE, "..", "Sheikh-Zayed-Fountain_V2_3D-demo.html")
open(out, "w").write(page); print("wrote", os.path.normpath(out), round(len(page) / 1e6, 2), "MB")
