import { Dialog } from "@ark-ui/react/dialog"
import { Listbox, createListCollection } from "@ark-ui/react/listbox"
import { Portal } from "@ark-ui/react/portal"
import {
  parsePlayer,
  parseScores,
  type ChartWithScore,
  type Player,
} from "@otohime-site/parser/dx_intl"
import { useEffect, useState } from "react"
import { useClient, type Client } from "urql"

import PlayerItem from "../../common/components/PlayerItem"
import { Alert } from "../../common/components/ui/Alert"
import { dxIntlPlayersFields } from "../../dx_intl/models/fragments.graphql"
import { readFragment, type ResultOf } from "../../graphql"
import host from "../../host"
import {
  type Candidate,
  isBindingConflict,
  pickCandidate,
} from "../models/friendCode"
import {
  bindFriendCode,
  dxIntlPlayers,
  InsertDxIntlRecordWithScores,
  rankCandidates,
  resolvePlayer,
} from "./DxIntl.graphql"

import classes from "./DxIntl.module.css"

const DIFFICULTIES = [0, 1, 2, 3, 4]

const ERROR_GENERAL = "成績擷取或上傳發生錯誤。請稍後再重試一次。"
const ERROR_TOKEN =
  "無法取得玩家資料。可能您的權杖失效了，請到 Otohime 上重新複製新的連結。"
const ERROR_OTHER_USER =
  "這個 maimai DX NET 帳號已經連結到另一個 Otohime 帳號的成績單。請改用該帳號的書籤，或先在該帳號解除連結。"
const ERROR_CONFLICT =
  "成績單的連結狀態已經改變，所以沒有上傳成績。請重新整理頁面後再試一次。"

/** An error whose message can be shown to the user. */
class UserError extends Error {}

interface NetPlayer {
  player: Player
  /** Missing if the friend code page could not be read. */
  friendCode?: string
}

const fetchPage = async (path: string): Promise<string> => {
  const resp = await window.parent.fetch(path)
  if (!resp.ok) {
    throw new Error("Network Error!")
  }
  return await resp.text()
}

const fetchNetPlayer = async (): Promise<NetPlayer> => {
  try {
    const { friend_code: friendCode, ...player } = parsePlayer(
      await fetchPage("/maimai-mobile/friend/userFriendCode/"),
      "friend_code",
    )
    return { player, friendCode }
  } catch (e) {
    console.error(e)
    return { player: parsePlayer(await fetchPage("/maimai-mobile/home/")) }
  }
}

// https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest#converting_a_digest_to_a_hex_string
const sha256Sum = async (text: string): Promise<string> => {
  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  )
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

type NetScore = Omit<ChartWithScore, "category" | "title" | "level"> & {
  song_id: string
}

const fetchNetScores = async (
  onProgress: (count: number) => void,
): Promise<NetScore[]> => {
  const entries: ChartWithScore[] = []
  for (const difficulty of DIFFICULTIES) {
    // One page at a time, to go easy on DX NET.
    entries.push(
      ...parseScores(
        await fetchPage(
          `/maimai-mobile/record/musicGenre/search/?genre=99&diff=${difficulty}`,
        ),
      ),
    )
    await new Promise((resolve) => setTimeout(resolve, 1000))
    onProgress(difficulty + 1)
  }
  return await Promise.all(
    entries.map(async (entry) => {
      const {
        category,
        title,
        // eslint-disable-next-line typescript/no-unused-vars
        level,
        ...entryWithoutSong
      } = entry
      return {
        song_id: await sha256Sum(`${category}_${title}`),
        ...entryWithoutSong,
      }
    }),
  )
}

type OtohimePlayer = ResultOf<typeof dxIntlPlayersFields>

interface Prepared {
  net: NetPlayer
  players: OtohimePlayer[]
  /** The player the friend code is linked to. */
  boundPlayerId?: number
  /** Players the friend code can be linked to, if it is not linked yet. */
  candidates?: Candidate[]
  /** Already fetched if they were needed for the candidates. */
  scores?: NetScore[]
}

