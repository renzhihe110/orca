# 同步 Orca 定制分支

本项目在 `custom/orca` 上维护定制提交。`upstream` 指向官方仓库 `stablyai/orca`，`origin` 指向 Fork `renzhihe110/orca`。变基时将定制提交重放到官方 `upstream/main` 上。

## 更新并变基

在项目根目录切换到定制分支，确认 `git status --short` 没有输出。后续步骤在同一个终端执行，以保留记录的提交点和备份分支名称。

```sh
git switch custom/orca
git status --short
```

获取上游和 Fork 的分支引用，先用快进方式纳入 Fork 上已有的提交，再记录远端提交点和本地备份。快进检查失败时，先查看本地和 Fork 各自新增的提交。

```sh
test "$(git branch --show-current)" = custom/orca &&
  test -z "$(git status --porcelain)" &&
  git fetch upstream &&
  git fetch origin &&
  git merge --ff-only origin/custom/orca &&
  orca_origin_before_rebase=$(git rev-parse refs/remotes/origin/custom/orca) &&
  orca_upstream_tip=$(git rev-parse refs/remotes/upstream/main) &&
  orca_backup_branch="codex/backup-custom-orca-$(date +%Y%m%d-%H%M%S)" &&
  git branch "$orca_backup_branch" &&
  printf '上游目标 %s\n推送前的远端提交 %s\n本地备份 %s\n' \
    "$orca_upstream_tip" "$orca_origin_before_rebase" "$orca_backup_branch" &&
  git rebase "$orca_upstream_tip"
```

如果本轮已核对过指定的上游版本，将 `orca_upstream_tip` 赋值改为该版本的完整提交 SHA。

若出现冲突，运行 `git status` 找出冲突文件。解决后用 `git add -- 文件路径` 暂存，再执行 `git rebase --continue`，直到变基完成。需要取消进行中的变基时，运行 `git rebase --abort`。

## 核对定制提交并运行检查

使用仓库要求的 Node、pnpm 和 Bun 工具链。`git range-diff` 用于核对变基前后的定制提交，哈希会随着变基更新。

```sh
git merge-base --is-ancestor "$orca_upstream_tip" custom/orca &&
  git range-diff "$orca_upstream_tip..$orca_backup_branch" "$orca_upstream_tip..custom/orca" &&
  ORCA_BACKGROUND_LAUNCH=1 timeout 900 pnpm check:changed --base="$orca_upstream_tip" --maxWorkers=2
```

## 发布到 Fork

检查通过且需要发布时，使用变基前记录的 Fork 提交作为推送租约。远端分支在此期间有任何更新，推送都会被拒绝。

```sh
git push --force-with-lease="refs/heads/custom/orca:${orca_origin_before_rebase:?请先记录变基前的远端提交}" \
  origin refs/heads/custom/orca:refs/heads/custom/orca &&
  git ls-remote --heads origin refs/heads/custom/orca &&
  git rev-parse custom/orca
```

推送完成后，远端与本地应显示相同的提交 SHA。租约被拒绝时，先用 `git fetch origin` 和 `git log --left-right --oneline custom/orca...origin/custom/orca` 检查分支差异。
