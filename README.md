# PICO 読解室

医学論文の抄録から、研究の対象（P）、介入（I）、比較（C）、主要評価項目（O）を抜き出す抄読ツールです。MedGemma 2 E4B を LiteRT-LM と WebGPU で Chrome 内に読み込みます。

## 試す

1. Chrome でページを開き、右側の付箋を選ぶと、架空の研究抄録の対応箇所が強調されます。初期表示は人手で作成した見本です。
2. 「抄録を編集」で日本語または英語の抄録を入れます。見本の抄録をそのまま解析することもできます。
3. 「MedGemma 2 で解析」を選びます。初回は Hugging Face にログインし、利用条件に同意して標準モデルの `medgemma-2-e4b-it.litertlm`（4.69 GB）をダウンロードしてください。[公式モデル](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm)
4. 取得したファイルを選び、「読み込んで解析」を押します。同じタブでは次の抄録にもモデルを再利用できます。

本文と推論結果はタブ内で扱います。推論開始時にバージョン固定の LiteRT-LM Web SDK と WASM を jsDelivr から取得します。モデル本体は利用者が選んだローカルファイルを読み込みます。

付箋に表示する引用は原文と完全一致した文字列だけです。抽出されなかった項目と、モデルが返した引用が原文と一致しなかった項目は個別に表示します。引用が正しい項目に分類されているかは原文で確認してください。

## 起動と検証

`just serve-site` でローカル配信を開始し、Chrome で <http://localhost:8000> を開きます。`just check-site` で抽出結果の検証と JavaScript の構文チェックを実行できます。GitHub Pages のブランチ配信では、公開ディレクトリに `/docs` を指定します。

WebGPU に対応した Chrome と HTTPS または localhost が必要です。Google は共有メモリ機では 12 GB 以上を推奨しています。MedGemma 2 の Web 対応は Early Preview です。[Google の LiteRT-LM 実装ガイド](https://developers.google.com/edge/litert-lm/models/medgemma-2)
