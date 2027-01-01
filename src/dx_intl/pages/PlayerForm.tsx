import { Dialog } from "@ark-ui/react/dialog"
import { Portal } from "@ark-ui/react/portal"
import { ReactElement, useState } from "react"
import { useMutation, useQuery } from "urql"
import { useLocation } from "wouter"
import IconClose from "~icons/mdi/close"

import { Alert } from "../../common/components/ui/Alert"
import { Switch } from "../../common/components/ui/Switch"
import { useUser } from "../../common/contexts"
import {
  getNicknameError,
  NicknameField,
  PrivacyField,
  RecordedDataLink,
  RecordedDataNotes,
} from "../components/PlayerFields"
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
        setServerErrors({ nickname: getNicknameError(result.error) })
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
      setServerErrors({ nickname: getNicknameError(result.error) })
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
                <button type="button" aria-label="關閉">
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
                <NicknameField
                  defaultValue={params.nickname}
                  error={serverErrors.nickname}
                />
                <PrivacyField
                  isPrivate={isPrivate}
                  onChange={setPrivateChoice}
                />
                {player != null ? (
                  <>
                    <div className={classes["friend-code"]}>
                      <div className={classes["link-state"]}>
                        <strong>maimai DX NET 玩家</strong>
                        {player.friend_code_bound ? (
                          <>
                            <span>已連結</span>
                            <button
                              type="button"
                              className={classes["unbind-button"]}
                              disabled={unbindResult.fetching}
                              onClick={handleUnbind}
                            >
                              解除連結
                            </button>
                          </>
                        ) : null}
                      </div>
                      {player.friend_code_bound ? (
                        <>
                          <Switch
                            checked={friendCodePublic}
                            onCheckedChange={({ checked }) =>
                              setFriendCodeChoice(checked)
                            }
                          >
                            公開我的好友代碼
                          </Switch>
                          <div role="status">
                            {friendCodePublic ? (
                              <>
                                {player.friend_code == null ||
                                !savedFriendCodePublic ? (
                                  <p>
                                    <span className={classes["change-notice"]}>
                                      下次上傳成績後生效。
                                    </span>
                                  </p>
                                ) : null}
                                <p>
                                  {isPrivate
                                    ? "成績單設為私人時，好友代碼也會隱藏。"
                                    : "任何人都能查看好友代碼，也可能透過好友代碼找到這份成績單。"}
                                </p>
                              </>
                            ) : savedFriendCodePublic ? (
                              <p>儲存後立即隱藏。</p>
                            ) : null}
                          </div>
                        </>
                      ) : (
                        <p>
                          尚未連結。下次使用書籤上傳成績時，可以確認連結這張成績單。
                        </p>
                      )}
                    </div>
                    {serverErrors.friendCode != null ? (
                      <Alert severity="error">{serverErrors.friendCode}</Alert>
                    ) : null}
                  </>
                ) : null}
                {params.nickname == null ? (
                  <RecordedDataNotes />
                ) : (
                  <RecordedDataLink />
                )}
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
