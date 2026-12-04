"""Draw the Analog tuxedo cat on a 48 x 52 grid, then expand each dot 4x."""
from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parents[2] / "public/pet/assets"
# 0 is outside the silhouette, 1 is the screen, and 2 is ink.
CLEAR, PAPER, INK = range(3)
FRAMES = (6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8)


# Sampled from the supplied eye reference on a smaller 7 x 6 pixel grid.
# The left eye has a detached glint. The right crescent joins at the bottom.
EYES = (
    (10, 18, (
        "..##...", ".##..#.", "###..#.", "###....", "###....", ".####..",
    )),
    (22, 19, (
        ".##....", ".#...#.", "##...##", "##...##", "##...##", ".#####.",
    )),
)


def draw_eyes(draw, head_x, head_y, shut):
    for left, top, grid in EYES:
        x, y = left + head_x, top + head_y
        draw.rectangle((x, y, x + len(grid[0]) - 1, y + len(grid) - 1), fill=INK)
        if shut:
            draw.line([(x + 1, y + 4), (x + 2, y + 3),
                       (x + 4, y + 3), (x + 5, y + 4)], PAPER)
            continue
        for dy, line in enumerate(grid):
            for dx, dot in enumerate(line):
                if dot == "#":
                    draw.point((x + dx, y + dy), PAPER)


def draw_cat(row, frame):
    tile = Image.new("L", (48, 52), CLEAR)
    draw = ImageDraw.Draw(tile)
    jumping = row == 4
    walking = row in (1, 2)
    sleep = row == 6
    glance_x = glance_y = 0
    if row >= 9:
        angle = ((row - 9) * 8 + frame) * pi / 8
        glance_x, glance_y = round(sin(angle)), -round(cos(angle))
    lift = (1, -2, -4, -3, 1)[frame] if jumping else 0
    if walking:
        lift = -(frame % 4 == 1)
    nod = 2 if row in (7, 8) and frame in (2, 3) else 0
    if sleep:
        nod += 3
    head_x = glance_x + (1 if row == 8 else 0)
    head_y = lift + nod
    if row == 5:  # Flinch, duck, then peek up after an abandoned session.
        head_y += (0, 1, 3, 5, 5, 4, 2, 1)[frame]
    if row >= 9:
        head_x = round(2 * sin(angle))
        head_y = -round(2 * cos(angle))

    # A hooked tail, with just the tip cut back into the paper.
    sway = (0, 1, 2, 1, 0, -1, -2, -1)[frame] if row < 9 else -glance_x
    tail = [(28, 45), (34, 45), (38, 41), (39, 36),
            (37+sway, 31), (38+sway, 28), (40+sway, 27), (41+sway, 29)]
    tp = [(x, y+lift) for x, y in tail]
    draw.line(tp, INK, width=5, joint="curve")
    draw.line(tp[-3:], PAPER, width=2)
    # Back, flank and breast. Paws stay on one baseline for all seated poses.
    def polygon(points, color=INK):
        draw.polygon([(x,y+lift) for x,y in points], fill=color)
    polygon([(14,29),(25,27),(29,29),(32,34),(33,39),(35,42),(35,46),
             (32,48),(10,48),(8,46),(9,42),(10,36)])
    polygon([(14,30),(24,28),(27,30),(26,33),(23,34),(22,37),(19,40),
             (18,42),(16,39),(13,37),(13,34)], PAPER)
    draw.line([(28,38+lift),(26,40+lift),(25,44+lift)], PAPER, 1)
    stepping = (0,1,2,1,0,-1,-2,-1)[frame] if walking else 0
    for x,dy in [(12,stepping),(20,-stepping)]:
        y = 44 + lift - max(0,dy) - (1 if jumping and lift<0 else 0)
        draw.rounded_rectangle((x,y,x+5,y+3),radius=1,fill=PAPER)
        draw.point((x+2,y+3), INK)
    # Triangular ears, cheek tufts and an off-centre tuxedo blaze.
    def face(points, color=INK):
        draw.polygon([(x+head_x,y+head_y) for x,y in points],fill=color)
    face([(7,10),(7,6),(9,6),(15,12),(23,12),(29,6),(31,6),(31,19),
          (32,22),(32,25),(30,28),(27,30),(23,32),(15,32),
          (11,30),(7,28),(5,25),(5,22),(7,18)])
    face([(9,10),(13,14),(9,16)],PAPER)
    face([(25,14),(29,10),(29,17)],PAPER)
    face([(18,14),(21,13),(21,16),(19,19),(18,23),(22,25),(26,25),
          (29,26),(25,29),(21,30),(17,30),(12,28),(9,25),(13,25),
          (16,23),(18,20)], PAPER)
    # Head turns carry the entire eye silhouette and its glint together.
    shut = (sleep and frame in (2, 3, 4)) or (row == 0 and frame == 4) or (row == 5 and frame in (3, 4))
    draw_eyes(draw, head_x, head_y, shut)
    face([(17,25),(19,25),(18,26)], INK)
    for x,y in [(14,26),(23,26),(17,28),(19,28),(18,27)]:
        draw.point((x+head_x,y+head_y),INK)
    if row in (3,7):
        # Wave and work lift one white mitten clear of the bib.
        paw_y = ((38,34,31,35) if row==3 else (41,40,38,39,41,42))[frame] + lift
        draw.line([(12,43+lift),(9,paw_y+2),(6,paw_y)],INK,5)
        draw.rounded_rectangle((4,paw_y-2,9,paw_y+2),radius=1,fill=INK)
        draw.rectangle((5,paw_y-1,8,paw_y+1),fill=PAPER)
    if walking and row == 1:
        tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return tile


def main():
    sheet = Image.new("L", (48*8, 52*11), CLEAR)
    for row, count in enumerate(FRAMES):
        for frame in range(count):
            sheet.paste(draw_cat(row, frame), (48*frame, 52*row))
    # Two binary masks: original silhouette (paper backing) and ink detail.
    for filename, cutoff in (("analog-cat.png", PAPER), ("analog-cat-ink.png", INK)):
        mask = sheet.point(lambda p: 255 if p >= cutoff else 0)
        if cutoff == PAPER:
            # A single pale edge keeps the tuxedo visible on dark desktops.
            mask = mask.filter(ImageFilter.MaxFilter(3))
        mask = mask.resize((1536, 2288), Image.Resampling.NEAREST).convert("1")
        mask.save(ASSETS/filename, transparency=0, optimize=True)


if __name__ == "__main__":
    main()
