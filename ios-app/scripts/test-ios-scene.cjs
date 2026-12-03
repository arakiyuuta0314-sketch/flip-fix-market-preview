const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {checkScene} = require('./check-ios-scene.cjs');

test('checked-in FLIP scene configuration passes repeatedly and rejects regressions', () => {
  const ios = path.join(__dirname, '..', 'ios');
  checkScene(ios);
  checkScene(ios);
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'flip-scene-'));
  try {
    for (const [file, before, after] of [
      ['App/App/Info.plist', '<key>UILaunchStoryboardName</key>', '<key>UIMainStoryboardFile~iphone</key><string>Main</string><key>UILaunchStoryboardName</key>'],
      ['App/App/Info.plist', '<key>UIApplicationSupportsMultipleScenes</key>', '<key>UnexpectedSceneKey</key>'],
      ['App/App/SceneDelegate.swift', 'var window: UIWindow?', 'var window: UIWindow? = UIWindow()'],
      ['App/App/SceneDelegate.swift', 'SceneDelegateProxy.shared.scene(scene, openURLContexts:', 'otherProxy.scene(scene, openURLContexts:'],
      ['App/App/Base.lproj/Main.storyboard', 'customModule="Capacitor"', 'customModule="App"'],
      ['App/App/Base.lproj/LaunchScreen.storyboard', 'launchScreen="YES"', 'launchScreen="NO"'],
      ['App/App.xcodeproj/project.pbxproj', '9582B6832FE993A70072D4E8 /* SceneDelegate.swift in Sources */,', ''],
      ['App/App.xcodeproj/project.pbxproj', '504EC30D1FED79650016851F /* Main.storyboard in Resources */,', ''],
    ]) {
      for (const input of [
        'App/App/Info.plist', 'App/App/AppDelegate.swift', 'App/App/SceneDelegate.swift',
        'App/App/Base.lproj/Main.storyboard', 'App/App/Base.lproj/LaunchScreen.storyboard',
        'App/App.xcodeproj/project.pbxproj',
      ]) {
        const target = path.join(fixture, input);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.copyFileSync(path.join(ios, input), target);
      }
      const target = path.join(fixture, file);
      const content = fs.readFileSync(target, 'utf8');
      assert(content.includes(before), before);
      fs.writeFileSync(target, content.replace(before, after));
      assert.throws(() => checkScene(fixture), {name: 'AssertionError'}, before);
    }
  } finally {
    fs.rmSync(fixture, {recursive: true, force: true});
  }
});
