import importlib.util
import plistlib
import tempfile
import unittest
import zipfile
from pathlib import Path


spec = importlib.util.spec_from_file_location(
    "verify_flip_ipa", Path(__file__).with_name("verify-flip-ipa.py")
)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


class FlipIpaTest(unittest.TestCase):
    def inspect(self, overrides=None, omit=None, bundle=None):
        app = "Payload/App.app/"
        info = {
            "CFBundleIdentifier": "com.flipfixmarket.game",
            "CFBundleDisplayName": "FLIP & FIX Market",
            "CFBundleShortVersionString": "1.0.3",
            "CFBundleVersion": "20",
            "UIDeviceFamily": [1],
            "ITSAppUsesNonExemptEncryption": False,
            "GADApplicationIdentifier": "ca-app-pub-2233916147865641~1831639104",
            "NSUserTrackingUsageDescription": "fixture",
            "UILaunchStoryboardName": "LaunchScreen",
            "UIApplicationSceneManifest": {
                "UIApplicationSupportsMultipleScenes": False,
                "UISceneConfigurations": {"UIWindowSceneSessionRoleApplication": [{
                    "UISceneConfigurationName": "Default Configuration",
                    "UISceneDelegateClassName": "App.SceneDelegate",
                    "UISceneStoryboardFile": "Main",
                }]},
            },
        }
        info.update(overrides or {})
        if bundle is None:
            bundle = (gate.ROOT / "www/monetization.js").read_bytes()
        files = {
            "Info.plist": plistlib.dumps(info, fmt=plistlib.FMT_BINARY),
            "public/monetization.js": bundle,
        }
        for name in ("Main", "LaunchScreen"):
            prefix = f"Base.lproj/{name}.storyboardc/"
            files[prefix + "Info.plist"] = plistlib.dumps({"fixture": True})
            files[prefix + "Controller.nib"] = b"fixture"
        with tempfile.TemporaryDirectory() as directory:
            ipa = Path(directory) / "fixture.ipa"
            with zipfile.ZipFile(ipa, "w") as archive:
                for name, contents in files.items():
                    if name != omit:
                        archive.writestr(app + name, contents)
            return gate.verify(ipa, "20")

    def test_production_artifact(self):
        self.assertEqual(self.inspect()["sceneConfiguration"]["UISceneDelegateClassName"], "App.SceneDelegate")

    def test_metadata_failures(self):
        for key, wrong in [
            ("CFBundleIdentifier", "example.invalid"),
            ("CFBundleVersion", "21"),
            ("CFBundleShortVersionString", "1.0.4"),
            ("UIDeviceFamily", [1, 2]),
            ("GADApplicationIdentifier", "ca-app-pub-3940256099942544~1458002511"),
            ("NSUserTrackingUsageDescription", ""),
            ("UIMainStoryboardFile~iphone", "Main"),
            ("UIApplicationSceneManifest", {}),
        ]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.inspect({key: wrong})

    def test_compiled_storyboard_and_ads_bundle(self):
        for missing in ("Base.lproj/Main.storyboardc/Controller.nib", "public/monetization.js"):
            with self.subTest(missing=missing), self.assertRaises(ValueError):
                self.inspect(omit=missing)
        with self.assertRaisesRegex(ValueError, "monetization"):
            self.inspect(bundle=b"unexpected ad configuration")


if __name__ == "__main__":
    unittest.main()