const prepare = async (
  client: Client,
  onProgress: (count: number) => void,
): Promise<Prepared> => {
  // A retry must never use a cached answer.
  const context = { requestPolicy: "network-only" } as const
  const [net, playersResult] = await Promise.all([
    fetchNetPlayer(),
    client.query(dxIntlPlayers, {}, context).toPromise(),
  ])
  if (playersResult.data == null) {
    throw new UserError(ERROR_TOKEN)
  }
  const players = [
    ...readFragment(dxIntlPlayersFields, playersResult.data.dx_intl_players),
  ]
  const { friendCode } = net
  if (friendCode == null) {
    return { net, players }
  }

  const resolved = await client
    .query(resolvePlayer, { friend_code: friendCode }, context)
    .toPromise()
  if (resolved.data == null) {
    throw resolved.error ?? new Error("Cannot resolve the player")
  }
  const { player_id: boundPlayerId, bound_to_other_user: boundToOtherUser } =
    resolved.data.dxIntlResolvePlayer
  if (boundToOtherUser) {
    throw new UserError(ERROR_OTHER_USER)
  }
  if (boundPlayerId != null) {
    return { net, players, boundPlayerId }
  }
  if (players.length === 0) {
    return { net, players }
  }

  const scores = await fetchNetScores(onProgress)
  const ranked = await client
    .query(
      rankCandidates,
      {
        // The input type has no other fields.
        scores: scores.map(({ song_id, deluxe, difficulty, score }) => ({
          song_id,
          deluxe,
          difficulty,
          score,
        })),
      },
      context,
    )
    .toPromise()
  if (ranked.data == null) {
    throw ranked.error ?? new Error("Cannot rank the players")
  }
  return {
    net,
    players,
    scores,
    candidates: ranked.data.dxIntlRankCandidates,
  }
}

const getDefaultPlayerId = ({
  net,
  players,
  boundPlayerId,
  candidates,
}: Prepared): number | undefined => {
  if (boundPlayerId != null) return boundPlayerId
  if (candidates != null) return pickCandidate(candidates)?.player_id
  return players.find(
    (p) => p.dx_intl_record?.card_name === net.player.card_name,
  )?.id
}

const confirmPlayer = (
  { net, boundPlayerId }: Prepared,
  player: OtohimePlayer,
  candidate: Candidate | undefined,
): boolean => {
  if (boundPlayerId != null || candidate?.status === "match") return true
  if (candidate?.status === "no_match") {
    return confirm(
      "這個成績單的成績和 maimai DX NET 上的不一致，可能屬於別的帳號。上傳後可能會覆蓋原本的成績，之後也會固定更新到這個成績單。確定要使用？",
    )
  }
  // Nothing to overwrite.
  if (candidate?.stored === 0) return true
  return (
    player.dx_intl_record?.card_name === net.player.card_name ||
    confirm("卡名似乎不一致。仍然確定要更新？")
  )
}

const NewPlayerLink = ({ children }: { children: string }) => (
  <a target="_blank" href={`https://${host}/dxi/p/new`} rel="noreferrer">
    {children}
  </a>
)

/** Explains the preselection for an account that is not linked yet. */
const CandidatesNote = ({ candidates }: { candidates: Candidate[] }) => {
  const picked = pickCandidate(candidates)
  const matches = candidates.filter((c) => c.status === "match")
  if (candidates.length === 0) {
    return (
      <p>
        你的成績單都已經連結到其他 maimai DX NET 帳號。請
        <NewPlayerLink>新增一個成績單</NewPlayerLink>
        後，重新整理頁面再試一次。
      </p>
    )
  }
  return (
    <>
      <p>
        第一次使用這個 maimai DX NET
        帳號更新，請確認要更新的成績單。之後會自動更新到同一個成績單。
      </p>
      {picked?.status === "match" ? (
        <p>
          已選擇最符合的成績單（{picked.shared.toLocaleString()} /{" "}
          {picked.stored.toLocaleString()} 個譜面相符）。
          {matches.length > 1
            ? `另外有 ${matches.length - 1} 個成績單的成績也相符，可能是重複的成績單。`
            : null}
        </p>
      ) : picked == null ? (
        <p>
          找不到相符的成績單。請自行選擇，或
          <NewPlayerLink>新增一個成績單</NewPlayerLink>
          後，重新整理頁面再試一次。
        </p>
      ) : null}
    </>
  )
}

