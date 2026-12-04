# PICO 読解室

医学論文の抄録から、研究の対象（P）、介入（I）、比較（C）、主要評価項目（O）を抜き出す抄読ツールです。MedGemma 2 E4B を LiteRT-LM と WebGPU で Chrome 内に読み込みます。

## 試す

1. Chrome でページを開くと、架空の研究抄録が未解析の状態で表示されます。解析が完了すると付箋が表示されます。[PICO 読解室を開く](https://kexi.github.io/medgemma2-hello/)
2. 架空の抄録でそのまま解析を試せます。手元の論文で試す場合は「抄録を編集」で日本語または英語の抄録を入れます。
3. 「MedGemma 2 で解析」を選びます。公式モデルは gated model なので、初回は Hugging Face にログインし、利用条件に同意してください。[公式モデル](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm)
4. ダイアログのリンクからモデル（4.69 GB）をダウンロードし、保存した `medgemma-2-e4b-it.litertlm` を選んで「このファイルで解析」を押します。トークンは不要です。同じタブでは次の抄録にもモデルを再利用できます。
5. ファイルを保存せずにページから直接読み込みたい場合は、「トークンでページから直接読み込む」に読み取り用トークンを入力します。ページ内からの取得は Hugging Face の認証が必要なためです。[トークンの管理](https://huggingface.co/settings/tokens)

本文と推論結果はタブ内で扱います。推論開始時にバージョン固定の LiteRT-LM Web SDK と WASM を jsDelivr から取得します。Hugging Face の認証情報をアプリのストレージに保存する処理はありません。

付箋に表示する引用は原文と完全一致した文字列だけです。抽出されなかった項目と、モデルが返した引用が原文と一致しなかった項目は個別に表示します。引用が正しい項目に分類されているかは原文で確認してください。

## 起動と検証

`just serve-site` でローカル配信を開始し、Chrome で <http://localhost:8000> を開きます。`just check-site` で抽出結果の検証と JavaScript の構文チェックを実行できます。GitHub Pages は `gh-pages` ブランチのルートから配信します。更新は `main` にコミットした後、`just publish-site` で反映します。

WebGPU に対応した Chrome と HTTPS または localhost が必要です。Google は共有メモリ機では 12 GB 以上を推奨しています。MedGemma 2 の Web 対応は Early Preview です。[Google の LiteRT-LM 実装ガイド](https://developers.google.com/edge/litert-lm/models/medgemma-2)
