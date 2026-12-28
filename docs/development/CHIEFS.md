# チーフセッションの追加と削除

開発基盤チーフが、代表と[分担](ORCHESTRATION.md)を確認してから実施する。対象は専用 worktree を持つ常設チーフ。代表、統合用の `main`、[一時レビュー担当](REVIEW.md)は対象外。**役割と会話を分けて管理する。** 同じ責務の会話を交代するだけなら、末尾の「交代」を使う。

| 管理するもの | 保存場所 | 寿命 |
| --- | --- | --- |
| 登録名・表示名・プレビューのポート | [scripts/roles.py](../../scripts/roles.py) の `CHIEFS` | 役割の設置から廃止まで |
| 責務・担当間の境界 | [役割表](ORCHESTRATION.md) | 方針を変えるたびに更新 |
| 会話 ID | Git の `--local dopada.thread-登録名` | 会話ごと |
| 配信する担当 | 各 worktree の `--worktree dopada.preview` | 作業場所ごと。ブランチは仕事ごとに変更可 |
| 決定・報告・受信箱・タスク | [共有DBとバックアップ](COORDINATION.md) | 過去の担当も履歴として保持 |

会話 ID、絶対パス、配信 URL は端末内で扱い、リポジトリや共有記録には載せない。

## 追加

1. **担当を決める。** 責任を持つ成果物、対象外の判断、共同作業の受け渡し、完了条件を合意する。登録名は英小文字で始まる英小文字・数字・ハイフンの組み合わせ。廃止済みを含め別の役割の名前は使い回さない。空きポート、ブランチ、専用の場所を決める。
2. **現状を確認する。** `python3 scripts/status.py --sessions`、`git worktree list`、`python3 scripts/coord.py doctor`、`./ipad.command --list` を確認する。Codex の実行状況も照合し、並行する変更を避ける。`python3 scripts/coord.py backup` で変更前を保存する。
3. **共通設定を反映する。** `CHIEFS` に1行加え、役割表・[プレビュー表](../DEPLOYMENT.md)・[AGENTS.md](../../AGENTS.md) を更新する。`tests/development.py`、`tests/coordination.py`、`tests/preview.py` を python3 で実行する。共通変更を main にコミットし、各担当が使うツールを揃える。古い一覧のままでは新しい配信担当を認識できない。作業中のブランチは担当と取り込みを調整する。
4. **開始ブランチを用意する。** 下は初回の例。値を置き換え、設定が true であり、ブランチ・会話登録が未使用と確認してから作成する。すでに同じ担当がある場合は重複作成しない。

```sh
role=graphic-design
branch=design/graphic-design
git config --bool --get extensions.worktreeConfig
git config --local --get "dopada.thread-$role"
git branch --list "$branch"
git branch "$branch" main
```

5. **会話と専用の場所を作る。** 利用者の依頼に基づき、Codex の対象プロジェクトに独立した会話を作る。初回の依頼文は下の例を使う。作成方法に応じて次のどちらかを選ぶ。
   - Codex が worktree を生成する場合は開始ブランチを指定する。**開始ブランチを指定しても、同じコミットの detached HEAD が作られる場合がある。** 事前に別の worktree を用意しない。作成待ちなら `wait_threads` で実際の会話 ID を得る。
   - 既存の作業場所を直接指定できる環境では、`tree="$HOME/.codex/worktrees/$role/dopada"` を例に未使用の場所を選び、`git worktree add "$tree" "$branch"` で作成する。Codex に関連付けてその場所で会話を作る。親会話への関連付けだけでは新しい会話の作業場所は決まらない。

```text
あなたは DOPADA の常設〈表示名〉チーフ（〈登録名〉）です。
責務は〈成果物〉。〈他担当〉とは〈境界・引渡条件〉を共有します。
AGENTS.md と docs/development/ の ORCHESTRATION.md、CHIEFS.md、COORDINATION.md を確認してください。
作業場所・ブランチ・dopada.preview（初回は未設定の場合あり）を確認し、briefing と inbox --role 〈登録名〉を確認してください。
初回は制作やコード変更をせず、担当範囲と確認結果、問題の有無だけを報告してください。
```

6. **初回確認と登録。** 初回ターン完了後、`read_thread` の作業場所を `tree`、会話 ID を `thread`、完了ターン ID を `turn` に入れる。`git worktree list` でこの会話専用の場所と確認する。作業中の変更や他の担当の設定があれば止める。下の `switch` は新規の detached HEAD で開始ブランチと同じコミット、かつブランチが他で使用されていない場合だけ実行する。新しい役割には過去の宛先指定は遡及しない。着任時に `briefing` と有効な決定を確認し、必要な引継ぎを新しい役割宛てに記録する。

