import { SegmentGroup } from "@ark-ui/react/segment-group"
import * as Plot from "@observablehq/plot"
import clsx from "clsx"
import { useState } from "react"
import { useQuery } from "urql"
import { Link, Params, Redirect } from "wouter"
import { navigate } from "wouter/use-browser-location"
import IconUpdate from "~icons/mdi/update"

import { ObservablePlot } from "../../common/components/ObservablePlot"
import { PageMeta } from "../../common/components/PageMeta"
import { QueryResult } from "../../common/components/QueryResult"
import { SegmentGroupItem } from "../../common/components/ui/SegmentGroupItem"
import { graphql } from "../../graphql"
import ScoreBands, { type ScoreBandBucket } from "../components/ScoreBands"
import { flatSongsResult, getCoverUrl } from "../models/aggregation"
import {
  type Difficulty,
  categories,
  difficulties,
  difficultyShortNames,
  versions,
} from "../models/constants"
import { dxIntlSongsDocument } from "../models/queries"

import tableClasses from "../components/PlayerScoreTable.module.css"
import statsClasses from "./Stats.module.css"
import classes from "./StatsSong.module.css"

const dxIntlScoresHistogramDocument = graphql(`
  query dxIntlScoresHistogram($songId: String!) {
    dx_intl_scores_histogram(
      where: { song_id: { _eq: $songId } }
      order_by: [{ deluxe: asc }, { difficulty: asc }, { score_bucket: asc }]
    ) {
      deluxe
      difficulty
      score_bucket
      count
    }
  }
`)

const dxIntlScorePerRatingGroupDocument = graphql(`
  query dxIntlScorePerRatingGroup($songId: String!) {
    dx_intl_score_per_rating_group(
      where: { song_id: { _eq: $songId } }
      order_by: [{ deluxe: asc }, { difficulty: asc }, { rating_target: asc }]
    ) {
      deluxe
      difficulty
      rating_target
      count
      average_score
      p10
      p25
      p50
      p75
      p90
    }
  }
`)

const difficultyColors = ["#43a047", "#f9a825", "#e53935", "#8e24aa", "#b388ff"]

// The chart the score bands open on: MASTER, where most play is.
const defaultBandDifficulty = 3

const fineScoreBins = Array.from({ length: 43 }, (_, index) => 80 + index * 0.5)

