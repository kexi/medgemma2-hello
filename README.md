# PICO 読解室

医学論文の抄録から、研究の対象（P）、介入（I）、比較（C）、主要評価項目（O）を抜き出す抄読ツールです。解析した抄録について、MedGemma 2 にチャットで質問することもできます。MedGemma 2 E4B を LiteRT-LM と WebGPU で Chrome 内に読み込みます。

## 試す

1. Chrome でページを開くと、架空の研究抄録が未解析の状態で表示されます。解析が完了すると付箋が表示されます。[PICO 読解室を開く](https://kexi.github.io/medgemma2-hello/)
2. 架空の抄録でそのまま解析を試せます。手元の論文で試す場合は「抄録を編集」で日本語または英語の抄録を入れます。
3. 「MedGemma 2 で解析」を選びます。公式モデルは gated model なので、初回は Hugging Face にログインし、利用条件に同意してください。[公式モデル](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm)
4. 「Hugging Face でログインして解析」を押します。Hugging Face で許可するとこのページに戻り、Chrome がモデル（4.69 GB）を直接取得して解析します。同じタブでは次の抄録にもモデルを再利用できます。
5. 解析が終わると「抄録について質問」欄が使えます。回答は抄録だけを根拠にし、書かれていないことは書かれていないと答えるよう指示しています。続けて質問すると前の質問と回答を踏まえて答えます。抄録を編集するか「会話をリセット」を押すと会話を最初からやり直します。
6. ログインを使わない場合は、「ダウンロードしたファイルを使う」からモデルを保存して選ぶか、「トークンを入力して読み込む」に読み取り用トークンを入力します。[トークンの管理](https://huggingface.co/settings/tokens)

本文と推論結果はタブ内で扱います。推論開始時にバージョン固定の LiteRT-LM Web SDK と WASM を jsDelivr から取得します。Hugging Face のログインは PKCE を使い、許可を求めるのは同意済みの公開 gated model を読む権限（`gated-repos`）だけです。OAuth アプリの登録情報は `site/oauth-client.json`（Client ID Metadata Document）で公開しています。ログイン中の抄録と一回限りの検証値はタブの sessionStorage に一時保存し、戻った時点で削除します。アクセストークンはメモリ内だけで扱い、ストレージには保存しません。

付箋に表示する引用は原文と完全一致した文字列だけです。抽出されなかった項目と、モデルが返した引用が原文と一致しなかった項目は個別に表示します。引用が正しい項目に分類されているかは原文で確認してください。

## リンク

| 用途 | URL |
| --- | --- |
| 公開サイト（GitHub Pages） | <https://kexi.github.io/medgemma2-hello/> |
| 使用モデル（LiteRT-LM 形式、利用条件の同意もここ） | <https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm> |
| モデルファイルの直リンク（`medgemma-2-e4b-it.litertlm`、4.69 GB） | <https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/resolve/main/medgemma-2-e4b-it.litertlm?download=true> |
| 元モデル（Google 公式） | <https://huggingface.co/google/medgemma-2-E4B-it> |
| MedGemma 2 コレクション | <https://huggingface.co/collections/google/medgemma-2> |
| OAuth クライアント情報（Client ID Metadata Document） | <https://kexi.github.io/medgemma2-hello/oauth-client.json> |
| Hugging Face で許可したアプリの確認・取り消し | <https://huggingface.co/settings/connected-applications> |
| LiteRT-LM 実装ガイド（Google） | <https://developers.google.com/edge/litert-lm/models/medgemma-2> |

直リンクは、Hugging Face にログインして利用条件に同意したブラウザで開くとダウンロードできます。

## 起動と検証

ソースは `site/` にあり、JavaScript は `site/src/` の ES モジュールです。`just build-site` で tsdown がバンドル・minify し、静的ファイルとあわせて `dist/` に出力します（Node.js と pnpm が必要です）。`just serve-site` でビルドした `dist/` をローカル配信し、Chrome で <http://localhost:8000> を開きます。`just check-site` で抽出結果とチャットの単体テストとビルドを実行できます。SNS 共有用の OG 画像 `site/og.png` は `assets/og-card.html` から作っており、タイトルや説明を変えたら `just render-og-image` で描き直します。`main` に push すると、GitHub Actions がチェックと Chrome での検証を通した `dist/` を GitHub Pages にデプロイし、公開後のサイトも Chrome で検証します。

WebGPU に対応した Chrome と HTTPS または localhost が必要です。Google は共有メモリ機では 12 GB 以上を推奨しています。MedGemma 2 の Web 対応は Early Preview です。[Google の LiteRT-LM 実装ガイド](https://developers.google.com/edge/litert-lm/models/medgemma-2)
