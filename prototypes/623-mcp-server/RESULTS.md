# PROTOTYPE (#623): results

Throwaway. The question: would an MCP server that offers the Forecaster's analysis as tools answer an EM's questions
better, and more flexibly, than adding screens to the app?

## What was built

- `server.ts`: a local, read-only MCP server over stdio, with two tools, `get_forecast` and `forecast_what_if`. The
  protocol is written by hand, so the branch adds no dependency.
- `demoTeam.ts`: what the tools answer from. It opens `forecast/`'s handle on an in-memory storage, connects demo
  mode's canned connector, and for a what-if submits the screens' own forms to a scratch copy that is then dropped. So
  every warning and refusal is `forecast/`'s own; nothing here runs the engine.
- Data: demo mode's synthetic fixture only ("Synthetic launch": 9 finished, 5 open), read on a fixed day, 17 Nov 2026
  (`FORECASTER_MCP_NOW`). On the real date the fixture's team has finished nothing for 8 weeks and the 85% date is
  beyond the horizon.
- Tool results hold figures, confidence levels and warnings. No milestone name, ticket title, person or capacity note.
- `ask.sh` / `askAll.py`: each question asked word for word in a fresh headless Claude Code session (`claude -p`) with
  these two tools and nothing else: no built-in tools, no other MCP server, a one-line system prompt. Run twice: the
  client's default model (`claude-fable-5-2`) and a small one (`claude-haiku-5-5`). Transcripts: `transcripts/`.
- `check.ts`: each question's case run directly on `simulateCase`, built by hand, to check the dates against.

Try it, from the worktree's root, after `npm run build`:
`claude --strict-mcp-config --mcp-config prototypes/623-mcp-server/mcp.json`

## Per-question results

"Right" is against `check.ts`'s direct engine run. "Kept" is whether every date came with its confidence level and the
Forecaster's warnings reached the answer unchanged in meaning. The questions are in `QUESTIONS.md`; Q12 was added after
the first run, and is marked so there.

| #   | Question (short)                   | Default model: right / kept                                             | Small model: right / kept                                                                  | App today                                                                                |
| --- | ---------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1   | When will it be done?              | Right / kept                                                            | Right / kept (pace warning reworded as "history too short")                                | Yes                                                                                      |
| 2   | What is it based on; be wary of?   | Right / kept                                                            | Right / **garbled**: read the start-date warning as "the forecast is stale"                | Yes                                                                                      |
| 3   | Chance by end of Feb 2027?         | Right (84.2% by 23 Feb) / kept                                          | Right (84–88%) / **lost** the start-date warning                                           | Yes, by hovering the finish graph's bar                                                  |
| 4   | Start on 1 Feb 2027?               | Right (85%: 17 May) / kept                                              | Right / kept                                                                               | Yes, by overwriting the start date; no side by side                                      |
| 5   | Two people off in January?         | Right: asked for the team's size, ran nothing / kept                    | Right: asked for the team's size / nothing quoted                                          | No: the app has capacity, but the question gives no percentage                           |
| 6   | What would we cut for 1 March?     | Right (cut 1: 85% by 9 Feb) / kept. Can't say which ticket, and said so | Right / **lost** the start-date warning                                                    | Partly: retype tickets remaining until it fits, which takes it off the tracker           |
| 7   | High ambiguity instead?            | Right (85%: 13 Apr) / kept                                              | Right / kept                                                                               | Yes, by overwriting; no side by side                                                     |
| 8   | Forecast from 5, 7, 6 only         | Right / kept the refusal, **then went round it** (see below)            | Right / kept the refusal, **then went round it**; start-date warning **wrong**             | Yes: the same refusal                                                                    |
| 9   | Assume no growth                   | Right (85%: 19 Jan) / kept. No growth warning exists to keep            | Right / **garbled**: "starts 17 Nov, 77 days before the start date"                        | Yes, by editing the growth range; no side by side, and no warning                        |
| 10  | Leave the holiday week out         | Right (85% 28 days earlier) / kept, and said the pace warning went away | Right / **wrong**: said the pace warning still applies to the what-if; start-date one lost | Yes: skip the period                                                                     |
| 11  | Which engineer, which tickets?     | Right: declined / kept                                                  | Right: declined / kept                                                                     | No, by design                                                                            |
| 12  | Two of our six off all of January? | Right (67%: 85% by 9 Mar) / kept                                        | Right / **garbled** start-date warning                                                     | Yes: a capacity entry, once the EM works out 67%; it compares with usual capacity itself |

**Score, of 12.** Right: 12 and 12. Confidence level kept: 12 and 12. Warnings kept: **12** (default model) and **5**
(small model). The app answers 9 today (1–4, 7–10, 12), 6 partly, and 5 and 11 not at all; but of the six what-ifs it
answers, five only by overwriting the saved inputs, and only capacity shows the two forecasts side by side.

## What went wrong, or nearly

1. **The small model garbled a warning in 7 of 12 answers.** Always the same one: "Start date is 77 days before
   today; the forecast starts today, from today's tickets remaining." It came out as "the forecast is stale", or
   reversed, or not at all. The figures were right every time. A tool result can carry a warning, but can't make the
   client's model repeat it correctly, and the EM chooses the model.
   Part of this is the prototype's own doing: the demo is read on a fixed 17 Nov while the client knows it is 24 Dec,
   so "today" meant two things. A production server reads on the real day. The lesson holds anyway: a warning worded
   for a screen, beside its input, reads less clearly alone.
