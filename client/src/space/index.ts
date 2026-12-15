// Portable host layer for the client.
//
// The Muse (말랑이) artifact runtime ships these helpers as `@hatch/space-sdk`,
// a package that only exists inside its sandbox (`file:/opt/hatch/...`) and is
// not on npm. The app imports everything it needs from this folder instead, so
// a plain clone can install, typecheck and build with no host SDK present.
// Behaviour matches the host: one shared QueryClient, an action client that
// POSTs to `./actions`, a top safe-area scrim and a failure notice.

export { spaceQueryClient } from "./query-client";
export {
  createActionClient,
  type ActionClient,
  type ApiRequest,
  type ApiResponse,
} from "./action-client";
export { SafeAreaTopScrim, setFailureNoticeText, showFailureNotice } from "./ui";
