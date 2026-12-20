# 独立した QA を始める

**初めての画面を評価するなら、ここで資料を読むのを止める。** 依頼者が準備し、新しいセッションで `/dopada-qa-ui` を使う。目的とローカル対象だけを渡す。前の会話、マニュアル、画面例、他の結果は渡さない。[共通仕様](report.md) は初回観察前にも読める。

## 依頼者の準備

1. 対象コミットのプロジェクトルートを開く。Git、Python 3.9 以降を使用。`git status --short` が空か確認する。変更がある場合は元の作業を残し、対象版を隔離したクリーンなコピーを使う。検証器はルートと HEAD、Git の除外設定を照合する。
2. ツールの利用範囲とデータの扱いを確認する。モデルへの送信が許可されていなければ起動しない。既存のツールだけを使い、Git 操作は読み取りに限る。対象は同じ版のローカルコピー。ブラウザ操作には観点ごとに別の空の一時プロファイルを用意する。共有ブラウザの別タブでは保存状態が混ざる。
3. 直接開く対象は `public/index.html`。配信が必要ならルートから `./ipad.command --local` を使い、表示されたループバックのゲーム用 URL を対象に指定する。自分で起動した検査用サーバーだけを終了する。通常の試遊環境は使わない。
4. 自動読込の規則・記憶・開いたファイル・スキルの説明・ブラウザ履歴から操作の答えや期待結果が伝わる場合がある。規則は無効にしない。混入した場合は非初見として理由を記録し、初見評価は未完とする。空のブラウザだけでは初見を保証できない。

## Claude Code で実行する

[プロジェクトスキル](https://code.claude.com/docs/en/skills) を `.claude/skills/` に配置している。ルートから新しい会話を開き、`/` の候補で名前と対象を確かめる。下表の各行は別々の起動例。1観点を直接依頼するか、5名への委譲が許可されていれば一括で実行する。個別実行を同じ会話で繰り返さない。

| 呼び出し | 調べる範囲 |
| --- | --- |
| [`/dopada-qa-ui`](../../.claude/skills/dopada-qa-ui/SKILL.md) | 最初に見えたもの、迷い、自力での操作 |
| [`/dopada-qa-performance`](../../.claude/skills/dopada-qa-performance/SKILL.md) | 応答、描画と復帰、実機と代理測定の違い |
| [`/dopada-qa-concept`](../../.claude/skills/dopada-qa-concept/SKILL.md) | 体験と設計意図の一致 |
| [`/dopada-qa-maintenance`](../../.claude/skills/dopada-qa-maintenance/SKILL.md) | 保守・変更の影響、素材、検査と依存 |
| [`/dopada-qa-static`](../../.claude/skills/dopada-qa-static/SKILL.md) | コードを読んで到達できる不具合と反例を確認 |
| [`/dopada-qa-all`](../../.claude/skills/dopada-qa-all/SKILL.md) | 5つの独立した検査の調整と受領確認 |

一括の親は [Agent ツールの新規担当](https://code.claude.com/docs/en/sub-agents) に各本文の相対パスを指定する。履歴を継承する fork や以前の担当の再開を使わない。初見と負荷測定をそれぞれ単独で先に行う。権限や独立性が足りない観点は未完。新しい単独実行で補足しても、古い実行の欠落は書き換えない。作業の終了とログの削除は別の扱い。

ブラウザを操作できなければ UI は阻害、性能やコンセプトの実操作は未確認。資料やテストがあっても画面を見た扱いにはしない。静的な検査は読める範囲を確認する。スキルが見つからない場合は起点、対象ブランチ、スキルの配置、ツール側の利用制限を確認する。自動で設定を変えない。

## 成果を渡す

通常はスキルが初期化する。以下は親の処理を確認するための例。実行済みの ID を使う場合に `init` を繰り返さない。単独の場合は `all` を選んだ観点に置き換える。

```sh
run=$(python3 scripts/qa.py init --scope all) &&
  python3 scripts/qa.py check "$run" --scope all
# 各担当がこの ID の専用領域に提出し、終了した後
python3 scripts/qa.py validate "$run" --scope all
```

[提出形式](report.md) は共通。`.qa-runs/` は Git 管理外の一時成果で、自動公開・同期・削除されない。利用者と共有する前にも内容を点検する。形式検証は観察や再現の正しさを判定しない。原本と対象の版を保ち、ID と観点で受け渡す。

[Codex のプロジェクトスキル](https://developers.openai.com/codex/skills) は `.agents/skills/` にある。新しいセッションで [`$dopada-qa-triage`](../../.agents/skills/dopada-qa-triage/SKILL.md) を指定する。CLI や IDE では `/skills` や `$` の候補でも確認できる。

> $dopada-qa-triage 実行ID <ID> の all を現行HEADと照合し、採否・優先度と未確認を提案してください。読み取りのみ。

評価側は元IDを残したまま、優先度、担当案と完了条件を回答する。QA 担当は開発チーフとして動かず、共有DBや課題を更新しない。提案から先の着手や登録は、開発側が別に判断する。

検証器自体の確認には `python3 tests/qa.py` を使う。架空の提出物で検査し、ゲームや外部のモデルは起動しない。
