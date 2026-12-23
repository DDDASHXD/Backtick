import { prepare } from "../lib/plugins/boot"
import { getClient } from "../lib/db"
prepare()
  .then(() => getClient().close())
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