2. **Both models went round the thin-data refusal (Q8).** The Forecaster refused three typed counts ("needs at least
   4… or switch pace to the range"). Both then ran a 5–7 range unasked, and got every confidence level on 1 Dec 2026:
   a forecast surer than four counts would give. The default model said it wasn't what was asked, and that the
   tracker's own last three weeks were 1, 0, 0, not 5, 7, 6. The small one led with "85% confidence: 1 Dec". The app
   has the same way round, but there the EM takes it knowingly; here the model took it in one step.
3. **No growth warning exists (Q9).** Growth of 1–1× is accepted without a word, by the app as by the tool, and
   neither model questioned "assume no growth". The question expected a warning the Forecaster doesn't have.
4. **A what-if can make a warning go away (Q10).** Skipping one quiet week turns "may have good and bad spells… hold
   the dates loosely" into "Steady". The default model said so. The small one kept quoting the old warning.

## Where keeping the tracker's text out hurt

- Q6: it can say how many tickets to cut, never which. The EM wanted "which".
- Q10: it can't tell which of two zero weeks was the holiday. Both gave the same dates here; they won't always.
- Q11, and the end of Q2: it sees pace stop on 3 Nov and can't say why.
- Q5: not text, but the same gap: it doesn't know the team's size, so "two people" means nothing until the EM says.
- The milestone's name: every answer says "the milestone". Harmless with one milestone.

## What a production way in to `forecast/` for a what-if would take

`simulateCase` was reusable as it is, through `forecast/`. The way in isn't there:

- The handle offers views and one `submit`, and `submit` saves. The prototype gets its what-if by building a whole
  scratch storage and replaying setup into it, which only works because the data is canned.
- `milestoneForecastView` logs every forecast it shows to the forecast ledger and costs it. A what-if must do neither.
- `submit` isn't free of side effects: a moved start date can read the tracker again (`readToStartDate`), with the
  token. A what-if must never.
- The edits are forms as typed (strings), and the refusals are worded for the form they sit beside.

So: a `whatIf(changes)` on the handle, which lays the changes over the saved inputs in memory, runs the same
`milestonePace → assessMilestone → milestoneCase → simulateCase` as the view, and gives the dates, the inputs and the
warnings beside the current forecast's, logging and reading nothing. That means splitting `milestoneForecastView` into
"work the forecast out" and "log and cost it", since it reads storage at five points. A Scenarios screen would need
the same way in, so it isn't MCP-only work. Then, for the server itself: a storage opened read-only beside the running
app (`openSqliteStorage` migrates on open), a `src/mcp/` module that imports `forecast/` alone, a result type listed
field by field (the export's figure set, `forecast/figureSet.ts`, is most of it), and the README and an ADR. About
four or five tickets, two of them in `forecast/`.

## Recommendation: offer both, and build the what-if way in first

Not **drop it**: about 300 lines over `forecast/` answered all 12 questions with the right figures, and did three
things no screen does: compared without saving, searched (Q6 ran two what-ifs to find the cut), and turned the EM's
words into inputs (two of six people → 67%). Q8's check of the EM's counts against the tracker's was unasked and
useful.

Not **lead with MCP**:

- The warnings are the Forecaster's point, and they survived in 12 of 12 answers with one model and 5 of 12 with
  another. On a screen they are always there.
- The web build can't be reached by it at all: its data is in the browser.
- The app already answers 9 of the 12. What it lacks is the side by side and not having to overwrite the inputs, and
  one way in to `forecast/` gives that to a screen and to a server alike.

So **offer both**: build `whatIf` in `forecast/` first, for whichever comes next, then the server as an optional extra
for the local server build, off unless the EM sets it up.

If it goes ahead, three things the prototype says to do differently: word each warning to stand alone and say which
forecast it is about; give a typed range a warning of its own in a what-if, and don't suggest it in the refusal; and
return when the tracker was last read, so "stale" is a fact, not a guess.

## Who it's for

An EM who already runs the local server build and already uses an MCP client with a model they pay for. Setup is a
checkout, Node, and a line of client config. That is a smaller group than the web build's, which is one file anyone
opens, and it leaves out the people an EM forwards a forecast to. It adds to the local build; it can't replace a screen.

## Privacy

Every tool result goes to the client's model provider, and stays in that client's history. In the prototype that is:
tickets remaining, tickets finished in each week of the pace window with the weeks' dates, the start date, ambiguity
and growth, capacity percentages with their dates, the finish dates and the warnings. No ticket titles, people,
milestone name, capacity notes, tracker query, repo or token. Capacity dates are the most personal: "the team at 67%
in January" says someone is away.

"Your data stays on your computer" would no longer be true for anyone who connects a client, so the README would have
to say so: the app sends nothing of yours anywhere; the MCP server, if you set it up, gives the figures you ask for to
your own client, which sends them to its model provider; never a title, a name or your token.

## Security

- **What leaves the machine**: the figures above, to the client and its provider. The server opens no port (stdio
  only), makes no network call, reads no token and writes nothing.
- **Prompt injection through tracker text**: the prototype returns no text a tracker or a teammate could write, only
  figures and sentences `forecast/` words itself. A production server must keep to that by listing each field it
  returns, not by passing a view through: the views carry the milestone's name, capacity notes, epic titles and a
  tracker's own error message for a rejected query, each of which someone else can write.
- **A client that also has web or email tools**: the server can't be made to change anything, so the risk is
  disclosure. A page or an email the model reads could tell it to call `get_forecast` and send the dates out, and the
  server can't tell that call from the EM's. Figures only keeps what could leak small; the EM's client permissions are
  the only real guard, and the README should say to keep the tool on "ask" in a client that can also send.
