import { Field } from "@ark-ui/react/field"
import { RadioGroup } from "@ark-ui/react/radio-group"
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
}) => (
  <Field.Root className={classes.field} invalid={error != null}>
    <Field.Label>暱稱（作為網址的一部分）</Field.Label>
    <Field.Input
      name="nickname"
      pattern="^[0-9a-z\-_]{2,20}$"
      required
      defaultValue={defaultValue}
    />
    <Field.ErrorText>{error}</Field.ErrorText>
  </Field.Root>
)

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
  </>
)

export const RecordedDataNotes = () => (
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
)
