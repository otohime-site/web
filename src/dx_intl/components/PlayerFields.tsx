import { Field } from "@ark-ui/react/field"
import { RadioGroup } from "@ark-ui/react/radio-group"
import { useState } from "react"
import IconLock from "~icons/mdi/lock"
import IconPublic from "~icons/mdi/public"

import { RadioGroupItem } from "../../common/components/ui/RadioGroupItem"

import classes from "../pages/PlayerForm.module.css"

/** The message for a player that could not be saved. */
export const getNicknameError = (error: { message: string }): string =>
  error.message.includes("Unique") ? "暱稱已被使用。" : "發生不明錯誤，請重試。"

export const NicknameField = ({
  defaultValue = "",
  error,
}: {
  defaultValue?: string
  error?: string
}) => {
  const [changed, setChanged] = useState(false)
  return (
    <Field.Root className={classes.field} invalid={error != null}>
      <Field.Label>暱稱（會出現在成績單網址中）</Field.Label>
      <Field.Input
        name="nickname"
        autoCapitalize="none"
        spellCheck={false}
        pattern="^[0-9a-z\-_]{2,20}$"
        required
        defaultValue={defaultValue}
        onChange={(event) =>
          setChanged(event.currentTarget.value !== defaultValue)
        }
      />
      <Field.HelperText>
        2 到 20 個字元，只能使用小寫英文字母、數字、連字號（-）或底線（_）。
        {defaultValue && changed ? (
          <span className={classes["change-notice"]} role="status">
            變更暱稱也會變更成績單網址。
          </span>
        ) : null}
      </Field.HelperText>
      <Field.ErrorText>{error}</Field.ErrorText>
    </Field.Root>
  )
}

export const PrivacyField = ({
  isPrivate,
  onChange,
}: {
  isPrivate: boolean
  onChange: (isPrivate: boolean) => void
}) => (
  <>
    <div className={classes["section-label"]}>隱私設定</div>
    <RadioGroup.Root
      aria-label="隱私設定"
      orientation="horizontal"
      name="private"
      value={isPrivate ? "private" : "public"}
      onValueChange={({ value }) => onChange(value === "private")}
      className={classes["radio-group"]}
    >
      <RadioGroupItem value="public" asChild>
        <div>
          <strong className={classes["option-title"]}>
            <IconPublic /> 公開
          </strong>
          <p>
            任何人都能透過<span>網址或搜尋查看</span>
          </p>
          <p>列入全站統計</p>
        </div>
      </RadioGroupItem>
      <RadioGroupItem value="private" asChild>
        <div>
          <strong className={classes["option-title"]}>
            <IconLock />
            私人
          </strong>
          <p>
            僅限本人<span>登入後查看</span>
          </p>
          <p>
            不列入<span>統計與排行榜</span>
          </p>
        </div>
      </RadioGroupItem>
    </RadioGroup.Root>
  </>
)

const DATA_POLICY_URL = "https://littlebtc.gitbook.io/otohime-docs/data-policy"

export const RecordedDataLink = () => (
  <div className={classes.notes}>
    <a href={DATA_POLICY_URL} target="_blank" rel="noopener noreferrer">
      Otohime 會記錄哪些資料？
    </a>
  </div>
)

export const RecordedDataNotes = () => (
  <div className={classes.notes}>
    <h3>Otohime 會記錄哪些資料？</h3>
    <dl>
      <dt>好友代碼</dt>
      <dd>用來辨識玩家。若不公開好友代碼，只儲存雜湊值。</dd>
      <dt>玩家資料</dt>
      <dd>卡名、稱號、Rating、段位、對戰階級與 Icon 等。</dd>
      <dt>譜面成績</dt>
      <dd>各譜面的達成率、DX 分數、Combo Flag 與 Sync Flag 等。</dd>
      <dt>歷史紀錄</dt>
      <dd>
        你可以查看每次上傳的成績。
        <br />
        我們<strong>不會儲存</strong>近期逐次的遊玩紀錄。
      </dd>
    </dl>
    <a href={DATA_POLICY_URL} target="_blank" rel="noopener noreferrer">
      隱私權與資料使用政策
    </a>
  </div>
)
