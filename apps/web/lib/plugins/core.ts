// Bind in the route runtime so Next request state is available to host operations.
import * as store from "../server/store"
import * as queries from "../server/queries"
import * as session from "../server/session"
import * as permissions from "../permissions"
import * as database from "../db"
import * as auth from "../server/request-user"
import { ObjectId } from "mongodb"

export const core = {
  store,
  queries,
  session,
  permissions,
  database,
  auth,
  ObjectId,
}
