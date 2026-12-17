#!/usr/bin/env python3
"""Select SolidCat desktop features in the applied upstream packaging script."""
import re
import sys
import tomllib
from pathlib import Path


COMMAND = 'cargo build --release --locked -p solidcraft '
ERROR = 'Packaging cargo build calls changed; review feature selection before releasing'


def patch_script(source, defaults):
    """Reject unfamiliar build calls before changing any script text."""
    if not isinstance(defaults, list) or not all(
        isinstance(feature, str) and re.fullmatch(r'[A-Za-z0-9_-]+', feature)
        for feature in defaults
    ):
        raise ValueError('Unexpected desktop default features')
    features = list(dict.fromkeys(['solidcat'] + [
        feature for feature in defaults if feature != 'usage-stats'
    ]))
    features = ','.join('solidcraft/' + feature for feature in features)
    # The Windows script also prints the command's name as a progress label: that is not a call.
    calls = [call for call in re.finditer(r'\bcargo\s+build\b', source)
             if not source.endswith('Invoke-Native "', 0, call.start())]
    if not calls or any(not source.startswith(COMMAND, call.start()) for call in calls):
        raise ValueError(ERROR)
    # Existing feature flags could re-enable statistics, including on continued lines.
    if re.search(r'--(?:all-features|no-default-features|features)\b', source):
        raise ValueError(ERROR)
    replacement = (
        'cargo build --release --locked --no-default-features '
        f'--features "{features}" -p solidcraft '
    )
    return source.replace(COMMAND, replacement), features


def main():
    if len(sys.argv) != 2:
        sys.exit('Usage: desktop-features.py <packaging-script>')
    try:
        with Path('apps/solidcraft/Cargo.toml').open('rb') as manifest:
            defaults = tomllib.load(manifest)['features']['default']
        script = Path(sys.argv[1])
        source, features = patch_script(script.read_text(), defaults)
        script.write_text(source)
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f'Desktop feature selection failed: {error}')
    print(f'Desktop features: {features}')


if __name__ == '__main__':
    main()
