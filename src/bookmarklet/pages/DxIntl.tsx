import { Listbox, createListCollection } from "@ark-ui/react/listbox"
import {
  parsePlayer,
  parseScores,
  type ChartWithScore,
  type Player,
} from "@otohime-site/parser/dx_intl"
import { type PropsWithChildren, useEffect, useState } from "react"
import { useClient, type Client } from "urql"
import IconInformation from "~icons/mdi/information-outline"

import PlayerItem from "../../common/components/PlayerItem"
import { Alert } from "../../common/components/ui/Alert"
import { Switch } from "../../common/components/ui/Switch"
import PlayerIcon from "../../dx_intl/components/PlayerIcon"
import { dxIntlPlayersFields } from "../../dx_intl/models/fragments.graphql"
import { readFragment, type ResultOf } from "../../graphql"
import host from "../../host"
import Panel from "../components/Panel"
import { closeFrame } from "../frame"
import {
  type Candidate,
  countMatches,
  isBindingConflict,
  pickCandidate,
  pickClearPlayerId,
} from "../models/friendCode"
import {
  bindFriendCode,
  dxIntlPlayers,
  InsertDxIntlRecordWithScores,
  rankCandidates,
  resolvePlayer,
} from "./DxIntl.graphql"

import classes from "./DxIntl.module.css"

const DIFFICULTIES = ["BASIC", "ADVANCED", "EXPERT", "MASTER", "Re:MASTER"]

const STEP_PLAYER = "取得玩家資料"
const STEP_COMPARE = "比對成績單"
const STEPS = [
  STEP_PLAYER,
  ...DIFFICULTIES.map((name) => `取得成績 (${name})`),
  STEP_COMPARE,
]

const ERROR_GENERAL = "成績擷取或上傳發生錯誤。請稍後再重試一次。"
const ERROR_TOKEN =
  "無法取得玩家資料。可能您的權杖失效了，請到 Otohime 上重新複製新的連結。"
const ERROR_OTHER_USER =
  "這個 maimai DX NET 玩家已經連結到另一個 Otohime 帳號的成績單。請改用該帳號的書籤，或先在該帳號解除連結。"
const ERROR_CONFLICT =
  "成績單的連結狀態已經改變，所以沒有上傳成績。請關閉後重新點一次書籤。"

/** How long the finished card stays, in ms. */
const CLOSE_DELAY = 6000

