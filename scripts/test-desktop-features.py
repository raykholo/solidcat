#!/usr/bin/env python3
"""Exercise desktop feature selection on sample packaging scripts."""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    'desktop_features', Path(__file__).with_name('desktop-features.py')
)
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class DesktopFeaturesTest(unittest.TestCase):
    def test_shell_and_powershell_builds(self):
        for suffix in ('--target "$TARGET"', '--target $Target -p quick-look'):
            with self.subTest(suffix=suffix):
                source = '# package\n' + helper.COMMAND + suffix + '\n'
                result, features = helper.patch_script(
                    source, ['render', 'usage-stats', 'export', 'solidcat']
                )
                self.assertEqual(features, 'solidcraft/solidcat,solidcraft/render,solidcraft/export')
                self.assertIn('--no-default-features --features "' + features + '"', result)
                self.assertTrue(result.endswith(suffix + '\n'))
                self.assertNotIn('usage-stats', result)

    def test_all_builds_are_patched(self):
        result, _ = helper.patch_script((helper.COMMAND + '--target x\n') * 2, ['render'])
        self.assertEqual(result.count('--no-default-features'), 2)

    def test_windows_progress_label_is_not_a_call(self):
        label = 'Invoke-Native "cargo build the app ($Target)" { '
        result, _ = helper.patch_script(label + helper.COMMAND + '--target $Target }', ['render'])
        self.assertTrue(result.startswith(label))
        self.assertEqual(result.count('--no-default-features'), 1)
        with self.assertRaisesRegex(ValueError, 'changed'):
            helper.patch_script(label + 'cargo build -p other }', ['render'])

    def test_changed_shape_is_rejected(self):
        for source in (
            '', 'cargo build -p solidcraft --release',
            helper.COMMAND + '--target x\ncargo build -p other',
            helper.COMMAND.replace('cargo build', 'cargo  build') + '--target x',
            helper.COMMAND + '--features usage-stats',
            helper.COMMAND + '\\\n  --all-features',
        ):
            with self.subTest(source=source), self.assertRaisesRegex(ValueError, 'changed'):
                helper.patch_script(source, ['render'])

    def test_unsafe_features_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Unexpected'):
            helper.patch_script(helper.COMMAND, ['render', 'bad"feature'])


if __name__ == '__main__':
    unittest.main()
