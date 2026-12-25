#!/usr/bin/env python3
"""Build the current Orca checkout and update the installed custom macOS app."""
import argparse
import ctypes
import fcntl
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent
APP = Path('/Applications/Orca.app')


def run(*args):
    subprocess.run(args, check=True)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def prepare_tools(tmp):
    # Keep the pinned package manager and local Rust toolchain scoped to this build.
    version = json.loads(Path('package.json').read_text())['packageManager'].split('@')[1].split('+')[0]
    cached = Path.home() / '.cache/node/corepack/v1/pnpm' / version / 'bin/pnpm.mjs'
    if cached.is_file():
        shim = tmp / 'pnpm'
        os.environ['ORCA_LOCAL_PNPM'] = str(cached)
        shim.write_text('#!/bin/sh\nexec node "$ORCA_LOCAL_PNPM" "$@"\n')
        shim.chmod(0o700)
        os.environ['PATH'] = f"{tmp}:{os.environ['PATH']}"
    os.environ.update(ORCA_BACKGROUND_LAUNCH='1', pnpm_config_verify_deps_before_run='false',
                      npm_config_verify_deps_before_run='false')
    if output('pnpm', '--version') != version:
        sys.exit(f'需要 pnpm {version}，请先配置项目依赖。')
    rust = ROOT / 'native/orca-terminal-host/.build/rust-env'
    if not shutil.which('cargo') and (rust / 'cargo/bin/cargo').is_file():
        os.environ.update(CARGO_HOME=str(rust / 'cargo'), RUSTUP_HOME=str(rust / 'rustup'),
                          PATH=f"{rust}/cargo/bin:{os.environ['PATH']}")
    run('cargo', '--version')


def verify(app, identity, strict=False):
    # A custom Finder icon adds a resource fork, so check strict signing before restoring it.
    run('codesign', '--verify', '--deep', *(['--strict'] if strict else []), app)
    run('codesign', '--verify', f'-R=certificate leaf = H"{identity}" and identifier "local.orca.custom"', app)
    return output('plutil', '-extract', 'CFBundleShortVersionString', 'raw', app / 'Contents/Info.plist')


def swap(stage):
    # RENAME_SWAP keeps a complete app at the installed path even during replacement.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.renamex_np(bytes(APP), bytes(stage), 2):
        raise OSError(ctypes.get_errno(), os.strerror(ctypes.get_errno()))


def install(source, dest, identity, original):
    version = verify(source, identity, strict=True)
    if APP.stat().st_ino != original:
        sys.exit('构建期间安装位置已变化，停止替换。')
    backup = dest / 'Orca-before-update.zip'
    run('ditto', '-c', '-k', '--keepParent', '--sequesterRsrc', APP, backup)
    run('unzip', '-tq', backup)

    # Never auto-delete the previous bundle if installation or rollback is interrupted.
    stage_dir = Path(tempfile.mkdtemp(prefix='.orca-update-', dir=APP.parent))
    stage = stage_dir / APP.name
    print(f'临时目录 {stage_dir}', flush=True)
    run('ditto', source, stage)
    verify(stage, identity, strict=True)
    icon = 'Icon\r'
    if (APP / icon).is_file() and not (APP / icon).is_symlink():
        run('ditto', APP / icon, stage / icon)
        key = 'com.apple.FinderInfo'
        if key in output('xattr', APP).splitlines():
            info = ''.join(output('xattr', '-px', key, APP).split())
            run('xattr', '-wx', key, info, stage)
    verify(stage, identity)
    if APP.stat().st_ino != original:
        sys.exit('备份期间安装位置已变化，停止替换。')
    swap(stage)
    try:
        if verify(APP, identity) != version:
            raise RuntimeError('安装后版本不一致')
    except BaseException:
        swap(stage)
        raise
    print(f'已安装 {version}，备份保存在 {backup}。请自行退出并重新打开 Orca。', flush=True)
    if Path('/usr/bin/trash').is_file():
        run('/usr/bin/trash', stage_dir)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--package-only', action='store_true', help='只生成 DMG 和 ZIP，不安装')
    modes.add_argument('--local-only', action='store_true', help='只更新本机，不生成 DMG 和 ZIP')
    args = parser.parse_args()
    if sys.platform != 'darwin':
        sys.exit('需要 macOS。')
    if not args.package_only and (APP.is_symlink() or not APP.is_dir()):
        sys.exit('仅支持更新 /Applications/Orca.app 中已安装的 macOS 定制版。')
    os.chdir(ROOT)
    # Avoid silently producing an Intel package under Rosetta.
    if platform.machine() != 'arm64':
        sys.exit('请在 Apple 芯片 Mac 上使用原生 arm64 终端运行。')
    arch = 'arm64'
    original = None if args.package_only else APP.stat().st_ino
    identity = output('git', 'config', '--local', '--get', 'orca.macSigningIdentity').upper()
    if not re.fullmatch('[A-F0-9]{40}', identity):
        sys.exit('请先配置 orca.macSigningIdentity。')
    if not args.package_only:
        verify(APP, identity)

    # Reuse the checkout build caches, but keep each signed output and backup separate.
    Path('dist').mkdir(exist_ok=True)
    with open('dist/.update-mac.lock', 'a') as lock, tempfile.TemporaryDirectory() as tmp:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        prepare_tools(Path(tmp))
        dest = Path(tempfile.mkdtemp(prefix='local-', dir=ROOT / 'dist'))
        started = time.monotonic()
        # Fresh worktrees may lack the generated terminal and math styles.
        if not all(Path(f).is_file() for f in (
            'mobile/src/terminal/document/terminal-webview-engine-css.generated.ts',
            'mobile/src/components/markdown/math/katex-page-style.generated.ts',
        )):
            run('pnpm', '--dir', 'mobile', 'run', 'postinstall')
        targets = ['dir'] if args.local_only else ['dmg', 'zip']
        print(f'构建当前工作区 → {dest}', flush=True)
        run('node', 'config/scripts/desktop-distribution/macos/build-mac-local.mjs',
            *targets, f'--{arch}', '--config.mac.timestamp=none', f'--config.directories.output={dest}')
        print(f'构建用时 {time.monotonic() - started:.0f} 秒', flush=True)
        source, = dest.glob('mac*/Orca.app')
        if not args.local_only:
            dmg, = dest.glob('*.dmg')
            archive, = dest.glob('*.zip')
            run('hdiutil', 'verify', dmg)
            run('unzip', '-tq', archive)
            verify(source, identity, strict=True)
            print(f'另一台同架构 Mac 只需拷贝 {dmg}，备用压缩包 {archive}', flush=True)
        if not args.package_only:
            install(source, dest, identity, original)


if __name__ == '__main__':
    main()
