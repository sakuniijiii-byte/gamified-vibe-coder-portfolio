#!/usr/bin/env python3
"""Install headless Blender (the official `bpy` wheel) for building game assets.

    python3 tools/setup_blender.py [--dir /tmp/blender-env]

Creates a virtualenv with bpy + mesh tools and a `blender` command that accepts
the usual `blender --background [file.blend] --python script.py -- args` form.

On servers without a desktop, bpy fails to load because a few X11/GL libraries
are missing. Those are only called by the windowing code, never by headless
Cycles renders, so this builds tiny stand-in libraries for whichever are absent.
Nothing is installed system-wide.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

PACKAGES = ["bpy==5.0.1", "numpy<2", "trimesh", "xatlas", "pillow", "soundfile", "scipy"]

SHIM = '''#!{python}
import os, runpy, sys
argv = sys.argv[1:]
if "--version" in argv:
    import bpy
    print("Blender", bpy.app.version_string)
    raise SystemExit
import bpy
scripts, blend, i = [], None, 0
exit_code = 1
while i < len(argv) and argv[i] != "--":
    arg = argv[i]
    if arg in ("--python", "-P"):
        scripts.append(argv[i + 1]); i += 1
    elif arg == "--python-exit-code":
        exit_code = int(argv[i + 1]); i += 1
    elif arg.endswith(".blend"):
        blend = arg
    i += 1
if blend:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
else:
    bpy.ops.wm.read_factory_settings()
for script in scripts:
    sys.argv = ["blender", *argv]
    sys.path.insert(0, os.path.dirname(os.path.abspath(script)))
    try:
        runpy.run_path(script, run_name="__main__")
    except SystemExit:
        raise
    except BaseException:
        import traceback
        traceback.print_exc()
        sys.stdout.flush()
        os._exit(exit_code)
'''


def run(*cmd):
    subprocess.run([str(c) for c in cmd], check=True)


def missing_libraries(module: Path) -> list[str]:
    out = subprocess.run(["ldd", str(module)], capture_output=True, text=True).stdout
    return re.findall(r"^\s*(\S+) => not found", out, re.M)


def build_stubs(module: Path, libdir: Path) -> list[str]:
    missing = missing_libraries(module)
    if not missing:
        return []
    if not shutil.which("gcc"):
        sys.exit(f"Missing libraries {missing} and no gcc to build stand-ins.")
    # The libraries bundled with bpy import from the same system libraries.
    symbols = set()
    for so in [module, *module.parent.glob("lib/*.so*")]:
        nm = subprocess.run(["nm", "-D", "--undefined-only", str(so)], capture_output=True, text=True).stdout
        symbols.update(line.split()[-1] for line in nm.splitlines() if line.strip())
    owners = {
        "libXi.so.6": r"_Xi|X(I[A-Z]|OpenDevice|CloseDevice|ListInputDevices|FreeDevice|SelectExtensionEvent|GetExtensionVersion|QueryDeviceState)",
        "libXfixes.so.3": r"XFixes",
        "libXrender.so.1": r"XRender",
        "libxkbcommon.so.0": r"xkb_",
        "libSM.so.6": r"Sm[a-zA-Z]",
        "libICE.so.6": r"Ice[A-Z]",
        "libGL.so.1": r"gl(X|[A-Z])",
    }
    libdir.mkdir(parents=True, exist_ok=True)
    for lib in missing:
        if lib not in owners:
            sys.exit(f"Do not know how to stand in for {lib}.")
        wanted = [s for s in symbols if re.match(owners[lib], s)]
        names = sorted({s.split("@")[0] for s in wanted})
        versions = sorted({s.split("@")[-1] for s in wanted if "@" in s})
        source = libdir / f"{lib}.c"
        source.write_text("".join(f"long {n}(void){{return 0;}}\n" for n in names) or "static int unused;\n")
        flags = []
        if versions:
            script = libdir / f"{lib}.map"
            script.write_text("".join(f"{v} {{ global: *; }};\n" for v in versions))
            flags.append(f"-Wl,--version-script={script}")
        run("gcc", "-shared", "-fPIC", "-w", f"-Wl,-soname,{lib}", *flags, "-o", libdir / lib, source)
    return missing


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir", default="/tmp/blender-env", type=Path)
    args = ap.parse_args()
    if sys.version_info[:2] != (3, 11):
        sys.exit("bpy 5.0.x needs Python 3.11.")
    env = args.dir.resolve()
    python = env / "bin/python"
    if not python.exists():
        run(sys.executable, "-m", "venv", env)
    run(python, "-m", "pip", "install", "-q", "--only-binary=:all:", *PACKAGES)
    module = next(env.glob("lib/python*/site-packages/bpy/__init__*.so"))
    libdir = env / "stubs"
    stubbed = build_stubs(module, libdir)
    # The dynamic linker reads LD_LIBRARY_PATH at start-up, so set it from a wrapper.
    shim = env / "bin/blender.py"
    shim.write_text(SHIM.format(python=python))
    wrapper = env / "bin/blender"
    wrapper.write_text(f'#!/bin/sh\nLD_LIBRARY_PATH="{libdir}:$LD_LIBRARY_PATH" exec "{python}" "{shim}" "$@"\n')
    wrapper.chmod(0o755)
    version = subprocess.run([str(wrapper), "--version"], capture_output=True, text=True, check=True).stdout.strip()
    print(f"{version} ready. Stand-ins built for: {', '.join(stubbed) or 'none needed'}")
    print(f"export BLENDER_BIN={wrapper}")


if __name__ == "__main__":
    main()
