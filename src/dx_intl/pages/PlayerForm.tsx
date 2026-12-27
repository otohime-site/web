import { Dialog } from "@ark-ui/react/dialog"
import { Field } from "@ark-ui/react/field"
import { Portal } from "@ark-ui/react/portal"
import { RadioGroup } from "@ark-ui/react/radio-group"
import { ReactElement, useState } from "react"
import { useMutation, useQuery } from "urql"
import { useLocation } from "wouter"
import IconClose from "~icons/mdi/close"
import IconLock from "~icons/mdi/lock"
import IconPublic from "~icons/mdi/public"

import { Alert } from "../../common/components/ui/Alert"
import { RadioGroupItem } from "../../common/components/ui/RadioGroupItem"
import { Switch } from "../../common/components/ui/Switch"
import { useUser } from "../../common/contexts"
import { dxIntlPlayersEditable } from "../models/queries.graphql"
import {
  insertDxIntlPlayer,
  updateDxIntlPlayer,
  deleteDxIntlPlayer,
  setDxIntlFriendCodePublic,
  unbindDxIntlFriendCode,
} from "./PlayerForm.graphql"

import classes from "./PlayerForm.module.css"

// The friend code actions do not return the player itself, so the cached
// player queries have to be told to refetch.
const PLAYER_CHANGED = { additionalTypenames: ["dx_intl_players"] }

interface PlayerFormProps {
  params: { nickname?: string }
  trigger?: ReactElement
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: () => void
}