type PageState =
  | { name: "loading" | "ready" | "uploading" | "done" }
  | { name: "error"; message: string }

const toErrorState = (e: unknown): PageState => {
  console.error(e)
  return {
    name: "error",
    message: e instanceof UserError ? e.message : ERROR_GENERAL,
  }
}

const Book = () => {
  const client = useClient()
  const [pageState, setPageState] = useState<PageState>({ name: "loading" })
  const [prepared, setPrepared] = useState<Prepared>()
  const [fetchProgress, setFetchProgress] = useState(0)
  const [selectedPlayerId, setSelectedPlayerId] = useState<number>()
  const [showFriendCode, setShowFriendCode] = useState(false)
  const [linkRefreshFailed, setLinkRefreshFailed] = useState(false)

  useEffect(() => {
    prepare(client, setFetchProgress)
      .then((result) => {
        setPrepared(result)
        setSelectedPlayerId(getDefaultPlayerId(result))
        setPageState({ name: "ready" })
      })
      .catch((e: unknown) => setPageState(toErrorState(e)))
  }, [client])

  const candidates = prepared?.candidates
  const selectedPlayer = prepared?.players.find(
    (p) => p.id === selectedPlayerId,
  )

  const upload = async (
    { net, boundPlayerId, scores: fetchedScores }: Prepared,
    playerId: number,
  ): Promise<void> => {
    const scores = fetchedScores ?? (await fetchNetScores(setFetchProgress))

    if (net.friendCode != null) {
      // Also when already linked: the server only keeps a hash of a hidden
      // friend code, so this is how it gets the code after the owner has
      // chosen to show it.
      const isFirstTime = boundPlayerId == null
      const { error } = await client
        .mutation(bindFriendCode, {
          player_id: playerId,
          friend_code: net.friendCode,
          ...(isFirstTime ? { public: showFriendCode } : {}),
        })
        .toPromise()
      if (error != null) {
        if (isBindingConflict(error)) throw new UserError(ERROR_CONFLICT)
        if (isFirstTime) throw error
        console.error(error)
        setLinkRefreshFailed(true)
      }
    }

    // The deployed API has no icon column yet and rejects unknown fields.
    // eslint-disable-next-line typescript/no-unused-vars
    const { icon, ...recordPlayer } = net.player
    const mutation = await client
      .mutation(InsertDxIntlRecordWithScores, {
        record: {
          player_id: playerId,
          max_rating: -1,
          ...recordPlayer,
        },
        scores: scores.map((score) => ({ player_id: playerId, ...score })),
      })
      .toPromise()
    if (mutation.error != null) {
      throw mutation.error
    }
  }

  const handleUpload = async (): Promise<void> => {
    if (prepared == null || selectedPlayer == null) {
      return
    }
    const candidate = candidates?.find((c) => c.player_id === selectedPlayer.id)
    if (!confirmPlayer(prepared, selectedPlayer, candidate)) {
      return
    }
    setPageState({ name: "uploading" })
    try {
      await upload(prepared, selectedPlayer.id)
      setPageState({ name: "done" })
    } catch (e) {
      setPageState(toErrorState(e))
    }
  }

  const onExitComplete = () => {
    window.parent.location.href = "/"
  }

  // Nothing to show until the scores are being compared.
  if (pageState.name === "loading" && fetchProgress === 0) {
    return <></>
  }

  const isBound = prepared?.boundPlayerId != null
  const collection = createListCollection({
    items: isBound
      ? prepared.players.filter((p) => p.id === prepared.boundPlayerId)
      : (prepared?.players ?? []),
    itemToValue: (item) => `${item.id}`,
    // Players missing from the candidates are linked to another account.
    isItemDisabled: (item) =>
      candidates != null && !candidates.some((c) => c.player_id === item.id),
  })

  return (
    <Dialog.Root
      defaultOpen={true}
      onExitComplete={onExitComplete}
      unmountOnExit={true}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content className={classes.dialog}>
            <Dialog.Title>更新 Otohime 成績單</Dialog.Title>
            {pageState.name === "loading" || pageState.name === "uploading" ? (
              <div>
                <p>
                  {pageState.name === "loading"
                    ? "正在比對成績單..."
                    : fetchProgress < DIFFICULTIES.length
                      ? "擷取成績中..."
                      : "正在上傳成績單..."}
                </p>
                <progress
                  value={
                    fetchProgress < DIFFICULTIES.length
                      ? fetchProgress
                      : undefined
                  }
                  max={DIFFICULTIES.length + 1}
                />
              </div>
            ) : pageState.name === "done" ? (
              <div>
                <p>上傳完成！</p>
                {linkRefreshFailed ? (
                  <Alert severity="warning">
                    成績已上傳，但無法更新 maimai DX NET
                    帳號的連結資料。下次更新時會再試一次。
                  </Alert>
                ) : null}
                <p>您現在可以在 Otohime 網站上檢視你的成績單了。</p>
                <a
                  className="btn"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://${host}/dxi/p/${selectedPlayer?.nickname ?? ""}`}
                >
                  檢視成績單
                </a>
              </div>
            ) : pageState.name === "error" ? (
              <div>
                <Alert severity="error">{pageState.message}</Alert>
              </div>
            ) : collection.items.length === 0 ? (
              <div>
                <Alert severity="warning">
                  請到 Otohime 網站上
                  <NewPlayerLink>新增一個成績單。</NewPlayerLink>
                </Alert>
              </div>
            ) : (
              <div>
                {candidates != null ? (
                  <CandidatesNote candidates={candidates} />
                ) : null}
                <div>
                  {isBound ? "將更新以下的成績單：" : "請選擇要更新的成績單："}
                </div>
                <Listbox.Root
                  value={
                    selectedPlayerId == null ? [] : [`${selectedPlayerId}`]
                  }
                  onValueChange={({ value }) =>
                    setSelectedPlayerId(
                      value[0] == null ? undefined : parseInt(value[0], 10),
                    )
                  }
                  collection={collection}
                  disabled={isBound}
                >
                  <Listbox.Content>
                    {collection.items.map((item) => (
                      <Listbox.Item key={item.id} item={item}>
                        <Listbox.ItemText asChild>
                          <PlayerItem player={item} />
                        </Listbox.ItemText>
                      </Listbox.Item>
                    ))}
                  </Listbox.Content>
                </Listbox.Root>
                {candidates != null && candidates.length > 0 ? (
                  <div className={classes["friend-code"]}>
                    <label>
                      <input
                        type="checkbox"
                        checked={showFriendCode}
                        onChange={(e) => setShowFriendCode(e.target.checked)}
                      />
                      在成績單上公開我的好友代碼
                    </label>
                    <p>
                      任何人都看得到你的好友代碼，也可能用它找到這個成績單。之後可以在「編輯成績單」變更。
                    </p>
                  </div>
                ) : null}
              </div>
            )}
            <div>
              <button
                disabled={pageState.name !== "ready" || selectedPlayer == null}
                onClick={handleUpload}
              >
                上傳成績
              </button>
              <Dialog.CloseTrigger asChild>
                <button disabled={pageState.name === "uploading"}>關閉</button>
              </Dialog.CloseTrigger>
            </div>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
export default Book
