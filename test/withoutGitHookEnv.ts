// Run from a git hook, as pre-push runs `npm test`, the tests inherit git's own variables: GIT_DIR and the like name
// the real repo, so a test's git commands in its own throwaway repo would commit, push and set config in the real one
// instead (on 2026-12-10 one pushed a commit deleting every file to GitHub's main, and set core.bare). Every test file
// starts without them; a test that needs one sets it itself.
for (const name of Object.keys(process.env)) if (name.startsWith('GIT_')) delete process.env[name]
