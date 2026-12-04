# 利用できるレシピを表示する
default:
    @just --list

# Chrome からローカルで試せるように静的ファイルを配信する
serve-site:
    python3 -m http.server 8000 --bind localhost --directory docs

# 抽出結果とブラウザーで読み込むスクリプトを検証する
check-site:
    node --check docs/app.js
    node --check docs/chat.js
    node --test tests/pico.test.cjs tests/chat.test.cjs

# フックと CI で共通の書式・機密情報・ワークフロー検査を実行する
check-repository:
    just --unstable --fmt --check
    actionlint
    pinact run --check --verify
    gitleaks dir . --redact --no-banner

# SNS 共有用の OG 画像を assets/og-card.html から macOS の Chrome で描き直す
render-og-image:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --screenshot="$PWD/docs/og.png" "file://$PWD/assets/og-card.html"

# 最新のコミットに含まれる静的ファイルを GitHub Pages に公開する
publish-site:
    git subtree push --prefix=docs origin gh-pages
