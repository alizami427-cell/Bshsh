#!/usr/bin/env python3
"""Generate the verified easing table straight from the EZ object in mograph_kit.tsx.

Single source of truth: the table can never drift from the code.

Usage:
  python3 gen_easing_table.py [path/to/mograph_kit.tsx] > references/easing-table.md
  python3 gen_easing_table.py --check            # exit 1 if any '// (NN.N% @ t=MM%)' comment in the kit is off by >0.3
"""
import re
import sys
from pathlib import Path

PROBES = (0.10, 0.25, 0.50, 0.75, 0.90)


def bezier_y(x1, y1, x2, y2, t):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        u = (lo + hi) / 2
        x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3
        lo, hi = (u, hi) if x < t else (lo, u)
    u = (lo + hi) / 2
    return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3


def parse_kit(path):
    src = Path(path).read_text()
    curves = []
    for m in re.finditer(r"^\s*(\w+):\s*Easing\.bezier\(([^)]*)\),?\s*(//.*)?$", src, re.M):
        name, args, comment = m.group(1), m.group(2), m.group(3) or ""
        curves.append((name, tuple(float(a) for a in args.split(",")), comment))
    return curves


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    path = args[0] if args else str(Path(__file__).with_name("mograph_kit.tsx"))
    curves = parse_kit(path)
    if "--check" in sys.argv:
        bad = 0
        for name, p, comment in curves:
            for pct, t in re.findall(r"([\d.]+)%\s*@\s*t=(\d+)%", comment):
                got = bezier_y(*p, int(t) / 100) * 100
                if abs(got - float(pct)) > 0.3:
                    bad += 1
                    print(f"MISMATCH {name}: comment says {pct}% @ t={t}%, computed {got:.1f}%")
        print("OK" if not bad else f"{bad} mismatch(es)")
        sys.exit(1 if bad else 0)
    print("# Tabel Kurva EZ (di-generate dari mograph_kit.tsx - jangan edit manual)\n")
    print("Jalankan `python3 scripts/gen_easing_table.py > references/easing-table.md` setelah mengubah EZ.\n")
    print("| Nama | cubicBezier (x1, y1, x2, y2) | " + " | ".join(f"t={int(t*100)}%" for t in PROBES) + " | Catatan |")
    print("|---|---|" + "---|" * len(PROBES) + "---|")
    for name, p, comment in curves:
        vals = " | ".join(f"{bezier_y(*p, t) * 100:.1f}%" for t in PROBES)
        note = comment.lstrip("/ ").strip()
        print(f"| EZ.{name} | ({', '.join(f'{v:g}' for v in p)}) | {vals} | {note} |")


if __name__ == "__main__":
    main()
