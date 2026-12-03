const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const plist = require('plist');
const {DOMParser} = require('@xmldom/xmldom');

function checkScene(iosRoot) {
  const read = file => fs.readFileSync(path.join(iosRoot, 'App', file), 'utf8');
  const info = plist.parse(read('App/Info.plist'));
  for (const key of Object.keys(info)) {
    assert.doesNotMatch(key, /^UIMainStoryboardFile(?:$|[~-])|^(?:UILaunchStoryboardName|UIApplicationSceneManifest)[~-]/);
  }
  assert.equal(info.UILaunchStoryboardName, 'LaunchScreen');
  assert.deepEqual(info.UIApplicationSceneManifest, {
    UIApplicationSupportsMultipleScenes: false,
    UISceneConfigurations: {
      UIWindowSceneSessionRoleApplication: [{
        UISceneConfigurationName: 'Default Configuration',
        UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
        UISceneStoryboardFile: 'Main',
      }],
    },
  });

  const appDelegate = read('App/AppDelegate.swift');
  const sceneDelegate = read('App/SceneDelegate.swift');
  assert.match(appDelegate, /@UIApplicationMain\s+class AppDelegate: UIResponder, UIApplicationDelegate/);
  assert.match(appDelegate, /UISceneConfiguration\(name: "Default Configuration", sessionRole: session\.role\)/);
  assert.match(sceneDelegate, /class SceneDelegate: UIResponder, UIWindowSceneDelegate/);
  assert.match(sceneDelegate, /var window: UIWindow\?/);
  for (const label of ['willConnectTo', 'openURLContexts', 'continue']) {
    assert.equal(sceneDelegate.split(`SceneDelegateProxy.shared.scene(scene, ${label}:`).length, 2);
  }
  assert.doesNotMatch(appDelegate, /\b(?:window|delegateClass|storyboard)\s*(?:[=:])|\bUIWindow\s*\(/);
  assert.doesNotMatch(sceneDelegate, /\b(?:UIWindow|CAPBridgeViewController|UIStoryboard)\s*\(|\b(?:rootViewController|window)\s*=|makeKeyAndVisible/);

  const storyboard = name => new DOMParser().parseFromString(read(`App/Base.lproj/${name}.storyboard`), 'text/xml');
  const main = storyboard('Main');
  const initial = main.documentElement.getAttribute('initialViewController');
  const controllers = Array.from(main.getElementsByTagName('viewController'))
    .filter(controller => initial && controller.getAttribute('id') === initial);
  assert.equal(controllers.length, 1, 'Main must have one initial bridge');
  assert.equal(controllers[0].getAttribute('customClass'), 'CAPBridgeViewController');
  assert.equal(controllers[0].getAttribute('customModule'), 'Capacitor');
  assert.equal(storyboard('LaunchScreen').documentElement.getAttribute('launchScreen'), 'YES');

  // This checked-in App target has its own SceneDelegate reference IDs.
  const project = read('App.xcodeproj/project.pbxproj').replaceAll('\r\n', '\n');
  const object = id => {
    const entries = project.split(new RegExp(`^\\t\\t${id} /\\* [^\\n]+ \\*/ = \\{\\n`, 'm'));
    assert.equal(entries.length, 2, `Missing or duplicate Xcode object ${id}`);
    return entries[1].split('\n\t\t};')[0];
  };
  const target = object('504EC3031FED79650016851F');
  const group = object('504EC3061FED79650016851F');
  const sourcesId = '504EC3001FED79650016851F';
  const resourcesId = '504EC3021FED79650016851F';
  assert.match(target, new RegExp(`buildPhases = \\([^)]*${sourcesId}[^)]*${resourcesId}`));
  assert.doesNotMatch(project, /INFOPLIST_KEY_UI(?:MainStoryboardFile|ApplicationSceneManifest|LaunchStoryboardName)/);

  for (const [name, reference, build] of [
    ['AppDelegate.swift', '504EC3071FED79650016851F', '504EC3081FED79650016851F'],
    ['SceneDelegate.swift', '9582B6822FE993A50072D4E8', '9582B6832FE993A70072D4E8'],
    ['Main.storyboard', '504EC30B1FED79650016851F', '504EC30D1FED79650016851F'],
    ['LaunchScreen.storyboard', '504EC3101FED79650016851F', '504EC3121FED79650016851F'],
  ]) {
    const swift = name.endsWith('.swift');
    const phase = swift ? 'Sources' : 'Resources';
    assert(group.includes(`${reference} /* ${name} */,`), `${name} missing from App group`);
    assert(object(swift ? sourcesId : resourcesId).includes(`${build} /* ${name} in ${phase} */,`),
      `${name} missing from App ${phase}`);
    assert(project.includes(`${build} /* ${name} in ${phase} */ = {isa = PBXBuildFile; fileRef = ${reference} /* ${name} */; };`));
    if (swift) {
      assert(project.includes(`${reference} /* ${name} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${name};`));
    } else {
      const base = object(reference).match(/([A-F0-9]{24}) \/\* Base \*\//)?.[1];
      assert(base && project.includes(`${base} /* Base */ = {isa = PBXFileReference; lastKnownFileType = file.storyboard; name = Base; path = Base.lproj/${name};`));
    }
  }
}

module.exports = {checkScene};

if (require.main === module) {
  checkScene(path.join(__dirname, '..', 'ios'));
  console.log('PASS: FLIP iOS single-scene storyboard and App target');
}
