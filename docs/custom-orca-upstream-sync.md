# 升级 Orca 定制分支（Merge Tag + Git rerere）

`custom/orca` 长期保留定制提交。`upstream` 指向官方仓库 `stablyai/orca`，`origin` 指向个人 Fork `renzhihe110/orca`。默认合并指定的官方发布标签，保留合并节点。升级时不变基、不压缩既有提交、不强推。

## 1. 核对目标并备份

先读 [定制功能清单](../CUSTOMIZATIONS.md)。以下命令适用于同一个 Bash 或 Zsh 会话。把 `vX.Y.Z` 换成要升级的官方版本。任一步失败就停在该步，先检查原因。工作区有改动时先保留现场，不自动暂存、丢弃或覆盖。

```sh
orca_release=vX.Y.Z
git remote -v
git status --short --branch
git config --local rerere.enabled true
git config --show-origin --get rerere.enabled
```

`rerere` 将以后的冲突解决记录保存在本地仓库，其他克隆需单独开启。它不会从旧提交自动恢复所有解决记录。保留人工暂存，合并命令用 `--no-rerere-autoupdate` 防止复用结果被直接暂存。

```sh
test "$(git branch --show-current)" = custom/orca &&
  test -z "$(git status --porcelain)" &&
  git fetch --no-tags origin refs/heads/custom/orca:refs/remotes/origin/custom/orca &&
  git fetch --no-tags upstream "refs/tags/$orca_release:refs/tags/$orca_release" &&
  orca_target=$(git rev-parse --verify "refs/tags/$orca_release^{commit}") &&
  orca_before=$(git rev-parse HEAD) &&
  orca_backup="backup/custom-orca-$(date +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)" &&
  git branch "$orca_backup" "$orca_before" &&
  printf '备份 %s %s\n目标 %s %s\n' "$orca_backup" "$orca_before" "$orca_release" "$orca_target" &&
  git merge --ff-only origin/custom/orca
```

记录备份名、原始 SHA、目标标签及 SHA。若 `--ff-only` 因 Fork 分叉而失败，立即停止升级。用以下命令核对双方独有的提交，左侧为本地，右侧为 Fork。解决分叉后从第 1 步重新开始，不用强推覆盖任一侧历史。

```sh
git rev-list --left-right --count HEAD...origin/custom/orca
git log --left-right --oneline --max-count=30 HEAD...origin/custom/orca
```

若标签冲突，核对官方来源，不强行移动本地标签。仅当用户明确要求跟随主线时，改为抓取 `upstream/main` 并将 `orca_target` 固定为该远端分支的提交，同时保留上述检查和备份。

## 2. 合并并复核

先用 `git show -s --oneline "$orca_target"` 核对目标。若 `git merge-base --is-ancestor "$orca_target" HEAD` 返回成功，当前分支已包含目标，跳过合并和合并提交。

```sh
git merge --no-ff --no-commit --no-rerere-autoupdate "${orca_target:?请先核对升级目标}"
```

### 复核并记录冲突解决方案

合并遇到冲突时，Git 会尝试复用本地记录。由于禁用了自动暂存，即使工作区中的冲突标记已消失，文件仍可能显示为未合并。先检查工作区，再逐个文件暂存。

```sh
git status --short
git rerere status
git rerere diff
git diff
```

1. **首次遇到的冲突**：对照官方实现和定制清单手工解决。
2. **已复用的冲突**：逐处核对结果。若复用错误，在暂存前先保存需要保留的手工编辑，再用 `git rerere forget -- <路径>` 忘记该冲突的旧解法，重新处理。
3. **确认解决后**：逐文件执行 `git add -- <路径>`。全部解决后运行 `git rerere`，让 Git 记录本次解法，供同一克隆后续升级复用。

合并进行中如需取消，使用 `git merge --abort`。它只撤销本次合并，不撤销之前纳入 Fork 的快进。

### 检查合并内容

```sh
git diff --name-only --diff-filter=U
git diff --cached --check
git diff --cached --stat HEAD
git diff --cached --stat "$orca_target"
```

前两条应无输出。后两条分别列出升级带来的变化和相对官方版本保留的定制。按清单逐项用 `git diff --cached "$orca_target" -- <定制文件路径>` 核对实际内容，包括 Git 自动合并的文件。检查已迁移的入口及行为，更新清单基线，单独暂存文档。遵守 [项目规则](../AGENTS.md) 中的验证范围和授权要求，记录未验证项。

## 3. 保存合并结果

确认合并仍在进行、冲突已解决且获准提交后执行。两个祖先检查都应成功。

```sh
test "$(git rev-parse --verify MERGE_HEAD)" = "$orca_target" &&
  git commit -m "Merge upstream $orca_release into custom/orca" &&
  git merge-base --is-ancestor "$orca_backup" HEAD &&
  git merge-base --is-ancestor "$orca_target" HEAD &&
  git status --short --branch
```

保留备份分支供回查。若合并已提交并发布，先评估回退影响，经确认后可使用 `git revert -m 1 <合并提交SHA>` 创建反向提交。回退不会移除合并历史，再次引入同一版本前需检查回退记录。

## 4. 仅在明确要求发布时推送

推送前按仓库规定执行一次检查。推送被拒绝时重新获取 Fork 状态并检查分叉，不绕过钩子。

```sh
ORCA_BACKGROUND_LAUNCH=1 pnpm check:changed &&
  git push origin refs/heads/custom/orca:refs/heads/custom/orca &&
  git ls-remote --heads origin refs/heads/custom/orca &&
  git rev-parse custom/orca
```

核对最后两条输出的提交 SHA 一致。
