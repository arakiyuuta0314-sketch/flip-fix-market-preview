import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// AdMob 8.2.1: bind presentation to the plugin's own Capacitor bridge,
// not the application delegate or an arbitrary connected scene.
const OLD = "        var window: UIWindow? = UIApplication.shared.delegate?.window ?? nil\n\n        if window == nil {\n            let scene: UIWindowScene? = UIApplication.shared.connectedScenes.first as? UIWindowScene\n            window = scene?.windows.filter({$0.isKeyWindow}).first\n            if window == nil {\n                window = scene?.windows.first\n            }\n        }\n        return window?.rootViewController";
const NEW = "        return bridge?.viewController";

export function patchSceneRootController(source) {
  const text = source.replaceAll('\r\n', '\n');
  if (text.split(OLD).length === 2 && !text.includes(NEW)) return text.replace(OLD, NEW);
  if (text.split(NEW).length === 2 && !text.includes(OLD)) return text;
  throw Error('Unsupported AdMob scene presentation source; inspect before building');
}
export function patchAdMobSceneRoot(packageRoot) {
  const pkg=JSON.parse(fs.readFileSync(path.join(packageRoot,'package.json'),'utf8'));
  if(pkg.version!=='8.2.1') throw Error('Review scene root patch for changed AdMob SDK');
  const target=path.join(packageRoot,'ios','Sources','AdMobPlugin','AdMobPlugin.swift');
  const before=fs.readFileSync(target,'utf8');
  const after=patchSceneRootController(before);
  if(after!==before) fs.writeFileSync(target,after,'utf8');
  console.log('PASS: AdMob uses its own scene bridge');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  patchAdMobSceneRoot(path.join(process.cwd(),'node_modules','@capacitor-community','admob'));
}
