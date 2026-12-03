# スキャルノート

ドル円の経済指標ごとの値動き（pips）統計、スキャルピングの記録・分析、メンタル管理、ロット計算ができる無料のWebアプリです。

- 公開URL: https://hnmastfam-cell.github.io/scalpnote/
- 表示するのは過去の事実の統計だけで、売買の予想や推奨はしません。

## 開発

```
npm ci
npm run build:web   # dist/ にPWAを作る
```

`data_pipeline/` のスクリプトが GitHub Actions で毎日データを集め、`data/indicators.json` として配信します。
