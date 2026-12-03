"""Read-only IPA identity and native metadata verification; no signing/upload."""
import argparse, hashlib, json, plistlib, re, zipfile
from pathlib import Path
def verify_scene_lifecycle(info, archive, app_prefix):
    if any(re.fullmatch(r'UIMainStoryboardFile(?:[~-].*)?', key) for key in info):
        raise ValueError('Legacy main storyboard key present')
    manifest = info.get('UIApplicationSceneManifest')
    if not isinstance(manifest, dict) or manifest.get('UIApplicationSupportsMultipleScenes') is not False:
        raise ValueError('Single-scene manifest required')
    configurations = manifest.get('UISceneConfigurations')
    role = 'UIWindowSceneSessionRoleApplication'
    if not isinstance(configurations, dict) or set(configurations) != {role}:
        raise ValueError('Only the application scene role is supported')
    scenes = configurations[role]
    if not isinstance(scenes, list) or len(scenes) != 1:
        raise ValueError('Expected exactly one application scene configuration')
    expected = {
        'UISceneConfigurationName': 'Default Configuration',
        'UISceneDelegateClassName': 'App.SceneDelegate',
        'UISceneStoryboardFile': 'Main',
    }
    if scenes[0] != expected:
        raise ValueError('Scene configuration name, delegate or storyboard mismatch')
    if info.get('UILaunchStoryboardName') != 'LaunchScreen' or any(
        re.fullmatch(r'UILaunchStoryboardName[~-].*', key) for key in info
    ):
        raise ValueError('LaunchScreen storyboard required')
    members = {entry.filename: entry.file_size for entry in archive.infolist() if not entry.is_dir()}
    for name in ('Main', 'LaunchScreen'):
        for directory in ('Base.lproj/', ''):
            prefix = f'{app_prefix}{directory}{name}.storyboardc/'
            plist_path = prefix + 'Info.plist'
            if members.get(plist_path, 0) and any(
                path.startswith(prefix) and path.endswith('.nib') and size
                for path, size in members.items()
            ):
                try:
                    if isinstance(plistlib.loads(archive.read(plist_path)), dict):
                        break
                except plistlib.InvalidFileException:
                    pass
        else:
            raise ValueError('Compiled storyboard missing or incomplete: ' + name)
    return expected


def inspect_ipa(ipa, config, build):
    with zipfile.ZipFile(ipa) as z:
        members=[n for n in z.namelist() if re.fullmatch(r'Payload/[^/]+\.app/Info\.plist',n)]
        if len(members)!=1:raise ValueError('Expected one application Info.plist')
        actual=plistlib.loads(z.read(members[0]))
        scene = verify_scene_lifecycle(actual, z, members[0].removesuffix('Info.plist'))
    ios=config['ios']; ads=config['ads']
    expected={'CFBundleIdentifier':config['appId'],'CFBundleDisplayName':config['appName'],
              'CFBundleShortVersionString':ios['version'],'CFBundleVersion':str(build),
              'UIDeviceFamily':[1] if ios['deviceFamily']=='iphone' else [1,2]}
    if ads['mode']!='disabled':
        expected['GADApplicationIdentifier']=ads['appId']
        if not actual.get('NSUserTrackingUsageDescription'):raise ValueError('ATT purpose missing')
        if ads['mode']=='production' and '3940256099942544' in ads['appId']:raise ValueError('Demo app identifier in production')
    elif actual.get('NSUserTrackingUsageDescription'):raise ValueError('ATT purpose present in ad-free binary')
    if ios.get('usesNonExemptEncryption') is not None:expected['ITSAppUsesNonExemptEncryption']=ios['usesNonExemptEncryption']
    for key,value in expected.items():
        if actual.get(key)!=value:raise ValueError('IPA mismatch: '+key)
    h=hashlib.sha256()
    with open(ipa,'rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''):h.update(chunk)
    return {'sha256':h.hexdigest(),'bundleId':actual['CFBundleIdentifier'],'version':actual['CFBundleShortVersionString'],'build':actual['CFBundleVersion'],'deviceFamily':actual['UIDeviceFamily'],'sceneConfiguration':scene,'launchStoryboard':'LaunchScreen','note':'IPA plist and compiled storyboard presence only; Swift classes, UIKit instantiation, launch, signing, SDK privacy and ASC require separate QA'}
def main():
    p=argparse.ArgumentParser();p.add_argument('--ipa',required=True);p.add_argument('--config',required=True);p.add_argument('--build',required=True);p.add_argument('--out',required=True);a=p.parse_args()
    r=inspect_ipa(a.ipa,json.loads(Path(a.config).read_text(encoding='utf-8')),a.build)
    with open(a.out,'x',encoding='utf-8') as f:json.dump(r,f,ensure_ascii=False,indent=2)
    print('PASS: IPA metadata readback')
if __name__=='__main__':main()
