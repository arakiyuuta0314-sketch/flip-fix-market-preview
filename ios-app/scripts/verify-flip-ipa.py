"""Check FLIP's existing production-ad upload artifact before publishing."""

import argparse
import json
import re
import zipfile
from pathlib import Path

from verify_ipa import inspect_ipa


ROOT = Path(__file__).resolve().parent.parent
CONFIG = {
    "appId": "com.flipfixmarket.game",
    "appName": "FLIP & FIX Market",
    "ios": {"version": "1.0.3", "deviceFamily": "iphone", "usesNonExemptEncryption": False},
    "ads": {"mode": "production", "appId": "ca-app-pub-2233916147865641~1831639104"},
}


def verify(ipa, build):
    if not re.fullmatch(r"[1-9][0-9]*", build):
        raise ValueError("Expected a positive ASC build number")
    result = inspect_ipa(ipa, CONFIG, build)
    with zipfile.ZipFile(ipa) as archive:
        bundles = [
            name for name in archive.namelist()
            if re.fullmatch(r"Payload/[^/]+\.app/public/monetization\.js", name)
        ]
        if len(bundles) != 1 or archive.read(bundles[0]) != (ROOT / "www/monetization.js").read_bytes():
            raise ValueError("IPA monetization bundle does not match the release source")
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--build", required=True)
    parser.add_argument("ipas", type=Path, nargs="+")
    args = parser.parse_args()
    for ipa in args.ipas:
        print(json.dumps({"ipa": str(ipa), **verify(ipa, args.build)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