/** An error whose message can be shown to the user. */
class UserError extends Error {
  /** Whether the user has to do something about it, so a card is too little. */
  readonly needsAttention: boolean
  constructor(message: string, needsAttention = false) {
    super(message)
    this.needsAttention = needsAttention
  }
}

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
  onStep: (step: number) => void,
): Promise<NetScore[]> => {
  const entries: ChartWithScore[] = []
  for (const difficulty of DIFFICULTIES.keys()) {
    // One page at a time, to go easy on DX NET.
    if (difficulty > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    onStep(difficulty + 1)
    entries.push(
      ...parseScores(
        await fetchPage(
          `/maimai-mobile/record/musicGenre/search/?genre=99&diff=${difficulty}`,
        ),
      ),
    )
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
  /** Empty if there is no player to upload them to. */
  scores: NetScore[]
}

const prepare = async (
  client: Client,
  onStep: (step: number) => void,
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
  if (players.length === 0) {
    return { net, players, scores: [] }
  }

  const { friendCode } = net
  let boundPlayerId: number | undefined
  if (friendCode != null) {
    const resolved = await client
      .query(resolvePlayer, { friend_code: friendCode }, context)
      .toPromise()
    if (resolved.data == null) {
      throw resolved.error ?? new Error("Cannot resolve the player")
    }
    const { player_id, bound_to_other_user } = resolved.data.dxIntlResolvePlayer
    if (bound_to_other_user) {
      throw new UserError(ERROR_OTHER_USER, true)
    }
    boundPlayerId = player_id ?? undefined
  }

  const scores = await fetchNetScores(onStep)
  if (friendCode == null || boundPlayerId != null) {
    return { net, players, boundPlayerId, scores }
  }

  onStep(STEPS.indexOf(STEP_COMPARE))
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
  candidates,
}: Prepared): number | undefined => {
  if (candidates != null) return pickCandidate(candidates)?.player_id
  return players.find(
    (p) => p.dx_intl_record?.card_name === net.player.card_name,
  )?.id
}

const confirmPlayer = (
  { net }: Prepared,
  player: OtohimePlayer,
  candidate: Candidate | undefined,
): boolean => {
  if (candidate?.status === "match") return true
  if (candidate?.status === "no_match") {
    return confirm(
      "這個成績單的成績和 maimai DX NET 上的不一致，可能屬於別的玩家。上傳後可能會覆蓋原本的成績，之後也會固定更新到這個成績單。確定要使用？",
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

/** The DX NET player the scores come from. */
const NetPlayerInfo = ({
  player,
  children,
}: PropsWithChildren<{ player: Player }>) => (
  <div className={classes["net-player"]}>
    <PlayerIcon icon={player.icon} />
    <div>
      <div className={classes["net-player-name"]}>{player.card_name}</div>
      <div className={classes["net-player-detail"]}>
        {children ?? `Rating ${player.rating}`}
      </div>
    </div>
  </div>
)

interface UploadOptions {
  /** Whether to show the friend code; only counts when it is first linked. */
  showFriendCode: boolean
}

const upload = async (
  client: Client,
  { net, boundPlayerId, scores }: Prepared,
  playerId: number,
  { showFriendCode }: UploadOptions,
): Promise<{ linkRefreshFailed: boolean }> => {
  let linkRefreshFailed = false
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
      linkRefreshFailed = true
    }
  }

  const mutation = await client
    .mutation(InsertDxIntlRecordWithScores, {
      record: {
        player_id: playerId,
        max_rating: -1,
        ...net.player,
      },
      scores: scores.map((score) => ({ player_id: playerId, ...score })),
    })
    .toPromise()
  if (mutation.error != null) {
    throw mutation.error
  }
  return { linkRefreshFailed }
}

type PageState =
  | { name: "loading" | "confirming" | "choosing" | "sending" }
  | { name: "done"; linkRefreshFailed: boolean }
  | { name: "error"; message: string; needsAttention: boolean }

const toErrorState = (e: unknown): PageState => {
  console.error(e)
  return {
    name: "error",
    message: e instanceof UserError ? e.message : ERROR_GENERAL,
    needsAttention: e instanceof UserError && e.needsAttention,
  }
}

const StepProgress = ({
  label,
  step,
}: {
  label: string
  /** Index in STEPS; indeterminate if missing. */
  step?: number
}) => (
  <>
    <p role="status">{label}</p>
    <progress aria-label={label} value={step} max={STEPS.length} />
  </>
)

const CloseButton = ({ children }: { children: string }) => (
  <button type="button" onClick={closeFrame}>
    {children}
  </button>
)

// A touch screen can keep :hover after a tap.
const isHovered = () =>
  window.matchMedia("(hover: hover)").matches &&
  document.documentElement.matches(":hover")

const Done = ({
  nickname,
  isFirstTime,
  linkRefreshFailed,
}: {
  nickname: string
  /** The first upload is worth a look, so the card stays. */
  isFirstTime: boolean
  linkRefreshFailed: boolean
}) => {
  const staysOpen = isFirstTime || linkRefreshFailed
  useEffect(() => {
    if (staysOpen) return
    // Wait while the mouse is on the card. Checked here rather than tracked
    // by events, as the mouse is often there already when the card changes.
    const closeUnlessHovered = () => {
      if (isHovered()) {
        timer = setTimeout(closeUnlessHovered, 1500)
      } else {
        closeFrame()
      }
    }
    let timer = setTimeout(closeUnlessHovered, CLOSE_DELAY)
    return () => clearTimeout(timer)
  }, [staysOpen])

  return (
    <Panel
      mode="card"
      closable
      actions={
        <>
          <CloseButton>關閉</CloseButton>
          <a
            className="btn primary"
            target="_blank"
            rel="noreferrer"
            href={`https://${host}/dxi/p/${nickname}`}
          >
            檢視成績單
          </a>
        </>
      }
    >
      <p role="status">上傳完成！「{nickname}」已更新。</p>
      {linkRefreshFailed ? (
        <Alert severity="warning">
          成績已上傳，但無法更新 maimai DX NET
          玩家的連結資料。下次更新時會再試一次。
        </Alert>
      ) : null}
    </Panel>
  )
}

const CandidateMatch = ({
  candidate,
  best,
}: {
  candidate: Candidate | undefined
  best: boolean
}) => {
  if (candidate == null) return <>已連結其他玩家</>
  if (candidate.stored === 0) return <>沒有成績</>
  return (
    <>
      {candidate.status === "match" ? (
        <span className={classes.badge}>{best ? "最符合" : "相符"}</span>
      ) : null}
      <span>
        <strong>
          {countMatches(candidate).toLocaleString()} /{" "}
          {candidate.stored.toLocaleString()}
        </strong>{" "}
        譜面相符
      </span>
    </>
  )
}

/** What to know about the list, if anything. */
const CandidatesHint = ({ candidates }: { candidates: Candidate[] }) => {
  const matchCount = candidates.filter((c) => c.status === "match").length
  if (matchCount > 1) {
    return (
      <p className={classes.muted}>
        有 {matchCount} 個成績單的成績都相符，可能是重複的成績單。
      </p>
    )
  }
  if (candidates.length === 0) {
    return (
      <p className={classes.muted}>
        你的成績單都已經連結到其他 maimai DX NET 玩家。請
        <NewPlayerLink>新增一個成績單</NewPlayerLink>
        後，再重新點一次書籤。
      </p>
    )
  }
  if (pickCandidate(candidates) == null) {
    return (
      <p className={classes.muted}>
        找不到相符的成績單。請自行選擇，或
        <NewPlayerLink>新增一個成績單</NewPlayerLink>
        後，再重新點一次書籤。
      </p>
    )
  }
  return null
}

const Chooser = ({
  prepared,
  onChoose,
}: {
  prepared: Prepared
  onChoose: (playerId: number, showFriendCode: boolean) => void
}) => {
  const { players, candidates } = prepared
  const [selectedPlayerId, setSelectedPlayerId] = useState(() =>
    getDefaultPlayerId(prepared),
  )
  const [showFriendCode, setShowFriendCode] = useState(false)
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId)
  // With a single score sheet that fits, there is nothing to choose.
  const onlyPlayer =
    players.length === 1 &&
    candidates != null &&
    pickCandidate(candidates) != null
      ? players[0]
      : undefined

  const handleUpload = () => {
    if (selectedPlayer == null) return
    const candidate = findCandidate(selectedPlayer.id)
    if (!confirmPlayer(prepared, selectedPlayer, candidate)) return
    onChoose(selectedPlayer.id, showFriendCode)
  }

  const findCandidate = (id: number) =>
    candidates?.find((c) => c.player_id === id)
  // Best match first, like the candidates; linked players go last.
  const rank = (id: number) => {
    const index = candidates?.findIndex((c) => c.player_id === id) ?? 0
    return index < 0 ? Infinity : index
  }
  const collection = createListCollection({
    items: players.toSorted((a, b) => {
      const [rankA, rankB] = [rank(a.id), rank(b.id)]
      return rankA === rankB ? 0 : rankA - rankB
    }),
    itemToValue: (item) => `${item.id}`,
    // Players missing from the candidates are linked to another DX NET player.
    isItemDisabled: (item) =>
      candidates != null && findCandidate(item.id) == null,
  })

  return (
    <Panel
      mode="dialog"
      closable
      actions={
        <>
          <CloseButton>取消</CloseButton>
          <button
            type="button"
            className="primary"
            disabled={selectedPlayer == null}
            onClick={handleUpload}
          >
            上傳成績
          </button>
        </>
      }
    >
      <NetPlayerInfo player={prepared.net.player}>
        {onlyPlayer != null ? `將更新到「${onlyPlayer.nickname}」` : undefined}
      </NetPlayerInfo>
      {onlyPlayer == null ? (
        <Listbox.Root
          value={selectedPlayerId == null ? [] : [`${selectedPlayerId}`]}
          onValueChange={({ value }) =>
            setSelectedPlayerId(
              value[0] == null ? undefined : parseInt(value[0], 10),
            )
          }
          collection={collection}
        >
          <Listbox.Label className={classes["section-title"]}>
            要更新哪個成績單？
          </Listbox.Label>
          {candidates != null ? (
            <p className={classes.muted}>
              第一次更新這個玩家。選擇後，之後都會更新到同一個成績單。
            </p>
          ) : null}
          <Listbox.Content className={classes.players}>
            {collection.items.map((item) => (
              <Listbox.Item
                key={item.id}
                item={item}
                className={classes["player"]}
              >
                <Listbox.ItemText asChild>
                  <div className={classes["player-row"]}>
                    <PlayerItem player={item} />
                    {candidates != null ? (
                      <span className={classes["match"]}>
                        <CandidateMatch
                          candidate={findCandidate(item.id)}
                          best={item.id === candidates[0]?.player_id}
                        />
                      </span>
                    ) : null}
                  </div>
                </Listbox.ItemText>
              </Listbox.Item>
            ))}
          </Listbox.Content>
        </Listbox.Root>
      ) : null}
      {candidates != null ? <CandidatesHint candidates={candidates} /> : null}
      {candidates != null && candidates.length > 0 ? (
        <section className={classes["friend-code"]}>
          <Switch
            checked={showFriendCode}
            onCheckedChange={({ checked }) => setShowFriendCode(checked)}
          >
            在成績單上公開我的好友代碼
          </Switch>
          <p className={classes.muted}>
            任何人都看得到你的好友代碼，也可能用它找到這個成績單。之後可以在「編輯成績單」變更。
          </p>
          {/* The candidates are the players that are not linked yet, so here
              none is: the user has not seen this notice before. */}
          {candidates.length === players.length ? (
            <p className={classes.notice}>
              <IconInformation aria-hidden />
              <span>
                自這次更新起，Otohime 將紀錄您的好友代碼與
                Icon；如果您選擇不公開好友代碼，將以雜湊方式作單向加密
              </span>
            </p>
          ) : null}
        </section>
      ) : null}
    </Panel>
  )
}

const DxIntl = () => {
  const client = useClient()
  const [pageState, setPageState] = useState<PageState>({ name: "loading" })
  const [prepared, setPrepared] = useState<Prepared>()
  const [step, setStep] = useState(0)
  const [playerId, setPlayerId] = useState<number>()

  const startUpload = async (
    prepared: Prepared,
    playerId: number,
    showFriendCode: boolean,
  ): Promise<void> => {
    setPlayerId(playerId)
    setPageState({ name: "sending" })
    try {
      const result = await upload(client, prepared, playerId, {
        showFriendCode,
      })
      setPageState({ name: "done", ...result })
    } catch (e) {
      setPageState(toErrorState(e))
    }
  }

  useEffect(() => {
    prepare(client, setStep)
      .then((result) => {
        setPrepared(result)
        const clearPlayerId = pickClearPlayerId({
          players: result.players,
          boundPlayerId: result.boundPlayerId,
          hasFriendCode: result.net.friendCode != null,
          cardName: result.net.player.card_name,
        })
        setPlayerId(clearPlayerId)
        setPageState({
          name: clearPlayerId != null ? "confirming" : "choosing",
        })
      })
      .catch((e: unknown) => setPageState(toErrorState(e)))
  }, [client])

  const player = prepared?.players.find((p) => p.id === playerId)

  switch (pageState.name) {
    case "loading":
      return (
        <Panel
          mode="card"
          closable
          busy
          actions={<CloseButton>取消</CloseButton>}
        >
          <StepProgress label={STEPS[step]} step={step} />
        </Panel>
      )
    case "confirming":
      return (
        <Panel
          mode="card"
          closable
          actions={
            <>
              <CloseButton>取消</CloseButton>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (prepared != null && playerId != null) {
                    void startUpload(prepared, playerId, false)
                  }
                }}
              >
                上傳成績
              </button>
            </>
          }
        >
          {prepared != null ? (
            <NetPlayerInfo player={prepared.net.player}>
              更新到「{player?.nickname}」
            </NetPlayerInfo>
          ) : null}
          <p role="status">要上傳成績單到 Otohime 嗎？</p>
        </Panel>
      )
    case "sending":
      return (
        <Panel mode="card" closable={false} busy>
          <StepProgress label="上傳成績單" />
        </Panel>
      )
    case "done":
      return (
        <Done
          nickname={player?.nickname ?? ""}
          isFirstTime={
            prepared?.candidates != null || player?.dx_intl_record == null
          }
          linkRefreshFailed={pageState.linkRefreshFailed}
        />
      )
    case "error":
      return (
        <Panel
          mode={pageState.needsAttention ? "dialog" : "card"}
          closable
          actions={<CloseButton>關閉</CloseButton>}
        >
          <Alert severity="error">{pageState.message}</Alert>
        </Panel>
      )
    case "choosing":
      if (prepared == null || prepared.players.length === 0) {
        return (
          <Panel
            mode="dialog"
            closable
            actions={<CloseButton>關閉</CloseButton>}
          >
            <Alert severity="warning">
              你還沒有成績單。請到
              <a target="_blank" href={`https://${host}/`} rel="noreferrer">
                Otohime 首頁
              </a>
              建立成績單，再重新點一次書籤。
            </Alert>
          </Panel>
        )
      }
      return (
        <Chooser
          prepared={prepared}
          onChoose={(id, showFriendCode) =>
            void startUpload(prepared, id, showFriendCode)
          }
        />
      )
  }
}

export default DxIntl
