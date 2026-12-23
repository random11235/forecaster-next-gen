// The comment-posting entry point (#598): one comment on one ticket, with a recording token, never the connection's
// own. Apart from the connectors' reads, so the recording hook bundles it without them: postComment/ imports nothing
// at runtime but itself.
export { postComment, type CommentPost, type PostAnswer } from './postComment/postComment.js'
export type { Transport } from './connector.js'