const StatsSong = ({ params }: { params: Params }) => {
  const songId = params.songId ?? ""
  const { variant } = params
  const deluxe = variant === "dx"
  const [songsResult] = useQuery({
    query: dxIntlSongsDocument,
  })
  const songEntries = flatSongsResult(songsResult.data).filter((entry) =>
    entry.song_id.startsWith(songId),
  )
  const song = (songsResult.data?.dx_intl_songs || []).filter((song) =>
    song.id.startsWith(songId),
  )[0]
  const [histogramResult] = useQuery({
    query: dxIntlScoresHistogramDocument,
    variables: { songId: song?.id ?? "" },
    pause: song == null,
  })
  const [ratingGroupResult] = useQuery({
    query: dxIntlScorePerRatingGroupDocument,
    variables: { songId: song?.id ?? "" },
    pause: song == null,
  })
  const scoreHistogram = histogramResult.data?.dx_intl_scores_histogram ?? []
  const ratingGroupStats =
    ratingGroupResult.data?.dx_intl_score_per_rating_group ?? []
  const variants = [false, true].map((isDeluxe) =>
    songEntries.some((entry) => entry.deluxe === isDeluxe),
  )
  const variantValid =
    (variant === "std" && variants[0]) || (variant === "dx" && variants[1])
  const variantEntries = songEntries.filter((entry) => entry.deluxe === deluxe)
  // Version and availability belong to the variant, not the song.
  const variantVersion = variantEntries[0]?.version
  const variantInactive = variantEntries.length > 0 && !variantEntries[0].active
  const bandDifficulties = variantEntries.flatMap((entry) => {
    const buckets = ratingGroupStats.flatMap<ScoreBandBucket>((stat) =>
      stat.deluxe === entry.deluxe &&
      stat.difficulty === entry.difficulty &&
      stat.rating_target != null &&
      stat.count != null &&
      stat.count > 0 &&
      stat.average_score != null &&
      stat.p10 != null &&
      stat.p25 != null &&
      stat.p50 != null &&
      stat.p75 != null &&
      stat.p90 != null
        ? [
            {
              rating: stat.rating_target,
              count: Number(stat.count),
              mean: Number(stat.average_score),
              p10: Number(stat.p10),
              p25: Number(stat.p25),
              p50: Number(stat.p50),
              p75: Number(stat.p75),
              p90: Number(stat.p90),
            },
          ]
        : [],
    )
    return buckets.length > 0 ? [{ entry, buckets }] : []
  })
  const [selectedBandDifficulty, setSelectedBandDifficulty] = useState<
    number | null
  >(null)
  const activeBand =
    bandDifficulties.find(
      ({ entry }) => entry.difficulty === selectedBandDifficulty,
    ) ??
    bandDifficulties.find(
      ({ entry }) => entry.difficulty === defaultBandDifficulty,
    ) ??
    bandDifficulties[bandDifficulties.length - 1]
  const activeBandTotal =
    activeBand?.buckets.reduce((sum, bucket) => sum + bucket.count, 0) ?? 0
  const scoreDistributionDifficulties = variantEntries.map(
    (entry) =>
      `${difficulties[entry.difficulty]} ${entry.internal_lv?.toFixed(1) ?? entry.level}`,
  )
  const fineScoreDistribution = variantEntries.flatMap((entry, entryIndex) => {
    const histogram = scoreHistogram.filter(
      (stat) => stat.deluxe === deluxe && stat.difficulty === entry.difficulty,
    )
    if (histogram.length === 0) return []

    const difficulty = scoreDistributionDifficulties[entryIndex]
    const total = histogram.reduce((sum, stat) => sum + (stat.count ?? 0), 0)
    if (total === 0) return []

    const difficultyLabel = `${difficulty} (${total.toLocaleString()} 人)`
    const countByScore = new Map(
      histogram.flatMap((stat) =>
        stat.score_bucket == null
          ? []
          : [[Number(stat.score_bucket), stat.count ?? 0] as const],
      ),
    )

    return fineScoreBins.map((score) => {
      const count = countByScore.get(score) ?? 0
      return {
        count,
        difficulty,
        difficultyLabel,
        score,
        share: count / total,
      }
    })
  })
  const fineScoreDistributionLabels = [
    ...new Set(fineScoreDistribution.map((point) => point.difficultyLabel)),
  ]
  const fineScoreMaximumShare = Math.max(
    0.01,
    ...fineScoreDistribution.map((point) => point.share),
  )
  if (song != null && songEntries.length > 0 && !variantValid) {
    return (
      <Redirect
        to={`~/dxi/s/${songId}/${variants[0] ? "std" : "dx"}`}
        replace
      />
    )
  }
  return (
    <>
      <PageMeta
        canonicalPath={`/dxi/s/${encodeURIComponent(songId)}/${deluxe ? "dx" : "std"}`}
        description={`查看 ${song?.title ?? songId}${song ? `（${song.artist}）` : ""} 的 ${deluxe ? "DELUXE" : "STANDARD"} 譜面達成率分布、SSS、FC、AP 比例與各 Rating 玩家平均成績。`}
        title={`${song?.title ?? songId}（${deluxe ? "DELUXE" : "STANDARD"}）- maimai DX 樂曲統計 - Otohime`}
        noIndex={
          songsResult.error != null ||
          (!songsResult.fetching && songsResult.data != null && song == null)
        }
      />
      <QueryResult result={songsResult}>
        {song != null ? (
          <>
            <section className={clsx("card", classes.hero)}>
              <img
                className={classes.cover}
                src={getCoverUrl(song.id)}
                alt=""
              />
              <div className={classes.info}>
                <h4 className={classes.title}>{song.title}</h4>
                <p className={classes.artist}>{song.artist}</p>
                <dl className={classes.meta}>
                  <div>
                    <dt>分類</dt>
                    <dd>
                      <Link href={`~/dxi/s?folder=category-${song.category}`}>
                        {categories[song.category]}
                      </Link>
                    </dd>
                  </div>
                  {variantVersion != null ? (
                    <div>
                      <dt>版本</dt>
                      <dd>
                        <Link href={`~/dxi/s?folder=version-${variantVersion}`}>
                          {versions[variantVersion]}
                        </Link>
                      </dd>
                    </div>
                  ) : null}
                  {variantInactive ? (
                    <div>
                      <dd className={classes.deleted}>已刪除</dd>
                    </div>
                  ) : null}
                </dl>
                <SegmentGroup.Root
                  className={classes.variants}
                  value={deluxe ? "dx" : "std"}
                  onValueChange={({ value }) => {
                    navigate(`/dxi/s/${songId}/${value}`)
                  }}
                >
                  {variants[0] ? (
                    <SegmentGroupItem value="std">STANDARD</SegmentGroupItem>
                  ) : null}
                  {variants[1] ? (
                    <SegmentGroupItem value="dx">DELUXE</SegmentGroupItem>
                  ) : null}
                </SegmentGroup.Root>
              </div>
            </section>
            <p className={statsClasses["source-note"]}>
              <IconUpdate aria-hidden="true" />
              <span>
                以下統計來自所有<strong>登錄且公開</strong>的成績單，每
                <strong>十分鐘</strong>更新。
              </span>
            </p>
            <section
              className={clsx(
                "card",
                statsClasses.section,
                classes["chart-stats"],
              )}
            >
              <div className={statsClasses["section-header"]}>
                <h4>譜面統計</h4>
                <p>遊玩人數與達成 SSS、FC、AP 的比例。</p>
              </div>
              <table>
                <thead>
                  <tr>
                    <th scope="col">難度</th>
                    <th scope="col">Play</th>
                    <th scope="col">SSS</th>
                    <th scope="col">FC</th>
                    <th scope="col">AP</th>
                  </tr>
                </thead>
                <tbody>
                  {variantEntries.map((entry) => (
                    <tr key={entry.difficulty}>
                      <th
                        scope="row"
                        className={
                          tableClasses[
                            `difficulty-${entry.difficulty as Difficulty}`
                          ]
                        }
                      >
                        {difficultyShortNames[entry.difficulty]}{" "}
                        {entry.internal_lv
                          ? entry.internal_lv.toFixed(1)
                          : entry.level}
                      </th>
                      <td>{entry.play ?? 0}</td>
                      <td>{((entry.sss_rate ?? 0) * 100).toFixed(1)}%</td>
                      <td>{((entry.fc_rate ?? 0) * 100).toFixed(1)}%</td>
                      <td>{((entry.ap_rate ?? 0) * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className={clsx("card", statsClasses.section)}>
              <div className={statsClasses["section-header"]}>
                <h4>Rating 別成績</h4>
                <p>
                  {activeBand != null
                    ? `${activeBand.buckets.length} 個 Rating 區間 · 共 ${activeBandTotal.toLocaleString()} 筆成績`
                    : "各 Rating 區間（±125）玩家在這張譜面的達成率。"}
                </p>
              </div>
              <QueryResult result={ratingGroupResult}>
                {activeBand != null ? (
                  <>
                    {bandDifficulties.length > 1 ? (
                      <SegmentGroup.Root
                        className={classes["band-difficulties"]}
                        value={`${activeBand.entry.difficulty}`}
                        onValueChange={({ value }) => {
                          if (value) {
                            setSelectedBandDifficulty(parseInt(value, 10))
                          }
                        }}
                      >
                        {bandDifficulties.map(({ entry }) => (
                          <SegmentGroupItem
                            key={entry.difficulty}
                            value={`${entry.difficulty}`}
                          >
                            {difficultyShortNames[entry.difficulty]}{" "}
                            {entry.internal_lv
                              ? entry.internal_lv.toFixed(1)
                              : entry.level}
                          </SegmentGroupItem>
                        ))}
                      </SegmentGroup.Root>
                    ) : null}
                    <ScoreBands buckets={activeBand.buckets} />
                  </>
                ) : (
                  <p className={classes.empty}>
                    目前沒有足夠的 Rating 別成績資料。
                  </p>
                )}
              </QueryResult>
            </section>
            <section className={clsx("card", statsClasses.section)}>
              <div className={statsClasses["section-header"]}>
                <h4>每 0.5% 達成率分布</h4>
                <p>顯示 80.0–101.0% 間的實際公開成績分布。</p>
              </div>
              <QueryResult result={histogramResult}>
                {fineScoreDistribution.length > 0 ? (
                  <ObservablePlot
                    ariaLabel="各難度每 0.5% 達成率分布圖"
                    className={classes["fine-distribution-chart"]}
                    options={(width) => ({
                      color: {
                        domain: scoreDistributionDifficulties,
                        range: variantEntries.map(
                          (entry) =>
                            difficultyColors[entry.difficulty] ?? "#607d8b",
                        ),
                      },
                      fy: {
                        domain: fineScoreDistributionLabels,
                        label: null,
                        padding: 0.16,
                      },
                      height: Math.max(
                        360,
                        fineScoreDistributionLabels.length * 88 + 56,
                      ),
                      marginLeft: width < 600 ? 132 : 156,
                      x: {
                        domain: [80, 101],
                        grid: true,
                        label: "達成率",
                        nice: false,
                        tickFormat: (value) => `${Number(value).toFixed(0)}%`,
                        ticks:
                          width < 600
                            ? [80, 90, 97, 100, 101]
                            : [80, 90, 94, 97, 98, 99, 100, 101],
                      },
                      y: {
                        axis: null,
                        domain: [0, fineScoreMaximumShare * 1.08],
                        nice: false,
                      },
                      marks: [
                        Plot.areaY(fineScoreDistribution, {
                          x: "score",
                          y: "share",
                          fy: "difficultyLabel",
                          fill: "difficulty",
                          fillOpacity: 0.24,
                          curve: "catmull-rom",
                        }),
                        Plot.lineY(fineScoreDistribution, {
                          x: "score",
                          y: "share",
                          fy: "difficultyLabel",
                          z: "difficulty",
                          stroke: "difficulty",
                          strokeWidth: 2,
                          curve: "catmull-rom",
                          title: (point) =>
                            `${point.difficulty}\n${point.score.toFixed(1)}%: ${point.count.toLocaleString()} 人 (${(point.share * 100).toFixed(1)}%)`,
                          tip: "x",
                        }),
                        Plot.frame({ strokeOpacity: 0.18 }),
                      ],
                    })}
                  />
                ) : (
                  <p className={classes.empty}>
                    目前沒有足夠的每 0.5% 成績資料。
                  </p>
                )}
              </QueryResult>
            </section>
          </>
        ) : null}
      </QueryResult>
    </>
  )
}

export default StatsSong