const PlayerForm = ({
  params,
  trigger,
  open,
  onOpenChange,
  onSaved,
}: PlayerFormProps) => {
  const { user } = useUser()
  const [, navigate] = useLocation()
  const [localOpen, setLocalOpen] = useState(false)
  const dialogOpen = open ?? localOpen
  const [, insertPlayer] = useMutation(insertDxIntlPlayer)
  const [, updatePlayer] = useMutation(updateDxIntlPlayer)
  const [, deletePlayer] = useMutation(deleteDxIntlPlayer)
  const [, setFriendCodePublic] = useMutation(setDxIntlFriendCodePublic)
  const [unbindResult, unbindFriendCode] = useMutation(unbindDxIntlFriendCode)
  const [playerResult] = useQuery({
    query: dxIntlPlayersEditable,
    variables: { userId: user?.uid ?? "", nickname: params.nickname ?? "" },
    pause: user == null || !dialogOpen || params.nickname == null,
  })
  const player = playerResult.data?.dx_intl_players[0]
  const [serverErrors, setServerErrors] = useState<{
    nickname?: string
    friendCode?: string
  }>({})
  // Unsaved choices; undefined while they are the same as the saved player.
  const [privateChoice, setPrivateChoice] = useState<boolean>()
  const [friendCodeChoice, setFriendCodeChoice] = useState<boolean>()
  const isPrivate = privateChoice ?? player?.private ?? false
  const savedFriendCodePublic = player?.friend_code_public ?? false
  const friendCodePublic = friendCodeChoice ?? savedFriendCodePublic

  const resetForm = () => {
    setServerErrors({})
    setPrivateChoice(undefined)
    setFriendCodeChoice(undefined)
  }

  const setDialogOpen = (nextOpen: boolean) => {
    if (open == null) {
      setLocalOpen(nextOpen)
    }
    if (!nextOpen) {
      resetForm()
    }
    onOpenChange?.(nextOpen)
  }

  const onSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault()
    event.stopPropagation()

    const formData = new FormData(event.currentTarget)
    const data = {
      nickname: (formData.get("nickname") as string) ?? "",
      private: formData.get("private") === "private",
    }
    if (params.nickname == null) {
      const result = await insertPlayer(data)
      if (result.error != null) {
        setServerErrors(
          result.error.message.includes("Unique")
            ? { nickname: "暱稱已被使用。" }
            : { nickname: "發生不明錯誤，請重試。" },
        )
        return
      }
      onSaved?.()
      setDialogOpen(false)
      return
    }
    const playerId = player?.id
    if (playerId == null) {
      throw new Error("No Player ID!")
    }
    // The two updates are not atomic. This one goes first, so that a friend
    // code being hidden is gone before a private player becomes public.
    // Saving again after an error is safe.
    if (friendCodePublic !== savedFriendCodePublic) {
      const friendCodeResult = await setFriendCodePublic(
        { pk: playerId, public: friendCodePublic },
        PLAYER_CHANGED,
      )
      if (friendCodeResult.error != null) {
        setServerErrors({
          friendCode: "無法變更好友代碼的設定，成績單尚未儲存。請重試。",
        })
        return
      }
    }
    const result = await updatePlayer({
      pk: playerId,
      ...data,
    })
    if (result.error != null) {
      setServerErrors(
        result.error.message.includes("Unique")
          ? { nickname: "暱稱已被使用。" }
          : { nickname: "發生不明錯誤，請重試。" },
      )
      return
    }
    onSaved?.()
    resetForm()
    navigate(`~/dxi/p/${data.nickname}`)
  }

  const handleUnbind = async (): Promise<void> => {
    if (
      player == null ||
      !confirm(
        "確定要解除連結 maimai DX NET 玩家嗎？公開的好友代碼會立即移除，下次上傳成績時需要重新選擇成績單。",
      )
    ) {
      return
    }
    const result = await unbindFriendCode({ pk: player.id }, PLAYER_CHANGED)
    if (result.error != null) {
      setServerErrors({ friendCode: "無法解除連結，請重試。" })
      return
    }
    setServerErrors({})
    setFriendCodeChoice(undefined)
  }

  const handleDeletePlayer = async (): Promise<void> => {
    if (
      prompt(`
是否確定要移除成績單？成績單與你在網站上的歷史紀錄將被移除。
此動作無法復原！
如果你只是希望隱藏你的成績單只讓自己看，你可以調整為私人成績單。

如果您已經確定了，請在下面重新輸入你的成績單暱稱（${
        params.nickname ?? ""
      }）。`) !== params.nickname
    ) {
      return
    }
    const playerId = player?.id
    if (playerId == null) {
      throw new Error("No Player ID!")
    }
    await deletePlayer({ pk: playerId })
    onSaved?.()
    navigate("~/")
  }

  return (
    <Dialog.Root
      open={dialogOpen}
      onOpenChange={({ open }) => setDialogOpen(open)}
      lazyMount
      unmountOnExit
    >
      {trigger != null ? (
        <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      ) : null}
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content className={classes.dialog}>
            <header className={classes.header}>
              <Dialog.Title>
                {params.nickname == null ? "新增成績單" : "編輯成績單"}
              </Dialog.Title>
              <Dialog.CloseTrigger asChild>
                <button aria-label="關閉">
                  <IconClose />
                </button>
              </Dialog.CloseTrigger>
            </header>
            {playerResult.fetching ? (
              <p className={classes.loading}>載入中…</p>
            ) : user == null ? (
              <Alert severity="info">請先登入。</Alert>
            ) : playerResult.error != null ? (
              <Alert severity="error">無法載入成績單，請重試。</Alert>
            ) : (
              <form className={classes.form} onSubmit={onSubmit}>
                <Field.Root
                  className={classes.field}
                  invalid={serverErrors.nickname != null}
                >
                  <Field.Label>暱稱（作為網址的一部分）</Field.Label>
                  <Field.Input
                    name="nickname"
                    pattern="^[0-9a-z\-_]{2,20}$"
                    required
                    defaultValue={params.nickname ?? ""}
                  />
                  <Field.ErrorText>{serverErrors.nickname}</Field.ErrorText>
                </Field.Root>
                <div className={classes["section-label"]}>隱私設定</div>
                <RadioGroup.Root
                  name="private"
                  value={isPrivate ? "private" : "public"}
                  onValueChange={({ value }) =>
                    setPrivateChoice(value === "private")
                  }
                  className={classes["radio-group"]}
                >
                  <RadioGroupItem value="public" asChild>
                    <div>
                      <strong className={classes["option-title"]}>
                        <IconPublic /> 公開
                      </strong>
                      <ul>
                        <li>憑成績單網址或搜尋即可瀏覽。</li>
                        <li>成績、達成狀況、Rating 會加入全站統計。</li>
                      </ul>
                    </div>
                  </RadioGroupItem>
                  <RadioGroupItem value="private" asChild>
                    <div>
                      <strong className={classes["option-title"]}>
                        <IconLock />
                        私人
                      </strong>
                      <ul>
                        <li>需要登入原登錄的帳號。</li>
                        <li>不會加入任何全站統計跟排行榜中。</li>
                      </ul>
                    </div>
                  </RadioGroupItem>
                </RadioGroup.Root>
                {player != null ? (
                  <>
                    <div className={classes["section-label"]}>
                      maimai DX NET 玩家
                    </div>
                    <div className={classes["friend-code"]}>
                      {player.friend_code_bound ? (
                        <>
                          <div className={classes["link-state"]}>
                            <span>已連結</span>
                            <button
                              type="button"
                              disabled={unbindResult.fetching}
                              onClick={handleUnbind}
                            >
                              解除連結
                            </button>
                          </div>
                          <Switch
                            checked={friendCodePublic}
                            onCheckedChange={({ checked }) =>
                              setFriendCodeChoice(checked)
                            }
                          >
                            在成績單上公開我的好友代碼
                          </Switch>
                          <div role="status">
                            {friendCodePublic ? (
                              <>
                                {player.friend_code == null ||
                                !savedFriendCodePublic ? (
                                  <p>
                                    <strong>下次更新成績時生效。</strong>
                                  </p>
                                ) : null}
                                <p>
                                  任何人都看得到你的好友代碼，也可能用它找到這個成績單。
                                </p>
                                {isPrivate ? (
                                  <p>成績單為私人時不會顯示。</p>
                                ) : null}
                              </>
                            ) : savedFriendCodePublic ? (
                              <p>儲存後立即隱藏。</p>
                            ) : null}
                          </div>
                        </>
                      ) : (
                        <p>尚未連結。下次上傳成績時會自動連結。</p>
                      )}
                    </div>
                    {serverErrors.friendCode != null ? (
                      <Alert severity="error">{serverErrors.friendCode}</Alert>
                    ) : null}
                  </>
                ) : null}
                <div className={classes.notes}>
                  <p>
                    Otohime 會記錄的東西如下，也建議您詳閱我們的
                    <a
                      href="https://littlebtc.gitbook.io/otohime-docs/data-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      隱私權與資料使用政策
                    </a>
                    。
                  </p>
                  <ul>
                    <li>卡名、Rating、稱號、段位與對戰階級</li>
                    <li>每個譜面的分數、Combo Flag、Sync Flag</li>
                    <li>
                      好友代碼的加密雜湊值，用來辨識 maimai DX NET
                      玩家。只有在您選擇公開時，才會儲存好友代碼本身
                    </li>
                  </ul>
                </div>
                <div className={classes.actions}>
                  {params.nickname != null ? (
                    <button
                      type="button"
                      className={`${classes["delete-button"]} danger`}
                      onClick={handleDeletePlayer}
                    >
                      刪除成績單
                    </button>
                  ) : null}
                  <Dialog.CloseTrigger asChild>
                    <button type="button">取消</button>
                  </Dialog.CloseTrigger>
                  <button type="submit" className="primary">
                    {params.nickname == null ? "新增" : "儲存"}
                  </button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

export default PlayerForm
