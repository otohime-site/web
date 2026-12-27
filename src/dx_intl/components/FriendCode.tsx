import { useEffect, useState } from "react"
import IconCheck from "~icons/mdi/check"
import IconCopy from "~icons/mdi/content-copy"

import classes from "./FriendCode.module.css"

/** The friend code the owner chose to show. Nothing has verified it. */
const FriendCode = ({ friendCode }: { friendCode: string }) => {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(friendCode)
      setCopied(true)
    } catch {
      alert("無法複製到剪貼簿。")
    }
  }

  return (
    <div className={classes["friend-code"]}>
      <span>好友代碼</span>
      <span className={classes.code}>{friendCode}</span>
      <button
        type="button"
        aria-label={copied ? "已複製好友代碼" : "複製好友代碼"}
        title="複製好友代碼"
        onClick={copy}
      >
        {copied ? <IconCheck /> : <IconCopy />}
      </button>
    </div>
  )
}

export default FriendCode
