#!/usr/bin/env python3
"""선수 캐릭터 그림을 투명 PNG로 뽑는다. 그림 원본은 직접 그린 SVG 생성기(gen_art.py)."""
import os, sys, subprocess, tempfile
from PIL import Image
sys.path.insert(0, sys.argv[1])          # gen_art.py 가 있는 폴더
import gen_art as A
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sprites")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
CH = {
    "rabbit": [A.rabbit(feet="sit"), A.rabbit(eyes="happy", arms="up") if True else ""],
    "turtle": [A.turtle(legs="A"), A.turtle(legs="B")],
    "hedgehog": [A.dorani("open")],
    "squirrel": [A.squirrel()],
    "sparrow": [A.sparrow()],
    "frog": [A.frog()],
}
tmp = tempfile.mkdtemp()
for name, poses in CH.items():
    for i, inner in enumerate(poses):
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"><g transform="translate(500 700)">{inner}</g></svg>'
        html = os.path.join(tmp, "a.html"); png = os.path.join(tmp, "a.png")
        open(html, "w").write(f'<body style="margin:0;background:transparent">{svg}</body>')
        subprocess.run([CHROME, "--headless=new", "--default-background-color=00000000", "--hide-scrollbars",
                        "--window-size=1200,1200", f"--screenshot={png}", "file://" + html],
                       check=True, capture_output=True)
        im = Image.open(png).convert("RGBA"); im = im.crop(im.getbbox())
        im.thumbnail((360, 360), Image.LANCZOS)
        im.save(os.path.join(OUT, f"{name}{i}.png")); print(name, i, im.size)
