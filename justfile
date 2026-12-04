# 利用できるレシピを表示する
default:
    @just --list

# lockfile どおりにビルド用の依存パッケージを入れる
install-deps:
    pnpm install --frozen-lockfile

# site/ を tsdown でバンドル・minify し、配信用の dist/ を作る
build-site: install-deps
    pnpm exec tsdown

# Chrome からローカルで試せるようにビルド済みの dist/ を配信する
serve-site: build-site
    python3 -m http.server 8000 --bind localhost --directory dist

# 抽出結果とチャットの単体テストを実行し、配信用にビルドできることを確かめる
check-site: build-site
    node --test tests/pico.test.mjs tests/chat.test.mjs

# フックと CI で共通の書式・機密情報・ワークフロー検査を実行する
check-repository:
    just --unstable --fmt --check
    actionlint
    pinact run --check --verify
    gitleaks dir . --redact --no-banner

# SNS 共有用の OG 画像を assets/og-card.html から macOS の Chrome で描き直す
render-og-image:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --screenshot="$PWD/site/og.png" "file://$PWD/assets/og-card.html"
