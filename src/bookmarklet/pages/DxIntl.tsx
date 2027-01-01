import {
  parsePlayer,
  parseScores,
  type ChartWithScore,
  type Player,
} from "@otohime-site/parser/dx_intl"
import { type PropsWithChildren, useEffect, useState } from "react"
import { useClient, type Client } from "urql"
import IconNext from "~icons/mdi/chevron-right"
import IconLink from "~icons/mdi/link-variant"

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
  chooseDestination,
  orderCandidates,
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
const STEP_LINK = "查詢好友代碼的連結狀態"
const PLAYER_STEPS = [STEP_PLAYER, STEP_LINK]
const STEPS = [
  ...PLAYER_STEPS,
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
    onStep(PLAYER_STEPS.length + difficulty)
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

interface Progress {
  step: number
  label: string
  showLinkNotice?: boolean
}

const prepare = async (
  client: Client,
  onStep: (progress: Progress) => void,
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
    onStep({ step: STEPS.indexOf(STEP_LINK), label: STEP_LINK })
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

  const showLinkNotice = friendCode != null && boundPlayerId == null
  const sheets = playersResult.data.dx_intl_players
  if (showLinkNotice && sheets.every((p) => p.friend_code_bound === true)) {
    return { net, players, scores: [], candidates: [] }
  }
  const scores = await fetchNetScores((step) =>
    onStep({ step, label: STEPS[step], showLinkNotice }),
  )
  if (!showLinkNotice) {
    return { net, players, boundPlayerId, scores }
  }

  // Even a blank sheet could already be linked. Ask for eligible sheets
  // without sending any scores when there is no record to compare.
  const compare = players.some(
    (player, index) =>
      sheets[index].friend_code_bound !== true && player.dx_intl_record != null,
  )
  onStep({
    step: STEPS.indexOf(STEP_COMPARE),
    label: compare ? STEP_COMPARE : "確認可連結的成績單",
    showLinkNotice,
  })
  const ranked = await client
    .query(
      rankCandidates,
      {
        // The input type has no other fields.
        scores: (compare ? scores : []).map(
          ({ song_id, deluxe, difficulty, score }) => ({
            song_id,
            deluxe,
            difficulty,
            score,
          }),
        ),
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
    candidates: orderCandidates(ranked.data.dxIntlRankCandidates),
  }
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
  | { name: "loading" | "sending" }
  | { name: "choosing"; prepared: Prepared }
  | { name: "confirming"; prepared: Prepared; player: OtohimePlayer }
  | {
      name: "review"
      prepared: Prepared
      player: OtohimePlayer
      canGoBack: boolean
    }
  | {
      name: "done"
      player: OtohimePlayer
      newlyLinked: boolean
      linkRefreshFailed: boolean
    }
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
  newlyLinked,
  isFirstUpload,
  linkRefreshFailed,
}: {
  nickname: string
  /** The first upload is worth a look, so the card stays. */
  isFirstUpload: boolean
  newlyLinked: boolean
  linkRefreshFailed: boolean
}) => {
  const staysOpen = isFirstUpload || newlyLinked || linkRefreshFailed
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
      <p role="status">
        上傳完成！
        {newlyLinked
          ? `已連結「${nickname}」，下次使用書籤就能直接更新這張成績單。`
          : `「${nickname}」已更新。`}
      </p>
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
  if (candidate.stored === 0) {
    return best ? <span className={classes.badge}>建議使用</span> : null
  }
  return (
    <>
      {candidate.status === "match" ? (
        <span className={classes.badge}>{best ? "最符合" : "相符"}</span>
      ) : candidate.status === "no_match" ? (
        <span className={classes.badge} data-status="no_match">
          不相符
        </span>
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
  if (!candidates.some((c) => c.stored === 0) && matchCount === 0) {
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
  onChoose: (player: OtohimePlayer) => void
}) => {
  const { players, candidates } = prepared
  const suggested = candidates && pickCandidate(candidates)
  // Keep unavailable sheets visible after the eligible ones.
  const rank = (id: number) => {
    const index = candidates?.findIndex((c) => c.player_id === id) ?? -1
    return index < 0 ? players.length : index
  }
  return (
    <Panel
      title="選擇成績單"
      mode="dialog"
      closable
      actions={<CloseButton>取消</CloseButton>}
    >
      <NetPlayerInfo player={prepared.net.player} />
      {candidates != null && candidates.length > 0 ? (
        <p>連結後，這位玩家每次使用書籤都會更新你選的成績單。</p>
      ) : null}
      <div className={classes.players}>
        {players
          .toSorted((a, b) => rank(a.id) - rank(b.id))
          .map((item) => {
            const candidate = candidates?.find((c) => c.player_id === item.id)
            const disabled = candidates != null && candidate == null
            return (
              <button
                key={item.id}
                type="button"
                className={classes["player-row"]}
                disabled={disabled}
                onClick={() => onChoose(item)}
              >
                <PlayerItem player={item} />
                {candidates != null ? (
                  <span className={classes.match}>
                    <CandidateMatch
                      candidate={candidate}
                      best={candidate != null && candidate === suggested}
                    />
                  </span>
                ) : null}
                {!disabled ? <IconNext aria-hidden /> : null}
              </button>
            )
          })}
      </div>
      {candidates != null ? <CandidatesHint candidates={candidates} /> : null}
    </Panel>
  )
}

const Review = ({
  prepared: { net, candidates },
  player,
  onBack,
  onUpload,
}: {
  prepared: Prepared
  player: OtohimePlayer
  onBack?: () => void
  onUpload: (showFriendCode: boolean) => void
}) => {
  const [showFriendCode, setShowFriendCode] = useState(false)
  const candidate = candidates?.find((c) => c.player_id === player.id)
  const mismatch = candidate?.status === "no_match"
  const differentName =
    candidate?.status !== "match" &&
    candidate?.stored !== 0 &&
    player.dx_intl_record != null &&
    player.dx_intl_record.card_name !== net.player.card_name
  return (
    <Panel
      title={candidate ? "確認連結成績單" : "確認上傳成績"}
      mode="dialog"
      closable
      actions={
        <>
          {onBack ? (
            <button type="button" onClick={onBack}>
              重新選擇
            </button>
          ) : (
            <CloseButton>取消</CloseButton>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => onUpload(showFriendCode)}
          >
            {candidate ? "連結並上傳" : "上傳成績"}
          </button>
        </>
      }
    >
      <NetPlayerInfo player={net.player}>
        更新到「<strong>{player.nickname}</strong>」
      </NetPlayerInfo>
      {mismatch || differentName ? (
        <Alert severity="warning">
          {mismatch ? "成績比對結果不符" : "玩家卡名不同"}
          ，這張成績單可能屬於其他玩家。上傳可能會覆蓋原有成績。
        </Alert>
      ) : null}
      {candidate ? (
        <>
          <p>連結後，書籤會自動找到這張成績單。</p>
          <p className={classes.disclosure}>
            Otohime 會從這次連結起保存好友代碼的雜湊值，並在上傳時記錄玩家圖示。
          </p>
          <section className={classes["friend-code"]}>
            <Switch
              checked={showFriendCode}
              onCheckedChange={({ checked }) => setShowFriendCode(checked)}
            >
              在成績單上公開我的好友代碼
            </Switch>
            <p className={classes.muted}>
              {player.private
                ? "開啟後會另存完整代碼。成績單設為私人時，好友代碼也會隱藏。若日後公開成績單，代碼也會一併公開。"
                : "開啟後會另存完整代碼，任何人都能查看並用它搜尋這張成績單。"}
              之後可在「編輯成績單」變更。
            </p>
          </section>
        </>
      ) : (
        <p>無法取得好友代碼，這次上傳不會連結成績單。</p>
      )}
    </Panel>
  )
}

const DxIntl = () => {
  const client = useClient()
  const [pageState, setPageState] = useState<PageState>({ name: "loading" })
  const [progress, setProgress] = useState<Progress>({
    step: 0,
    label: STEP_PLAYER,
  })

  const startUpload = async (
    prepared: Prepared,
    player: OtohimePlayer,
    showFriendCode: boolean,
  ): Promise<void> => {
    setPageState({ name: "sending" })
    try {
      const result = await upload(client, prepared, player.id, {
        showFriendCode,
      })
      setPageState({
        name: "done",
        player,
        newlyLinked: prepared.candidates != null,
        ...result,
      })
    } catch (e) {
      setPageState(toErrorState(e))
    }
  }

  useEffect(() => {
    prepare(client, setProgress)
      .then((result) => {
        const destination = chooseDestination({
          players: result.players,
          boundPlayerId: result.boundPlayerId,
          hasFriendCode: result.net.friendCode != null,
          cardName: result.net.player.card_name,
          candidates: result.candidates,
        })
        if (destination.name === "choosing") {
          setPageState({ name: "choosing", prepared: result })
          return
        }
        const player = result.players.find((p) => p.id === destination.playerId)
        if (!player) throw new UserError(ERROR_CONFLICT)
        if (destination.name === "confirming") {
          setPageState({ name: "confirming", prepared: result, player })
        } else {
          setPageState({
            name: "review",
            prepared: result,
            player,
            canGoBack: false,
          })
        }
      })
      .catch((e: unknown) => setPageState(toErrorState(e)))
  }, [client])

  switch (pageState.name) {
    case "loading":
      return (
        <Panel
          mode="card"
          closable
          busy
          actions={<CloseButton>取消</CloseButton>}
        >
          <StepProgress step={progress.step} label={progress.label} />
          {progress.showLinkNotice ? (
            <div className={classes["link-notice"]} role="note">
              <IconLink aria-hidden />
              <div>
                <strong>用好友代碼連結成績單</strong>
                <p>連結後，下次就能直接更新。</p>
                <p>好友代碼預設不公開。</p>
              </div>
            </div>
          ) : null}
        </Panel>
      )
    case "confirming": {
      const { prepared, player } = pageState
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
                onClick={() => void startUpload(prepared, player, false)}
              >
                上傳成績
              </button>
            </>
          }
        >
          <NetPlayerInfo player={prepared.net.player}>
            更新到「{player.nickname}」
          </NetPlayerInfo>
          <p role="status">要上傳成績單到 Otohime 嗎？</p>
        </Panel>
      )
    }
    case "review": {
      const { prepared, player, canGoBack } = pageState
      return (
        <Review
          prepared={prepared}
          player={player}
          onBack={
            canGoBack
              ? () => setPageState({ name: "choosing", prepared })
              : undefined
          }
          onUpload={(show) => void startUpload(prepared, player, show)}
        />
      )
    }
    case "sending":
      return (
        <Panel mode="card" closable={false} busy>
          <StepProgress label="上傳成績單" />
        </Panel>
      )
    case "done":
      return (
        <Done
          nickname={pageState.player.nickname}
          isFirstUpload={pageState.player.dx_intl_record == null}
          newlyLinked={pageState.newlyLinked}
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
    case "choosing": {
      const { prepared } = pageState
      if (prepared.players.length === 0) {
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
          onChoose={(player) =>
            setPageState({ name: "review", prepared, player, canGoBack: true })
          }
        />
      )
    }
  }
}

export default DxIntl
