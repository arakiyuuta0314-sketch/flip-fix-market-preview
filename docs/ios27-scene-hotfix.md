# FLIP & FIX Market の iOS 27.2.1 起動対応

- 作業ブランチ `work/ios27-scene-hotfix`、基点 `f3ccc26c0c70e161589ee431b89f8131144f60ac`。提出済み `8bf34a9` と基点の tree は一致。共通正本 `ios-app-starter@0a5967bf49cada922383a63b6f1198e7ff5faf9c`。
- 同梱のScene manifestに起動構成を集約。旧 `UIMainStoryboardFile` と手動window／bridge生成を外し、UIKitがMain storyboardの `CAPBridgeViewController` を生成する。既存のSceneDelegateのXcode登録とCapacitorへの接続・URL・ユーザーアクティビティ転送を使用する。AppDelegateの旧ライフサイクル処理は空。アプリ独自の旧通知・状態依存は見当たらず、StoreKit SDKのscene参照は本アプリが呼ばないサブスクリプション管理・コード引換処理にある。
- Capacitor iOS/Core 8.5.3、CLI 8.4.3、SPM、AdMob 8.2.1、購入プラグイン13.19.1。共通migrationは既存manifestを拒否し、XcodeのSceneソース参照IDもFLIP固有のため、対象専用の読み取り検査を使用。共通AdMob patchとIPA検査はバイト同一で採用。既存のUMP診断patchとAdMobの自bridge参照patchは別Swiftファイルに適用する。
- `codemagic.yaml` の `ios-unsigned-check` と `ios-testflight` でCAP同期の前後にSceneを検査。後者は名前にtestflightを含む既存の本番広告付きASCアップロード経路で、署名IPA検査はpublishing前に実行する。1.0.3、iPhone専用、ASC全バージョンの最大build＋1、既存の本番広告と購入設定を使用する。デモ広告／広告なしのworkflowや広告切替は現行FLIPに存在しない。IPAはScene・コンパイル済みstoryboard・Bundle ID・版/build・端末・AdMob/ATTと同梱広告bundleを読み戻す。

## 検証記録と引き継ぎ

- 合格。固定CLIのSPMテンプレートの共通migrationによる生成、再実行時のバイト一致、未変換テンプレートの検査拒否。FLIPの現行プロジェクト検査と負例8件、既存の広告・購入13ケースと本番構成、AdMob patchの再適用と未知Swiftの拒否、共通ファイルのバイト照合、`git diff --check`。
- 通常環境で再検証。隔離コピーの `npm run ios:sync` はCLI起動時に `uv_os_get_passwd / ENOMEM` で停止。同期完走・再同期を確認する。ヘッドレスChromeはGPU子プロセス起動エラーで停止。ブラウザで初期画面と設定画面を確認する。この環境には利用可能なPython 3ランタイムが見つからず、`python3 -B ios-app/scripts/test-verify-flip-ipa.py` の合成IPA正負例は未実行。Codemagic側の設定実体、Xcode、署名、実IPA、実機も未確認。
- 実機の最低確認。iOS 27.2.1のiPhoneでコールド起動、終了後の再起動、バックグラウンド復帰、既存セーブの読込みと修理1件。未購入でATT/UMPと広告表示、最後に購入・復元と広告非表示を確認する。実IPAの版/build、対象SHA、SDK、必要に応じて起動ログとdSYM UUIDを照合する。

## GPT最終確認
通常環境でnpm test（広告・課金13シナリオ、リリース設定、Scene負例）、ios:sync、IPA fixture3件、共通2ファイルGit blob照合に合格。ブラウザ回帰は制限環境のGPU起動エラーで未完了。既存本番広告設定のままなので実広告操作禁止。 Xcode・実IPA・実機・審査提出は未確認。
