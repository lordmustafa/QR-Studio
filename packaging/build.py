"""Build QR Studio as a standalone app that runs without Python.

    Windows:  dist/QR-Studio-Windows.exe             (one file)
    macOS:    dist/QR Studio.app + dist/QR-Studio-macOS-<arch>.dmg
    Linux:    dist/QR-Studio + dist/QR-Studio-Linux-<arch>.tar.gz

PyInstaller cannot cross-compile: run this on each target OS, or use the
GitHub Actions workflow in .github/workflows/build.yml, which builds all platforms.
"""

from __future__ import annotations

import platform
import shutil
import subprocess
import sys
import tarfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from PIL import Image  # noqa: E402

from qr_studio import __version__  # noqa: E402
from qr_studio.brand import logo  # noqa: E402

APP_NAME = "QR Studio"
BUNDLE_ID = "com.qrstudio.desktop"
BUILD = ROOT / "build"
DIST = ROOT / "dist"


def make_icon_png(size: int = 1024) -> Image.Image:
    """The app logo. macOS icons get the usual margin and soft shadow; others fill the square."""
    if sys.platform == "darwin":
        return logo(size, margin=0.09, shadow=True)
    return logo(size, margin=0.02)


def make_icons() -> Path:
    BUILD.mkdir(exist_ok=True)
    icon = make_icon_png()
    png_path = BUILD / "icon.png"
    icon.save(png_path)
    if sys.platform == "darwin":
        path = BUILD / "icon.icns"
        icon.save(path, "ICNS")
        return path
    if sys.platform.startswith("win"):
        path = BUILD / "icon.ico"
        icon.save(path, "ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
        return path
    return png_path


def pyinstaller_args(icon: Path) -> list[str]:
    if sys.platform == "darwin":
        binary_name = APP_NAME
    elif sys.platform.startswith("win"):
        binary_name = "QR-Studio-Windows"
    else:
        binary_name = "QR-Studio"

    args = [
        str(ROOT / "main.py"),
        "--name", binary_name,
        "--windowed",  # no console window
        "--noconfirm",
        "--clean",
        "--icon", str(icon),
        "--distpath", str(DIST),
        "--workpath", str(BUILD / "pyinstaller"),
        "--specpath", str(BUILD),
        "--collect-data", "customtkinter",  # themes and fonts
        "--hidden-import", "PIL._tkinter_finder",
        # Not used by the app; keeps the bundle smaller.
        "--exclude-module", "matplotlib",
        "--exclude-module", "pytest",
        "--exclude-module", "IPython",
    ]
    if sys.platform == "darwin":
        args += ["--osx-bundle-identifier", BUNDLE_ID]
    else:
        args += ["--onefile"]
    return args


def patch_info_plist(app: Path) -> None:
    import plistlib

    plist_path = app / "Contents" / "Info.plist"
    with plist_path.open("rb") as fh:
        info = plistlib.load(fh)
    info.update({
        "CFBundleDisplayName": APP_NAME,
        "CFBundleShortVersionString": __version__,
        "CFBundleVersion": __version__,
        "NSHighResolutionCapable": True,
        "LSMinimumSystemVersion": "11.0",
        "NSRequiresAquaSystemAppearance": False,  # allow dark mode
        "CFBundleLocalizations": ["en", "ar"],
    })
    with plist_path.open("wb") as fh:
        plistlib.dump(info, fh)
    # Editing Info.plist breaks the ad-hoc signature, so sign again.
    subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app)], check=True)


def make_dmg(app: Path) -> Path:
    staging = BUILD / "dmg"
    shutil.rmtree(staging, ignore_errors=True)
    staging.mkdir(parents=True)
    shutil.copytree(app, staging / app.name, symlinks=True)
    (staging / "Applications").symlink_to("/Applications")
    dmg = DIST / f"QR-Studio-macOS-{platform.machine()}.dmg"
    dmg.unlink(missing_ok=True)
    cmd = ["hdiutil", "create", "-volname", APP_NAME, "-srcfolder", str(staging), "-ov", "-format", "UDZO",
           str(dmg)]
    for attempt in range(4):  # hdiutil sometimes fails with "Resource busy"; a retry fixes it
        if subprocess.run(cmd).returncode == 0:
            return dmg
        time.sleep(2 + attempt * 2)
    raise RuntimeError("hdiutil could not create the DMG")


def make_linux_tarball(binary: Path, icon_png: Path) -> Path:
    staging = BUILD / "linux-pkg"
    shutil.rmtree(staging, ignore_errors=True)
    pkg_dir = staging / "QR-Studio"
    pkg_dir.mkdir(parents=True)

    dst_bin = pkg_dir / "QR-Studio"
    shutil.copy2(binary, dst_bin)
    dst_bin.chmod(0o755)
    shutil.copy2(icon_png, pkg_dir / "qr-studio.png")

    desktop = (
        "[Desktop Entry]\n"
        "Type=Application\n"
        "Name=QR Studio\n"
        "Comment=Free, offline QR code generator\n"
        "Exec=./QR-Studio\n"
        "Icon=qr-studio\n"
        "Categories=Utility;Graphics;\n"
        "Terminal=false\n"
    )
    (pkg_dir / "qr-studio.desktop").write_text(desktop, encoding="utf-8")

    tar_path = DIST / f"QR-Studio-Linux-{platform.machine()}.tar.gz"
    tar_path.unlink(missing_ok=True)
    with tarfile.open(tar_path, "w:gz") as tar:
        tar.add(pkg_dir, arcname="QR-Studio")
    return tar_path


def main() -> None:
    import PyInstaller.__main__

    icon = make_icons()
    PyInstaller.__main__.run(pyinstaller_args(icon))
    if sys.platform == "darwin":
        app = DIST / f"{APP_NAME}.app"
        shutil.rmtree(DIST / APP_NAME, ignore_errors=True)  # loose copy; the .app has everything
        patch_info_plist(app)
        print(f"\nApp:  {app}\nDMG:  {make_dmg(app)}")
    elif sys.platform.startswith("win"):
        print(f"\nEXE:  {DIST / 'QR-Studio-Windows.exe'}")
    else:
        binary = DIST / "QR-Studio"
        tarball = make_linux_tarball(binary, BUILD / "icon.png")
        print(f"\nBIN:  {binary}\nTAR:  {tarball}")


if __name__ == "__main__":
    main()
