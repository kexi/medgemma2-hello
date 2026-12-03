# 利用できるレシピを表示する
default:
    @just --list

# Chrome からローカルで試せるように静的ファイルを配信する
serve-site:
    python3 -m http.server 8000 --bind localhost --directory docs

# 抽出結果とブラウザーで読み込むスクリプトを検証する
check-site:
    node --check docs/app.js
    node --test tests/pico.test.cjs
