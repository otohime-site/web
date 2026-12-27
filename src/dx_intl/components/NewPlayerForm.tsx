import { type FormEvent, useState } from "react"
import { useMutation } from "urql"

import { insertDxIntlPlayer } from "../pages/PlayerForm.graphql"
import {
  getNicknameError,
  NicknameField,
  PrivacyField,
  RecordedDataNotes,
} from "./PlayerFields"

import classes from "../pages/PlayerForm.module.css"

/** Creates a player right on the page. PlayerForm does so in a dialog. */
const NewPlayerForm = ({ onCreated }: { onCreated: () => void }) => {
  const [insertResult, insertPlayer] = useMutation(insertDxIntlPlayer)
  const [isPrivate, setIsPrivate] = useState(false)

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault()
    const nickname = new FormData(event.currentTarget).get("nickname") as string
    const { error } = await insertPlayer({ nickname, private: isPrivate })
    if (error == null) onCreated()
  }

  return (
    <form className={classes.form} onSubmit={handleSubmit}>
      <NicknameField
        error={
          insertResult.error != null
            ? getNicknameError(insertResult.error)
            : undefined
        }
      />
      <PrivacyField isPrivate={isPrivate} onChange={setIsPrivate} />
      <RecordedDataNotes />
      <div className={classes.actions}>
        <button
          type="submit"
          className="primary"
          disabled={insertResult.fetching}
        >
          建立成績單
        </button>
      </div>
    </form>
  )
}

export default NewPlayerForm
