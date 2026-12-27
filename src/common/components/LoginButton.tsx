import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth"
import IconGoogle from "~icons/mdi/google"

import { firebaseAuth, prepareSignIn } from "../contexts"
import { isMobile } from "../utils/browser"

const googleProvider = new GoogleAuthProvider()

const performLogin = async (provider: GoogleAuthProvider) => {
  try {
    // Mobile browsers (in-app ones especially) block popups, so they take
    // the full-page redirect. Desktop keeps the popup and stays on the page.
    if (isMobile) {
      await signInWithRedirect(firebaseAuth, provider)
    } else {
      await signInWithPopup(firebaseAuth, provider)
    }
    // eslint-disable-next-line typescript/no-explicit-any
  } catch (e: any) {
    if (e.code === "auth/popup-blocked") {
      alert("彈出視窗被瀏覽器阻擋。請試著重點一次「登入」。")
    } else {
      alert(`登入失敗，請再試一次。原因：${e.code}`)
    }
  }
}

// Load the sign-in iframe before the click, so the popup opens on the first
// one. Redirect sign-in needs no iframe.
const prepare = isMobile ? undefined : prepareSignIn

const LoginButton = () => (
  <button
    type="button"
    className="primary"
    onPointerEnter={prepare}
    onFocus={prepare}
    onClick={async () => await performLogin(googleProvider)}
  >
    <IconGoogle /> 以 Google 帳號登入
  </button>
)

export default LoginButton
