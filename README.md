# MIDI Viewer

ブラウザーでMIDIファイルを読み込み、ピアノロールとピアノ音源で確認するためのビューワーです。既存曲の音の動きや調を聴き取り、コードへの理解を深める用途を想定しています。

![8トラックのMIDIを読み込んだMIDI Viewer](docs/screenshot.png)

_8トラックを読み込んだ状態です。_

## 機能

- `.mid` / `.midi` ファイルの読み込みとトラック別表示
- トラックごとの色分け、鍵盤に向かって落ちるノーツ、発音中の鍵盤表示
- ピアノロールのクリック、ホイール、再生位置スライダーによるシーク
- スペースキーで再生 / 一時停止、左右矢印キーで小節移動
- 表示倍率とシーク速度の調整
- 調の自動推定とC majorへの表示移調
- 表示トランスポーズ（再生される音程は変わりません）
- Tone.jsとSalamander Grand Pianoサンプルによる再生

## 開発環境

- Node.js 20.19以上、または22.12以上
- pnpm

```sh
pnpm install
pnpm dev
```

公開サイト: <https://n4mlz.github.io/MIDI-Viewer/>

本番用ビルドとローカルプレビュー:

```sh
pnpm build
pnpm preview
```

Lint・フォーマット確認:

```sh
pnpm check
pnpm lint
pnpm format:check
```

`pnpm format` で Biome による整形を適用できます。GitHub Actions は `main` への push 時にチェックとビルドを行い、GitHub Pages に公開します。Pull request ではチェックとビルドのみを行います。

## プライバシーと外部通信

MIDIファイルはブラウザー内で読み込み・解析し、アプリのサーバーへアップロードしません。

再生時にはSalamander Grand PianoのサンプルをTone.jsのCDN（`tonejs.github.io`）から取得します。また、画面のフォントにはGoogle Fontsを使用しています。これらの取得にはインターネット接続が必要です。解析サービスやアクセス解析への送信処理はありません。

Salamander Grand Pianoサンプルの作者・ライセンス情報は[Tone.jsの音源リポジトリ](https://github.com/Tonejs/audio/tree/master/salamander)を参照してください。

## 判定について

調の自動判定は、ノートの音高分布から行う簡易推定です。小節移動はMIDIの先頭のテンポと拍子を基準にするため、曲中でテンポや拍子が変化するファイルでは小節位置がずれることがあります。
