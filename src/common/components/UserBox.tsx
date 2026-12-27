import { Popover } from "@ark-ui/react/popover"
import { signOut } from "firebase/auth"
import { navigate } from "wouter/use-browser-location"

import { firebaseAuth, prepareSignIn, useUser } from "../contexts"
import { isMobile } from "../utils/browser"
import LoginButton from "./LoginButton"
import { Alert } from "./ui/Alert"
import { Avatar } from "./ui/Avatar"
import { Menu } from "./ui/Menu"

import classes from "./UserBox.module.css"

const handleLogout = async (): Promise<void> => {
  try {
    await signOut(firebaseAuth)
    // eslint-disable-next-line typescript/no-explicit-any
  } catch (e: any) {
    // Since @firebase/auth 1.13.12, signOut rejects (auth/internal-error)
    // when IndexedDB is blocked, e.g. by another tab, instead of appearing
    // to succeed.
    alert(`登出失敗，請關閉其他分頁後再試一次。原因：${e.code}`)
  }
}

const UserBoxComponent = () => {
  const { user, pending } = useUser()

  if (pending) {
    // Keep the slot so the header does not jump once the state resolves.
    return <div className={classes["user-box"]} />
  }
  if (user !== null) {
    // Facebook login is long gone but accounts linked back then still carry
    // its provider entry, whose profile data can be stale/empty, so it is
    // skipped. providerData is ordered oldest-first, so the last non-FB entry
    // is the latest usable profile; fall back to the aggregated top-level
    // fields.
    const profile =
      user.providerData
        .toReversed()
        .find((pd) => pd.providerId !== "facebook.com") ?? user
    return (
      <div className={classes["user-box"]}>
        <Menu
          trigger={
            <Avatar
              src={profile.photoURL ?? undefined}
              name={profile.displayName ?? undefined}
            />
          }
          items={[
            {
              value: "settings",
              label: "設定",
              onSelect: () => {
                navigate("/settings")
              },
            },
            { value: "signout", label: "登出", onSelect: handleLogout },
          ]}
        />
      </div>
    )
  }
  return (
    <Popover.Root
      onOpenChange={(details) => {
        // Opening the popover signals intent: load the sign-in iframe now so
        // the popup opens on the first click. Redirect sign-in needs no iframe.
        if (details.open && !isMobile) {
          prepareSignIn()
        }
      }}
    >
      <Popover.Trigger>登入</Popover.Trigger>
      <Popover.Positioner>
        <Popover.Content className={classes["popover"]}>
          <p>
            <LoginButton />
          </p>
          {/* For visitors who last signed in back when Facebook login still
              existed. */}
          <Alert severity="warning">
            <p>Facebook 登入已於 7/15 停止運作。</p>
            <p>
              如果您還沒重新綁定，您可以登入後透過既有的 Bookmarklet
              連結進行成績單帳號轉移。
            </p>
            <p>
              請參考{" "}
              <a
                href="https://littlebtc.gitbook.io/otohime-docs/data-policy"
                target="_blank"
                rel="noopener noreferrer"
              >
                隱私權與資料使用政策
              </a>
              了解個人資料的取回、刪除等詳情。
            </p>
          </Alert>
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  )
}

export default UserBoxComponent