```sh
git worktree list
git -C "$tree" status -sb
git -C "$tree" config --worktree --get dopada.preview
git -C "$tree" rev-parse HEAD "$branch"
# 上の条件を満たす detached HEAD の場合のみ
git -C "$tree" switch "$branch"
# 担当ブランチを確認して登録
git -C "$tree" config --worktree dopada.preview "$role"
git config --local "dopada.thread-$role" "$thread"
python3 scripts/status.py --sessions
python3 scripts/coord.py audit --role "$role" --turn "$turn"
./ipad.command --list
```

7. **受け入れ。** `turn` は初回の完了ターン ID。初回の `audit` は未確認と表示される。代表が次回の照合後に確認位置を記録する。`./ipad.command --all --local` の一覧と各環境を確認して終了する。Wi-Fi の固定ポートで確認する場合は[配信手順](../DEPLOYMENT.md)を使う。開発基盤から `record --role main` で変更を共有し、旧決定を更新するなら `--replaces` に対象番号を指定する。`doctor` で最新バックアップと登録を確認する。代表は次の開始時に受信箱を確認し、要約を更新する。

途中で止まったら、登録済みの会話・ブランチ・worktree を確認し、不足した段階から再開する。未完の間は委譲しない。取り消しは次の手順で今回作った部分だけを対象にする。

## 削除（役割の廃止）

1. 代表は新規の依頼を止める。対象の会話、worktree、ブランチ、登録名を照合し、実行中の仕事・一時担当を回収する。`briefing` と `history --role "$role"` に加え、`inbox --role "$role" --expand` から未完の仕事と引継ぎ先を確認する。残っている依頼は後任宛てに記録し、旧担当が引継ぎ結果を残す。例として `python3 scripts/coord.py task --role main "$code" --team --state review --owner "$next"` で担当を移す。決定と保留理由、次の判断、関連コミットを残す。
2. `git -C "$tree" status --short --ignored`、`git -C "$tree" log --oneline main..HEAD`、未 push の履歴、PR、作業中の原画・生成物を確認する。必要な成果を引き渡し、`python3 scripts/coord.py backup` を実行する。DB バックアップにはソースや素材は入らない。引継ぎが済まなければここで止める。
3. 対象の配信を終了する。一括配信中は起動担当と再起動を調整する。登録名が一覧にある間に端末の紐付けを外す。以下は `role`、`tree`、`thread` が照合済みの専用担当に限る。値が一致しなければ中止する。

```sh
test -n "$role" && test "$role" != main && test "$role" != orchestrator &&
  test -n "$thread" && test "$(git config --local --get "dopada.thread-$role")" = "$thread" &&
  test "$(git -C "$tree" config --worktree --get dopada.preview)" = "$role" &&
  git -C "$tree" config --worktree --unset dopada.preview &&
  git config --local --unset "dopada.thread-$role"
```

4. `CHIEFS` から対象行を外し、役割表・プレビュー表・開発ルールを更新する。追加時と同じテストと各 worktree への反映を行う。廃止決定と引継ぎ先を共有する。`status.py --sessions` と配信一覧から消え、旧報告は `coord.py history --role "$role"` で読めること、`doctor` が通ることを確認する。履歴と処理済み記録は削除しない。
5. 会話は必要に応じてアーカイブする。worktree の撤去は内容保全と利用者の了承を確認した場合に限り `git worktree remove "$tree"` を使う。失敗時に強制しない。ブランチや会話の完全削除は別途判断する。

## 交代

同じ役割の会話だけを更新する場合は、旧会話の仕事を回収し、責務・登録名・受信箱を維持する。作業場所も変わるときだけ旧 `dopada.preview` を外し、新しい場所に設定する。新しい会話を照合して Git の会話 ID を差し替える。`audit` の確認位置は会話が変わると初回扱いになる。代表が引継ぎを確認する。

## グラフィックデザインの受け渡し

- ゲームデザインと、表示する場面、操作、状態の違い、素材を組み込む担当を決める。グラフィックデザインがデザインコンセプトを管理し、採用した表現と理由を記録する。
- ガラスの手や空の島との統一感を確認する。子供向けでも幼くしすぎず、性的・下品な表現を避ける。演出が強くても、次のキーと使う指を見分けられることを iPad Safari で確認する。未確認の端末は明記する。
- 配信用の完成素材を `public/assets/` に置き、用途・ファイル名・寸法・形式・透過・容量・出典と利用条件を伝える。制作途中のデータは配信対象から外す。公開できない原画や個人情報は Git にも入れない。大きな素材や重い演出はパフォーマンス担当と相談する。
